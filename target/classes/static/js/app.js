const state = {
    tables: [],
    columns: [],
    data: [],
    currentDrilldown: null
};

const elements = {
    tableSelect: document.querySelector("#tableSelect"),
    dimensionSelect: document.querySelector("#dimensionSelect"),
    aggregationSelect: document.querySelector("#aggregationSelect"),
    measureSelect: document.querySelector("#measureSelect"),
    chartTypeSelect: document.querySelector("#chartTypeSelect"),
    limitInput: document.querySelector("#limitInput"),
    filters: document.querySelector("#filters"),
    chart: document.querySelector("#chart"),
    chartTitle: document.querySelector("#chartTitle"),
    chartSubtitle: document.querySelector("#chartSubtitle"),
    status: document.querySelector("#status"),
    resultsTable: document.querySelector("#resultsTable"),
    statsGrid: document.querySelector("#statsGrid"),
    savedDashboards: document.querySelector("#savedDashboards"),
    drilldown: document.querySelector("#drilldown"),
    drilldownText: document.querySelector("#drilldownText")
};

const tooltip = d3.select("body").append("div").attr("class", "tooltip");

document.querySelector("#refreshTablesBtn").addEventListener("click", loadTables);
document.querySelector("#addFilterBtn").addEventListener("click", () => addFilterRow());
document.querySelector("#runBtn").addEventListener("click", runDashboard);
document.querySelector("#exportBtn").addEventListener("click", exportCsv);
document.querySelector("#saveBtn").addEventListener("click", saveDashboard);
document.querySelector("#clearDrilldownBtn").addEventListener("click", clearDrilldown);
elements.tableSelect.addEventListener("change", handleTableChange);
elements.aggregationSelect.addEventListener("change", updateMeasureState);
elements.chartTypeSelect.addEventListener("change", () => renderChart(state.data));

loadTables();
loadSavedDashboards();

async function api(path, options = {}) {
    const response = await fetch(path, {
        headers: {"Content-Type": "application/json"},
        ...options
    });
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || `Request failed: ${response.status}`);
    }
    if (response.status === 204) {
        return null;
    }
    return response.json();
}

async function loadTables() {
    setStatus("Reading MySQL tables...");
    try {
        state.tables = await api("/api/tables");
        elements.tableSelect.innerHTML = optionHtml("", "Select a table") +
            state.tables.map(table => optionHtml(table, table)).join("");
        setStatus(state.tables.length ? "Select a table to inspect its columns." : "No database tables found.");
    } catch (error) {
        setError(error.message);
        elements.tableSelect.innerHTML = optionHtml("", "Unable to load tables");
    }
}

async function handleTableChange() {
    const table = elements.tableSelect.value;
    state.currentDrilldown = null;
    state.data = [];
    elements.chart.innerHTML = "";
    renderTable([]);
    renderStatistics([]);
    updateDrilldownUi();

    if (!table) {
        return;
    }

    setStatus(`Reading column metadata for ${table}...`);
    try {
        state.columns = await api(`/api/tables/${encodeURIComponent(table)}/columns`);
        populateColumnControls();
        elements.chartTitle.textContent = table;
        elements.chartSubtitle.textContent = "Choose dimensions, aggregation, filters, then run the dashboard.";
        setStatus("Column metadata loaded.");
    } catch (error) {
        setError(error.message);
    }
}

function populateColumnControls() {
    const options = state.columns.map(column => optionHtml(column.name, `${column.name} (${column.typeName})`)).join("");
    elements.dimensionSelect.innerHTML = options;
    elements.measureSelect.innerHTML = optionHtml("", "Not required for COUNT") + state.columns
        .filter(column => column.numeric)
        .map(column => optionHtml(column.name, `${column.name} (${column.typeName})`))
        .join("");
    elements.filters.innerHTML = "";
    addFilterRow();
    updateMeasureState();
}

function updateMeasureState() {
    const isCount = elements.aggregationSelect.value === "COUNT";
    elements.measureSelect.disabled = isCount;
}

function addFilterRow(filter = {}) {
    const row = document.createElement("div");
    row.className = "filter-row";
    row.innerHTML = `
        <select class="filter-column">
            <option value="">Column</option>
            ${state.columns.map(column => optionHtml(column.name, column.name, filter.column)).join("")}
        </select>
        <select class="filter-operator">
            ${operatorOption("EQ", "=", filter.operator)}
            ${operatorOption("NE", "!=", filter.operator)}
            ${operatorOption("CONTAINS", "contains", filter.operator)}
            ${operatorOption("GT", ">", filter.operator)}
            ${operatorOption("GTE", ">=", filter.operator)}
            ${operatorOption("LT", "<", filter.operator)}
            ${operatorOption("LTE", "<=", filter.operator)}
        </select>
        <input class="filter-value" placeholder="Filter value" value="${escapeHtml(filter.value || "")}">
        <button type="button">Remove filter</button>
    `;
    row.querySelector("button").addEventListener("click", () => row.remove());
    elements.filters.appendChild(row);
}

async function runDashboard() {
    const request = buildQueryRequest();
    if (!request.table) {
        setError("Select a table first.");
        return;
    }
    if (request.aggregation !== "COUNT" && !request.measure) {
        setError("Select a numeric measure for this aggregation.");
        return;
    }

    setStatus("Executing aggregate query...");
    try {
        state.data = await api("/api/query", {
            method: "POST",
            body: JSON.stringify(request)
        });
        renderChart(state.data);
        renderTable(state.data);
        renderStatistics(state.data);
        setStatus(`${state.data.length} rows returned.`);
    } catch (error) {
        setError(error.message);
    }
}

function buildQueryRequest() {
    const dimensions = Array.from(elements.dimensionSelect.selectedOptions).map(option => option.value);
    const filters = Array.from(elements.filters.querySelectorAll(".filter-row"))
        .map(row => ({
            column: row.querySelector(".filter-column").value,
            operator: row.querySelector(".filter-operator").value,
            value: row.querySelector(".filter-value").value
        }))
        .filter(filter => filter.column && filter.value);

    if (state.currentDrilldown) {
        filters.push(state.currentDrilldown);
    }

    return {
        table: elements.tableSelect.value,
        dimensions,
        measure: elements.measureSelect.value,
        aggregation: elements.aggregationSelect.value,
        filters,
        limit: Number(elements.limitInput.value || 100)
    };
}

function renderChart(data) {
    elements.chart.innerHTML = "";
    if (!data || !data.length) {
        elements.chart.innerHTML = `<div class="empty">No data to display. Run a query to generate a chart.</div>`;
        return;
    }

    const chartType = elements.chartTypeSelect.value;
    const dimension = firstDimension();
    if (!dimension) {
        renderMetric(data);
        return;
    }

    if (chartType === "line") {
        renderLine(data, dimension);
    } else if (chartType === "pie") {
        renderPie(data, dimension);
    } else {
        renderBar(data, dimension);
    }
}

function renderBar(data, dimension) {
    const {svg, width, height, margin} = createSvg();
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const group = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleBand()
        .domain(data.map(row => String(row[dimension])))
        .range([0, innerWidth])
        .padding(0.2);
    const y = d3.scaleLinear()
        .domain([0, d3.max(data, row => Number(row.metric)) || 0])
        .nice()
        .range([innerHeight, 0]);

    group.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0,${innerHeight})`)
        .call(d3.axisBottom(x).tickFormat(label => truncate(label, 14)))
        .selectAll("text")
        .attr("transform", "rotate(-35)")
        .style("text-anchor", "end");

    group.append("g").attr("class", "axis").call(d3.axisLeft(y));
    group.selectAll(".bar")
        .data(data)
        .enter()
        .append("rect")
        .attr("class", "bar")
        .attr("x", row => x(String(row[dimension])))
        .attr("y", row => y(Number(row.metric)))
        .attr("width", x.bandwidth())
        .attr("height", row => innerHeight - y(Number(row.metric)))
        .on("mousemove", event => showTooltip(event, dimension, event.currentTarget.__data__))
        .on("mouseleave", hideTooltip)
        .on("click", (_, row) => drillDown(dimension, row[dimension]));
}

function renderLine(data, dimension) {
    const {svg, width, height, margin} = createSvg();
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const group = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scalePoint()
        .domain(data.map(row => String(row[dimension])))
        .range([0, innerWidth])
        .padding(0.5);
    const y = d3.scaleLinear()
        .domain([0, d3.max(data, row => Number(row.metric)) || 0])
        .nice()
        .range([innerHeight, 0]);

    const line = d3.line()
        .x(row => x(String(row[dimension])))
        .y(row => y(Number(row.metric)));

    group.append("g").attr("class", "axis").attr("transform", `translate(0,${innerHeight})`).call(d3.axisBottom(x).tickFormat(label => truncate(label, 14)));
    group.append("g").attr("class", "axis").call(d3.axisLeft(y));
    group.append("path").datum(data).attr("class", "line-path").attr("d", line);
    group.selectAll(".point")
        .data(data)
        .enter()
        .append("circle")
        .attr("class", "point")
        .attr("cx", row => x(String(row[dimension])))
        .attr("cy", row => y(Number(row.metric)))
        .attr("r", 5)
        .on("mousemove", event => showTooltip(event, dimension, event.currentTarget.__data__))
        .on("mouseleave", hideTooltip)
        .on("click", (_, row) => drillDown(dimension, row[dimension]));
}

function renderPie(data, dimension) {
    const {svg, width, height} = createSvg();
    const radius = Math.min(width, height) / 2 - 48;
    const group = svg.append("g").attr("transform", `translate(${width / 2},${height / 2})`);
    const color = d3.scaleOrdinal(d3.schemeTableau10);
    const pie = d3.pie().value(row => Number(row.metric));
    const arc = d3.arc().innerRadius(0).outerRadius(radius);

    group.selectAll("path")
        .data(pie(data))
        .enter()
        .append("path")
        .attr("class", "slice")
        .attr("d", arc)
        .attr("fill", slice => color(String(slice.data[dimension])))
        .on("mousemove", event => showTooltip(event, dimension, event.currentTarget.__data__.data))
        .on("mouseleave", hideTooltip)
        .on("click", (_, slice) => drillDown(dimension, slice.data[dimension]));
}

function renderMetric(data) {
    const value = Number(data[0].metric || 0).toLocaleString();
    elements.chart.innerHTML = `<div class="metric">${value}</div>`;
}

function createSvg() {
    const bounds = elements.chart.getBoundingClientRect();
    const width = Math.max(bounds.width - 34, 640);
    const height = 440;
    const margin = {top: 28, right: 28, bottom: 86, left: 72};
    const svg = d3.select(elements.chart).append("svg").attr("viewBox", `0 0 ${width} ${height}`);
    return {svg, width, height, margin};
}

function drillDown(column, value) {
    state.currentDrilldown = {column, operator: "EQ", value: String(value)};
    updateDrilldownUi();
    runDashboard();
}

function clearDrilldown() {
    state.currentDrilldown = null;
    updateDrilldownUi();
    runDashboard();
}

function updateDrilldownUi() {
    if (!state.currentDrilldown) {
        elements.drilldown.classList.add("hidden");
        return;
    }
    elements.drilldownText.textContent = `Drill down: ${state.currentDrilldown.column} = ${state.currentDrilldown.value}`;
    elements.drilldown.classList.remove("hidden");
}

function renderTable(data) {
    if (!data.length) {
        elements.resultsTable.innerHTML = "";
        return;
    }
    const columns = Object.keys(data[0]);
    elements.resultsTable.innerHTML = `
        <thead><tr>${columns.map(column => `<th>${escapeHtml(column)}</th>`).join("")}</tr></thead>
        <tbody>
            ${data.map(row => `<tr>${columns.map(column => `<td>${escapeHtml(row[column])}</td>`).join("")}</tr>`).join("")}
        </tbody>
    `;
}

function renderStatistics(data) {
    if (!data.length) {
        elements.statsGrid.innerHTML = `<div class="empty-stat">Run a query to generate statistics.</div>`;
        return;
    }

    const values = data
        .map(row => Number(row.metric))
        .filter(value => Number.isFinite(value))
        .sort((a, b) => a - b);

    if (!values.length) {
        elements.statsGrid.innerHTML = `<div class="empty-stat">No numeric metric values returned.</div>`;
        return;
    }

    const sum = values.reduce((total, value) => total + value, 0);
    const mean = sum / values.length;
    const min = values[0];
    const max = values[values.length - 1];
    const median = values.length % 2
        ? values[Math.floor(values.length / 2)]
        : (values[values.length / 2 - 1] + values[values.length / 2]) / 2;
    const variance = values.reduce((total, value) => total + Math.pow(value - mean, 2), 0) / values.length;
    const standardDeviation = Math.sqrt(variance);

    const stats = [
        ["Rows", values.length],
        ["Total", sum],
        ["Average", mean],
        ["Median", median],
        ["Minimum", min],
        ["Maximum", max],
        ["Std. Deviation", standardDeviation],
        ["Range", max - min]
    ];

    elements.statsGrid.innerHTML = stats
        .map(([label, value]) => `
            <article class="stat-card">
                <span>${escapeHtml(label)}</span>
                <strong>${formatNumber(value)}</strong>
            </article>
        `)
        .join("");
}

function exportCsv() {
    if (!state.data.length) {
        setError("Run a query before exporting.");
        return;
    }
    const columns = Object.keys(state.data[0]);
    const rows = [columns.join(",")].concat(state.data.map(row =>
        columns.map(column => csvCell(row[column])).join(",")
    ));
    const blob = new Blob([rows.join("\n")], {type: "text/csv"});
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${elements.tableSelect.value || "dashboard"}-export.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
}

async function saveDashboard() {
    const table = elements.tableSelect.value;
    if (!table) {
        setError("Select a table before saving.");
        return;
    }
    const name = prompt("Dashboard name");
    if (!name) {
        return;
    }
    const config = {
        query: buildQueryRequest(),
        chartType: elements.chartTypeSelect.value
    };
    try {
        await api("/api/dashboards", {
            method: "POST",
            body: JSON.stringify({
                name,
                tableName: table,
                chartType: elements.chartTypeSelect.value,
                configJson: JSON.stringify(config)
            })
        });
        setStatus("Dashboard saved.");
        loadSavedDashboards();
    } catch (error) {
        setError(error.message);
    }
}

async function loadSavedDashboards() {
    try {
        const dashboards = await api("/api/dashboards");
        elements.savedDashboards.innerHTML = dashboards.length
            ? dashboards.map(dashboard => savedDashboardHtml(dashboard)).join("")
            : "<span>No saved dashboards yet.</span>";
        elements.savedDashboards.querySelectorAll("[data-load]").forEach(button => {
            button.addEventListener("click", () => loadDashboard(button.dataset.load));
        });
        elements.savedDashboards.querySelectorAll("[data-delete]").forEach(button => {
            button.addEventListener("click", () => deleteDashboard(button.dataset.delete));
        });
    } catch (error) {
        elements.savedDashboards.innerHTML = `<span>${escapeHtml(error.message)}</span>`;
    }
}

async function loadDashboard(id) {
    const cards = Array.from(elements.savedDashboards.querySelectorAll(".saved-item"));
    const card = cards.find(item => item.dataset.id === id);
    if (!card) {
        return;
    }
    const config = JSON.parse(card.dataset.config);
    elements.tableSelect.value = config.query.table;
    await handleTableChange();
    setSelectedOptions(elements.dimensionSelect, config.query.dimensions || []);
    elements.aggregationSelect.value = config.query.aggregation || "COUNT";
    elements.measureSelect.value = config.query.measure || "";
    elements.limitInput.value = config.query.limit || 100;
    elements.chartTypeSelect.value = config.chartType || "bar";
    elements.filters.innerHTML = "";
    (config.query.filters || []).forEach(filter => addFilterRow(filter));
    updateMeasureState();
    runDashboard();
}

async function deleteDashboard(id) {
    try {
        await api(`/api/dashboards/${id}`, {method: "DELETE"});
        loadSavedDashboards();
    } catch (error) {
        setError(error.message);
    }
}

function savedDashboardHtml(dashboard) {
    return `
        <div class="saved-item" data-id="${dashboard.id}" data-config="${escapeHtml(dashboard.configJson)}">
            <strong>${escapeHtml(dashboard.name)}</strong>
            <span>${escapeHtml(dashboard.tableName)} - ${escapeHtml(dashboard.chartType)}</span>
            <div class="saved-actions">
                <button type="button" data-load="${dashboard.id}">Load</button>
                <button type="button" class="ghost-btn" data-delete="${dashboard.id}">Delete</button>
            </div>
        </div>
    `;
}

function firstDimension() {
    return Array.from(elements.dimensionSelect.selectedOptions)[0]?.value;
}

function showTooltip(event, dimension, row) {
    tooltip
        .style("opacity", 1)
        .style("left", `${event.clientX + 12}px`)
        .style("top", `${event.clientY + 12}px`)
        .html(`<strong>${escapeHtml(row[dimension])}</strong><br>Metric: ${Number(row.metric).toLocaleString()}`);
}

function hideTooltip() {
    tooltip.style("opacity", 0);
}

function setStatus(message) {
    elements.status.classList.remove("error");
    elements.status.textContent = message;
}

function setError(message) {
    elements.status.classList.add("error");
    elements.status.textContent = message;
}

function optionHtml(value, label, selectedValue = null) {
    const selected = selectedValue === value ? " selected" : "";
    return `<option value="${escapeHtml(value)}"${selected}>${escapeHtml(label)}</option>`;
}

function operatorOption(value, label, selectedValue) {
    const selected = (selectedValue || "EQ") === value ? " selected" : "";
    return `<option value="${value}"${selected}>${escapeHtml(label)}</option>`;
}

function setSelectedOptions(select, values) {
    Array.from(select.options).forEach(option => {
        option.selected = values.includes(option.value);
    });
}

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function csvCell(value) {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function truncate(value, length) {
    const text = String(value);
    return text.length > length ? `${text.slice(0, length - 1)}...` : text;
}

function formatNumber(value) {
    return Number(value).toLocaleString(undefined, {
        maximumFractionDigits: 2
    });
}
