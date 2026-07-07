package com.example.dashboard.dto;

import java.util.List;
import java.util.Map;

public record TableDataResponse(
        String tableName,
        List<ColumnInfo> columns,
        List<Map<String, Object>> rows
) {
}
