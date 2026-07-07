package com.example.dashboard.service;

import com.example.dashboard.dto.ColumnInfo;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.util.ArrayList;
import java.util.List;

@Service
public class MetadataService {
    private final DataSource dataSource;

    public MetadataService(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    public List<String> listTables() {
        try (Connection connection = dataSource.getConnection()) {
            DatabaseMetaData metadata = connection.getMetaData();
            String catalog = connection.getCatalog();
            List<String> tables = new ArrayList<>();

            try (ResultSet rs = metadata.getTables(catalog, null, "%", new String[]{"TABLE"})) {
                while (rs.next()) {
                    String tableName = rs.getString("TABLE_NAME");
                    if (!"saved_dashboards".equalsIgnoreCase(tableName)) {
                        tables.add(tableName);
                    }
                }
            }
            return tables;
        } catch (SQLException ex) {
            throw new IllegalStateException("Unable to read database tables", ex);
        }
    }

    public List<ColumnInfo> listColumns(String tableName) {
        if (!tableExists(tableName)) {
            throw new IllegalArgumentException("Unknown table: " + tableName);
        }

        try (Connection connection = dataSource.getConnection()) {
            DatabaseMetaData metadata = connection.getMetaData();
            String catalog = connection.getCatalog();
            List<ColumnInfo> columns = new ArrayList<>();

            try (ResultSet rs = metadata.getColumns(catalog, null, tableName, "%")) {
                while (rs.next()) {
                    int sqlType = rs.getInt("DATA_TYPE");
                    columns.add(new ColumnInfo(
                            rs.getString("COLUMN_NAME"),
                            rs.getString("TYPE_NAME"),
                            sqlType,
                            isNumeric(sqlType)
                    ));
                }
            }
            return columns;
        } catch (SQLException ex) {
            throw new IllegalStateException("Unable to read columns for table " + tableName, ex);
        }
    }

    public boolean tableExists(String tableName) {
        if (tableName == null || tableName.isBlank()) {
            return false;
        }
        return listTables().stream().anyMatch(tableName::equals);
    }

    public boolean columnExists(String tableName, String columnName) {
        if (columnName == null || columnName.isBlank()) {
            return false;
        }
        return listColumns(tableName).stream().anyMatch(column -> column.name().equals(columnName));
    }

    private boolean isNumeric(int sqlType) {
        return switch (sqlType) {
            case Types.BIGINT, Types.DECIMAL, Types.DOUBLE, Types.FLOAT, Types.INTEGER,
                    Types.NUMERIC, Types.REAL, Types.SMALLINT, Types.TINYINT -> true;
            default -> false;
        };
    }
}
