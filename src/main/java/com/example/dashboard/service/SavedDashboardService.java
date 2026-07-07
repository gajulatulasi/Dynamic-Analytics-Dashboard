package com.example.dashboard.service;

import com.example.dashboard.dto.SaveDashboardRequest;
import com.example.dashboard.dto.SavedDashboard;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Service;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class SavedDashboardService {
    private final JdbcTemplate jdbcTemplate;

    public SavedDashboardService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
        ensureTable();
    }

    public List<SavedDashboard> list() {
        return jdbcTemplate.query(
                "SELECT id, name, table_name, chart_type, config_json, created_at FROM saved_dashboards ORDER BY created_at DESC",
                (rs, rowNum) -> new SavedDashboard(
                        rs.getLong("id"),
                        rs.getString("name"),
                        rs.getString("table_name"),
                        rs.getString("chart_type"),
                        rs.getString("config_json"),
                        rs.getTimestamp("created_at").toLocalDateTime()
                )
        );
    }

    public SavedDashboard save(SaveDashboardRequest request) {
        validate(request);
        LocalDateTime createdAt = LocalDateTime.now();
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            PreparedStatement statement = connection.prepareStatement(
                    "INSERT INTO saved_dashboards (name, table_name, chart_type, config_json, created_at) VALUES (?, ?, ?, ?, ?)",
                    Statement.RETURN_GENERATED_KEYS
            );
            statement.setString(1, request.getName());
            statement.setString(2, request.getTableName());
            statement.setString(3, request.getChartType());
            statement.setString(4, request.getConfigJson());
            statement.setTimestamp(5, Timestamp.valueOf(createdAt));
            return statement;
        }, keyHolder);
        Long id = keyHolder.getKey() == null ? null : keyHolder.getKey().longValue();
        return new SavedDashboard(id, request.getName(), request.getTableName(), request.getChartType(), request.getConfigJson(), createdAt);
    }

    public void delete(long id) {
        jdbcTemplate.update("DELETE FROM saved_dashboards WHERE id = ?", id);
    }

    private void ensureTable() {
        jdbcTemplate.execute("""
                CREATE TABLE IF NOT EXISTS saved_dashboards (
                    id BIGINT PRIMARY KEY AUTO_INCREMENT,
                    name VARCHAR(120) NOT NULL,
                    table_name VARCHAR(120) NOT NULL,
                    chart_type VARCHAR(40) NOT NULL,
                    config_json TEXT NOT NULL,
                    created_at TIMESTAMP NOT NULL
                )
                """);
    }

    private void validate(SaveDashboardRequest request) {
        if (request.getName() == null || request.getName().isBlank()) {
            throw new IllegalArgumentException("Dashboard name is required");
        }
        if (request.getTableName() == null || request.getTableName().isBlank()) {
            throw new IllegalArgumentException("Table name is required");
        }
        if (request.getChartType() == null || request.getChartType().isBlank()) {
            throw new IllegalArgumentException("Chart type is required");
        }
        if (request.getConfigJson() == null || request.getConfigJson().isBlank()) {
            throw new IllegalArgumentException("Dashboard configuration is required");
        }
    }
}
