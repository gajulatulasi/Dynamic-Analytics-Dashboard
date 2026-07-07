package com.example.dashboard.dto;

public record ColumnInfo(
        String name,
        String typeName,
        int sqlType,
        boolean numeric
) {
}
