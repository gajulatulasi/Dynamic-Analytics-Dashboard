package com.example.dashboard.dto;

import java.time.LocalDateTime;

public record SavedDashboard(
        Long id,
        String name,
        String tableName,
        String chartType,
        String configJson,
        LocalDateTime createdAt
) {
}
