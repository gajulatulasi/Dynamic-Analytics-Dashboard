package com.example.dashboard.dto;

import java.util.ArrayList;
import java.util.List;

public class TableDataRequest {
    private Integer limit = 100;
    private List<FilterCriterion> filters = new ArrayList<>();
    private String sortColumn;
    private String sortDirection = "ASC";

    public Integer getLimit() {
        return limit;
    }

    public void setLimit(Integer limit) {
        this.limit = limit;
    }

    public List<FilterCriterion> getFilters() {
        return filters;
    }

    public void setFilters(List<FilterCriterion> filters) {
        this.filters = filters;
    }

    public String getSortColumn() {
        return sortColumn;
    }

    public void setSortColumn(String sortColumn) {
        this.sortColumn = sortColumn;
    }

    public String getSortDirection() {
        return sortDirection;
    }

    public void setSortDirection(String sortDirection) {
        this.sortDirection = sortDirection;
    }
}
