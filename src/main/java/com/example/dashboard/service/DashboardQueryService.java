package com.example.dashboard.service;

import com.example.dashboard.dto.AggregationType;
import com.example.dashboard.dto.ColumnInfo;
import com.example.dashboard.dto.DashboardQueryRequest;
import com.example.dashboard.dto.FilterCriterion;
import com.example.dashboard.dto.FilterOperator;
import com.example.dashboard.dto.TableDataRequest;
import com.example.dashboard.dto.TableDataResponse;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Types;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.StringJoiner;

@Service
public class DashboardQueryService {
    private static final int MAX_LIMIT = 1000;

    private final DataSource dataSource;
    private final MetadataService metadataService;

    public DashboardQueryService(DataSource dataSource, MetadataService metadataService) {
        this.dataSource = dataSource;
        this.metadataService = metadataService;
    }

    public List<Map<String, Object>> runQuery(DashboardQueryRequest request) {
        validateRequest(request);
        QueryParts queryParts = buildSql(request);

        try (Connection connection = dataSource.getConnection();
             PreparedStatement statement = connection.prepareStatement(queryParts.sql())) {
            for (int i = 0; i < queryParts.parameters().size(); i++) {
                statement.setObject(i + 1, queryParts.parameters().get(i));
            }

            try (ResultSet rs = statement.executeQuery()) {
                ResultSetMetaData metadata = rs.getMetaData();
                List<Map<String, Object>> rows = new ArrayList<>();
                while (rs.next()) {
                    Map<String, Object> row = new LinkedHashMap<>();
                    for (int i = 1; i <= metadata.getColumnCount(); i++) {
                        row.put(metadata.getColumnLabel(i), rs.getObject(i));
                    }
                    rows.add(row);
                }
                return rows;
            }
        } catch (SQLException ex) {
            throw new IllegalStateException("Unable to execute dashboard query", ex);
        }
    }

    public TableDataResponse readTableData(String tableName, Integer limit) {
        TableDataRequest request = new TableDataRequest();
        request.setLimit(limit);
        return readTableData(tableName, request);
    }

    public TableDataResponse readTableData(String tableName, TableDataRequest request) {
        if (!metadataService.tableExists(tableName)) {
            throw new IllegalArgumentException("Unknown table: " + tableName);
        }

        List<ColumnInfo> columns = metadataService.listColumns(tableName);
        Map<String, ColumnInfo> columnMap = columns.stream()
                .collect(Collectors.toMap(ColumnInfo::name, Function.identity()));
        List<FilterCriterion> filters = request == null || request.getFilters() == null
                ? List.of()
                : request.getFilters();
        List<Object> parameters = new ArrayList<>();
        List<String> filterParts = new ArrayList<>();

        for (FilterCriterion filter : filters) {
            if (filter.getColumn() == null || filter.getColumn().isBlank()
                    || filter.getValue() == null || filter.getValue().isBlank()) {
                continue;
            }
            ColumnInfo column = columnMap.get(filter.getColumn());
            if (column == null) {
                throw new IllegalArgumentException("Unknown column " + filter.getColumn() + " for table " + tableName);
            }
            if (filter.getOperator() == null) {
                filter.setOperator(FilterOperator.EQ);
            }
            validateFilterOperator(column, filter.getOperator());
            filterParts.add(filterExpression(filter));
            parameters.add(filter.getOperator() == FilterOperator.CONTAINS
                    ? "%" + filter.getValue() + "%"
                    : filter.getValue());
        }

        StringBuilder sql = new StringBuilder("SELECT * FROM ");
        sql.append(quoteIdentifier(tableName));
        if (!filterParts.isEmpty()) {
            sql.append(" WHERE ").append(String.join(" AND ", filterParts));
        }
        appendSortClause(sql, request, columnMap);
        sql.append(" LIMIT ").append(safeLimit(request == null ? null : request.getLimit()));

        try (Connection connection = dataSource.getConnection();
             PreparedStatement statement = connection.prepareStatement(sql.toString())) {
            for (int i = 0; i < parameters.size(); i++) {
                statement.setObject(i + 1, parameters.get(i));
            }

            try (ResultSet rs = statement.executeQuery()) {
            ResultSetMetaData metadata = rs.getMetaData();
            List<Map<String, Object>> rows = new ArrayList<>();
            while (rs.next()) {
                Map<String, Object> row = new LinkedHashMap<>();
                for (int i = 1; i <= metadata.getColumnCount(); i++) {
                    row.put(metadata.getColumnLabel(i), rs.getObject(i));
                }
                rows.add(row);
            }
            return new TableDataResponse(tableName, columns, rows);
            }
        } catch (SQLException ex) {
            throw new IllegalStateException("Unable to read table data for " + tableName, ex);
        }
    }

    private QueryParts buildSql(DashboardQueryRequest request) {
        List<String> selectParts = new ArrayList<>();
        for (String dimension : request.getDimensions()) {
            selectParts.add(quoteIdentifier(dimension));
        }
        selectParts.add(aggregateExpression(request) + " AS metric");

        StringBuilder sql = new StringBuilder("SELECT ");
        sql.append(String.join(", ", selectParts));
        sql.append(" FROM ").append(quoteIdentifier(request.getTable()));

        List<Object> parameters = new ArrayList<>();
        List<String> filterParts = new ArrayList<>();
        for (FilterCriterion filter : request.getFilters()) {
            if (filter.getValue() == null || filter.getValue().isBlank()) {
                continue;
            }
            filterParts.add(filterExpression(filter));
            parameters.add(filter.getOperator() == FilterOperator.CONTAINS
                    ? "%" + filter.getValue() + "%"
                    : filter.getValue());
        }

        if (!filterParts.isEmpty()) {
            sql.append(" WHERE ").append(String.join(" AND ", filterParts));
        }

        if (!request.getDimensions().isEmpty()) {
            StringJoiner groupBy = new StringJoiner(", ");
            request.getDimensions().forEach(dimension -> groupBy.add(quoteIdentifier(dimension)));
            sql.append(" GROUP BY ").append(groupBy);
        }

        sql.append(" ORDER BY metric DESC LIMIT ").append(safeLimit(request.getLimit()));
        return new QueryParts(sql.toString(), parameters);
    }

    private String aggregateExpression(DashboardQueryRequest request) {
        AggregationType aggregation = request.getAggregation() == null ? AggregationType.COUNT : request.getAggregation();
        if (aggregation == AggregationType.COUNT) {
            return "COUNT(*)";
        }
        return aggregation.name() + "(" + quoteIdentifier(request.getMeasure()) + ")";
    }

    private String filterExpression(FilterCriterion filter) {
        String column = quoteIdentifier(filter.getColumn());
        return switch (filter.getOperator()) {
            case EQ -> column + " = ?";
            case NE -> column + " <> ?";
            case CONTAINS -> column + " LIKE ?";
            case GT -> column + " > ?";
            case GTE -> column + " >= ?";
            case LT -> column + " < ?";
            case LTE -> column + " <= ?";
        };
    }

    private void validateRequest(DashboardQueryRequest request) {
        if (request == null || !metadataService.tableExists(request.getTable())) {
            throw new IllegalArgumentException("Select a valid table");
        }

        if (request.getDimensions() == null) {
            request.setDimensions(new ArrayList<>());
        }
        for (String dimension : request.getDimensions()) {
            assertColumn(request.getTable(), dimension);
        }

        AggregationType aggregation = request.getAggregation() == null ? AggregationType.COUNT : request.getAggregation();
        request.setAggregation(aggregation);
        if (aggregation != AggregationType.COUNT) {
            assertColumn(request.getTable(), request.getMeasure());
        }

        if (request.getFilters() == null) {
            request.setFilters(new ArrayList<>());
        }
        for (FilterCriterion filter : request.getFilters()) {
            assertColumn(request.getTable(), filter.getColumn());
            if (filter.getOperator() == null) {
                filter.setOperator(FilterOperator.EQ);
            }
        }
    }

    private void assertColumn(String tableName, String columnName) {
        if (!metadataService.columnExists(tableName, columnName)) {
            throw new IllegalArgumentException("Unknown column " + columnName + " for table " + tableName);
        }
    }

    private void validateFilterOperator(ColumnInfo column, FilterOperator operator) {
        if (operator == FilterOperator.CONTAINS && !isTextLike(column.sqlType())) {
            throw new IllegalArgumentException("Contains filter is only supported for text fields");
        }
        if (List.of(FilterOperator.GT, FilterOperator.GTE, FilterOperator.LT, FilterOperator.LTE).contains(operator)
                && !isComparable(column.sqlType())) {
            throw new IllegalArgumentException("Comparison filters are only supported for numeric, date, and time fields");
        }
    }

    private void appendSortClause(StringBuilder sql, TableDataRequest request, Map<String, ColumnInfo> columnMap) {
        if (request == null || request.getSortColumn() == null || request.getSortColumn().isBlank()) {
            return;
        }
        if (!columnMap.containsKey(request.getSortColumn())) {
            throw new IllegalArgumentException("Unknown sort column " + request.getSortColumn());
        }
        String direction = "DESC".equalsIgnoreCase(request.getSortDirection()) ? "DESC" : "ASC";
        sql.append(" ORDER BY ").append(quoteIdentifier(request.getSortColumn())).append(" ").append(direction);
    }

    private boolean isTextLike(int sqlType) {
        return switch (sqlType) {
            case Types.CHAR, Types.LONGNVARCHAR, Types.LONGVARCHAR, Types.NCHAR, Types.NVARCHAR, Types.VARCHAR -> true;
            default -> false;
        };
    }

    private boolean isComparable(int sqlType) {
        return switch (sqlType) {
            case Types.BIGINT, Types.DATE, Types.DECIMAL, Types.DOUBLE, Types.FLOAT, Types.INTEGER,
                    Types.NUMERIC, Types.REAL, Types.SMALLINT, Types.TIME, Types.TIME_WITH_TIMEZONE,
                    Types.TIMESTAMP, Types.TIMESTAMP_WITH_TIMEZONE, Types.TINYINT -> true;
            default -> false;
        };
    }

    private int safeLimit(Integer requestedLimit) {
        if (requestedLimit == null || requestedLimit < 1) {
            return 100;
        }
        return Math.min(requestedLimit, MAX_LIMIT);
    }

    private String quoteIdentifier(String identifier) {
        return "`" + identifier.replace("`", "``") + "`";
    }

    private record QueryParts(String sql, List<Object> parameters) {
    }
}
