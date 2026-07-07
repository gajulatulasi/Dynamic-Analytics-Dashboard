package com.example.dashboard.dto;

import java.util.ArrayList;
import java.util.List;

public class DashboardQueryRequest {
    private String table;
    private List<String> dimensions = new ArrayList<>();
    private String measure;
    private AggregationType aggregation = AggregationType.COUNT;
    private List<FilterCriterion> filters = new ArrayList<>();
    private Integer limit = 100;

    public String getTable() {
        return table;
    }

    public void setTable(String table) {
        this.table = table;
    }

    public List<String> getDimensions() {
        return dimensions;
    }

    public void setDimensions(List<String> dimensions) {
        this.dimensions = dimensions;
    }

    public String getMeasure() {
        return measure;
    }

    public void setMeasure(String measure) {
        this.measure = measure;
    }

    public AggregationType getAggregation() {
        return aggregation;
    }

    public void setAggregation(AggregationType aggregation) {
        this.aggregation = aggregation;
    }

    public List<FilterCriterion> getFilters() {
        return filters;
    }

    public void setFilters(List<FilterCriterion> filters) {
        this.filters = filters;
    }

    public Integer getLimit() {
        return limit;
    }

    public void setLimit(Integer limit) {
        this.limit = limit;
    }
}
