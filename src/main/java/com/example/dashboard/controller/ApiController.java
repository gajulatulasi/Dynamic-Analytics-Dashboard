package com.example.dashboard.controller;

import com.example.dashboard.dto.ColumnInfo;
import com.example.dashboard.dto.DashboardQueryRequest;
import com.example.dashboard.dto.SaveDashboardRequest;
import com.example.dashboard.dto.SavedDashboard;
import com.example.dashboard.dto.TableDataRequest;
import com.example.dashboard.dto.TableDataResponse;
import com.example.dashboard.service.DashboardQueryService;
import com.example.dashboard.service.MetadataService;
import com.example.dashboard.service.SavedDashboardService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class ApiController {
    private final MetadataService metadataService;
    private final DashboardQueryService dashboardQueryService;
    private final SavedDashboardService savedDashboardService;

    public ApiController(MetadataService metadataService,
                         DashboardQueryService dashboardQueryService,
                         SavedDashboardService savedDashboardService) {
        this.metadataService = metadataService;
        this.dashboardQueryService = dashboardQueryService;
        this.savedDashboardService = savedDashboardService;
    }

    @GetMapping("/tables")
    public List<String> tables() {
        return metadataService.listTables();
    }

    @GetMapping("/tables/{tableName}/columns")
    public List<ColumnInfo> columns(@PathVariable String tableName) {
        return metadataService.listColumns(tableName);
    }

    @GetMapping("/tables/{tableName}/data")
    public TableDataResponse tableData(@PathVariable String tableName,
                                       @RequestParam(defaultValue = "100") Integer limit) {
        return dashboardQueryService.readTableData(tableName, limit);
    }

    @PostMapping("/tables/{tableName}/data")
    public TableDataResponse filteredTableData(@PathVariable String tableName,
                                               @RequestBody TableDataRequest request) {
        return dashboardQueryService.readTableData(tableName, request);
    }

    @PostMapping("/query")
    public List<Map<String, Object>> query(@RequestBody DashboardQueryRequest request) {
        return dashboardQueryService.runQuery(request);
    }

    @GetMapping("/dashboards")
    public List<SavedDashboard> dashboards() {
        return savedDashboardService.list();
    }

    @PostMapping("/dashboards")
    public SavedDashboard saveDashboard(@RequestBody SaveDashboardRequest request) {
        return savedDashboardService.save(request);
    }

    @DeleteMapping("/dashboards/{id}")
    public ResponseEntity<Void> deleteDashboard(@PathVariable long id) {
        savedDashboardService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
