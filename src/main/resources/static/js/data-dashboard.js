const state = {
    tables: [],
    columns: [],
    rows: [],
    sortColumn: "",
    sortDirection: "ASC"
};

const elements = {
    tableSelect: document.querySelector("#dataTableSelect"),
    limitInput: document.querySelector("#dataLimitInput"),
    loadButton: document.querySelector("#loadTableDataBtn"),
    addFilterButton: document.querySelector("#addDataFilterBtn"),
    clearFiltersButton: document.querySelector("#clearDataFiltersBtn"),
    filters: document.querySelector("#dataFilters"),
    heading: document.querySelector("#selectedTableHeading"),
    subtitle: document.querySelector("#selectedTableSubtitle"),
    rowCount: document.querySelector("#dataRowCount"),
    fieldBadges: document.querySelector("#fieldBadges"),
    status: document.querySelector("#dataStatus"),
    chartFieldSelect: document.querySelector("#dataChartFieldSelect"),
    chartTypeSelect: document.querySelector("#dataChartTypeSelect"),
    chart: document.querySelector("#dataChart"),
    table: document.querySelector("#rawDataTable")
};

elements.loadButton.addEventListener("click", loadSelectedTableData);
elements.tableSelect.addEventListener("change", loadSelectedTableData);
elements.addFilterButton.addEventListener("click", () => addFilterRow());
elements.chartFieldSelect.addEventListener("change", renderResultChart);
elements.chartTypeSelect.addEventListener("change", renderResultChart);
elements.clearFiltersButton.addEventListener("click", () => {
    elements.filters.innerHTML = "";
    if (state.columns.length) {
        addFilterRow();
    }
    loadSelectedTableData();
});

loadTables();

async function api(path, options = {}) {
    const response = await fetch(path, {
        headers: {"Content-Type": "application/json"},
        ...options
    });
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || `Request failed: ${response.status}`);
    }
    return response.json();
}

async function loadTables() {
    setStatus("Reading available database tables...");
    try {
        state.tables = await api("/api/tables");
        elements.tableSelect.innerHTML = optionHtml("", "Select a table") +
            state.tables.map(table => optionHtml(table, table)).join("");
        setStatus(state.tables.length ? "Select a table to view its data." : "No tables found.");
    } catch (error) {
        setError(error.message);
        elements.tableSelect.innerHTML = optionHtml("", "Unable to load tables");
    }
}

async function loadSelectedTableData() {
    const tableName = elements.tableSelect.value;
    if (!tableName) {
        clearData();
        return;
    }

    setStatus(`Loading rows from ${tableName}...`);
    try {
        const data = await api(`/api/tables/${encodeURIComponent(tableName)}/data`, {
            method: "POST",
            body: JSON.stringify({
                limit: Number(elements.limitInput.value || 100),
                filters: collectFilters(),
                sortColumn: state.sortColumn,
                sortDirection: state.sortDirection
            })
        });
        state.columns = data.columns || [];
        state.rows = data.rows || [];
        if (!elements.filters.children.length) {
            addFilterRow();
        }
        syncChartFields();
        renderData(data.tableName, state.columns, state.rows);
        renderResultChart();
        setStatus(`Loaded ${state.rows.length} rows.`);
    } catch (error) {
        setError(error.message);
    }
}

function addFilterRow(filter = {}) {
    if (!state.columns.length) {
        setError("Select a table before adding filters.");
        return;
    }

    const row = document.createElement("div");
    row.className = "data-filter-row";
    row.innerHTML = `
        <select class="data-filter-column">
            <option value="">Field</option>
            ${state.columns.map(column => optionHtml(column.name, fieldLabel(column), filter.column)).join("")}
        </select>
        <select class="data-filter-operator"></select>
        <input class="data-filter-value" placeholder="Value" value="${escapeHtml(filter.value || "")}">
        <button type="button" class="ghost-btn">Remove</button>
    `;

    row.querySelector(".data-filter-column").addEventListener("change", () => updateFilterRowForColumn(row));
    row.querySelector("button").addEventListener("click", () => row.remove());
    elements.filters.appendChild(row);

    updateFilterRowForColumn(row);
    if (filter.operator) {
        row.querySelector(".data-filter-operator").value = filter.operator;
    }
}

function updateFilterRowForColumn(row) {
    const columnName = row.querySelector(".data-filter-column").value;
    const operatorSelect = row.querySelector(".data-filter-operator");
    const valueInput = row.querySelector(".data-filter-value");
    const column = state.columns.find(item => item.name === columnName);

    operatorSelect.innerHTML = operatorsForColumn(column)
        .map(operator => optionHtml(operator.value, operator.label))
        .join("");
    valueInput.type = inputTypeForColumn(column);
    valueInput.placeholder = column ? `Filter ${column.name}` : "Value";
}

function collectFilters() {
    return Array.from(elements.filters.querySelectorAll(".data-filter-row"))
        .map(row => ({
            column: row.querySelector(".data-filter-column").value,
            operator: row.querySelector(".data-filter-operator").value,
            value: row.querySelector(".data-filter-value").value
        }))
        .filter(filter => filter.column && filter.operator && filter.value);
}

function renderData(tableName, columns, rows) {
    elements.heading.textContent = tableName;
    elements.subtitle.textContent = `${columns.length} fields available in this table.`;
    elements.rowCount.textContent = `${rows.length} rows`;
    elements.fieldBadges.innerHTML = columns
        .map(column => `<span>${escapeHtml(column.name)} <small>${escapeHtml(column.typeName)}</small></span>`)
        .join("");

    const columnNames = columns.map(column => column.name);
    if (!rows.length) {
        elements.table.innerHTML = `
            <thead><tr>${columnNames.map(column => headerCellHtml(column)).join("")}</tr></thead>
            <tbody><tr><td colspan="${Math.max(columnNames.length, 1)}">No rows found.</td></tr></tbody>
        `;
        bindSortHeaders();
        return;
    }

    elements.table.innerHTML = `
        <thead>
            <tr>${columnNames.map(column => headerCellHtml(column)).join("")}</tr>
        </thead>
        <tbody>
            ${rows.map(row => `
                <tr>${columnNames.map(column => `<td>${escapeHtml(row[column])}</td>`).join("")}</tr>
            `).join("")}
        </tbody>
    `;
    bindSortHeaders();
}

function headerCellHtml(column) {
    const sorted = state.sortColumn === column;
    const indicator = sorted ? (state.sortDirection === "ASC" ? "ASC" : "DESC") : "";
    const label = sorted ? `${column} ${indicator}` : column;
    return `
        <th>
            <button class="sort-header" type="button" data-column="${escapeHtml(column)}" title="Sort by ${escapeHtml(column)}">
                ${escapeHtml(label)}
            </button>
        </th>
    `;
}

function bindSortHeaders() {
    elements.table.querySelectorAll(".sort-header").forEach(button => {
        button.addEventListener("click", () => {
            const column = button.dataset.column;
            if (state.sortColumn === column) {
                state.sortDirection = state.sortDirection === "ASC" ? "DESC" : "ASC";
            } else {
                state.sortColumn = column;
                state.sortDirection = "ASC";
            }
            loadSelectedTableData();
        });
    });
}

function syncChartFields() {
    const currentValue = elements.chartFieldSelect.value;
    elements.chartFieldSelect.innerHTML = optionHtml("", "Select a field") +
        state.columns.map(column => optionHtml(column.name, fieldLabel(column), currentValue)).join("");

    if (currentValue && state.columns.some(column => column.name === currentValue)) {
        elements.chartFieldSelect.value = currentValue;
        return;
    }
    const preferred = state.columns.find(column => isTextColumn(column)) || state.columns[0];
    elements.chartFieldSelect.value = preferred ? preferred.name : "";
}

function renderResultChart() {
    elements.chart.innerHTML = "";
    if (!state.rows.length) {
        elements.chart.innerHTML = `<div class="empty-stat">No result rows available for charting.</div>`;
        return;
    }

    const field = elements.chartFieldSelect.value;
    if (!field) {
        elements.chart.innerHTML = `<div class="empty-stat">Select a field to generate a chart.</div>`;
        return;
    }

    const data = groupedCounts(field);
    if (!data.length) {
        elements.chart.innerHTML = `<div class="empty-stat">No values found for ${escapeHtml(field)}.</div>`;
        return;
    }

    switch (elements.chartTypeSelect.value) {
        case "horizontalBar":
            renderDataHorizontalBarChart(data, field);
            break;
        case "line":
            renderDataLineChart(data, field);
            break;
        case "area":
            renderDataAreaChart(data, field);
            break;
        case "pie":
            renderDataPieChart(data, field, false);
            break;
        case "donut":
            renderDataPieChart(data, field, true);
            break;
        default:
            renderDataBarChart(data, field);
    }
}

function groupedCounts(field) {
    const counts = new Map();
    state.rows.forEach(row => {
        const rawValue = row[field];
        const key = rawValue === null || rawValue === undefined || rawValue === "" ? "(blank)" : String(rawValue);
        counts.set(key, (counts.get(key) || 0) + 1);
    });
    return Array.from(counts, ([label, count]) => ({label, count}))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
        .slice(0, 20);
}

function renderDataBarChart(data, field) {
    const {svg, width, height, margin} = createDataChartSvg();
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const group = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    const x = d3.scaleBand()
        .domain(data.map(item => item.label))
        .range([0, innerWidth])
        .padding(0.2);
    const y = d3.scaleLinear()
        .domain([0, d3.max(data, item => item.count) || 0])
        .nice()
        .range([innerHeight, 0]);

    group.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0,${innerHeight})`)
        .call(d3.axisBottom(x).tickFormat(label => truncate(label, 14)))
        .selectAll("text")
        .attr("transform", "rotate(-35)")
        .style("text-anchor", "end");
    group.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(6));
    group.append("text")
        .attr("x", 0)
        .attr("y", -8)
        .attr("class", "chart-caption")
        .text(`Rows grouped by ${field}`);

    group.selectAll(".bar")
        .data(data)
        .enter()
        .append("rect")
        .attr("class", "bar")
        .attr("x", item => x(item.label))
        .attr("y", item => y(item.count))
        .attr("width", x.bandwidth())
        .attr("height", item => innerHeight - y(item.count))
        .append("title")
        .text(item => `${item.label}: ${item.count}`);
}

function renderDataHorizontalBarChart(data, field) {
    const {svg, width, height, margin} = createDataChartSvg();
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const group = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    const y = d3.scaleBand()
        .domain(data.map(item => item.label))
        .range([0, innerHeight])
        .padding(0.2);
    const x = d3.scaleLinear()
        .domain([0, d3.max(data, item => item.count) || 0])
        .nice()
        .range([0, innerWidth]);

    group.append("g").attr("class", "axis").call(d3.axisLeft(y).tickFormat(label => truncate(label, 18)));
    group.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0,${innerHeight})`)
        .call(d3.axisBottom(x).ticks(6));
    group.append("text")
        .attr("x", 0)
        .attr("y", -8)
        .attr("class", "chart-caption")
        .text(`Rows grouped by ${field}`);

    group.selectAll(".bar")
        .data(data)
        .enter()
        .append("rect")
        .attr("class", "bar")
        .attr("x", 0)
        .attr("y", item => y(item.label))
        .attr("width", item => x(item.count))
        .attr("height", y.bandwidth())
        .append("title")
        .text(item => `${item.label}: ${item.count}`);
}

function renderDataLineChart(data, field) {
    const {svg, width, height, margin} = createDataChartSvg();
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const group = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    const x = d3.scalePoint()
        .domain(data.map(item => item.label))
        .range([0, innerWidth])
        .padding(0.5);
    const y = d3.scaleLinear()
        .domain([0, d3.max(data, item => item.count) || 0])
        .nice()
        .range([innerHeight, 0]);
    const line = d3.line()
        .x(item => x(item.label))
        .y(item => y(item.count));

    group.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0,${innerHeight})`)
        .call(d3.axisBottom(x).tickFormat(label => truncate(label, 14)))
        .selectAll("text")
        .attr("transform", "rotate(-35)")
        .style("text-anchor", "end");
    group.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(6));
    group.append("text")
        .attr("x", 0)
        .attr("y", -8)
        .attr("class", "chart-caption")
        .text(`Rows grouped by ${field}`);
    group.append("path").datum(data).attr("class", "line-path").attr("d", line);
    group.selectAll(".point")
        .data(data)
        .enter()
        .append("circle")
        .attr("class", "point")
        .attr("cx", item => x(item.label))
        .attr("cy", item => y(item.count))
        .attr("r", 5)
        .append("title")
        .text(item => `${item.label}: ${item.count}`);
}

function renderDataAreaChart(data, field) {
    const {svg, width, height, margin} = createDataChartSvg();
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const group = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
    const x = d3.scalePoint()
        .domain(data.map(item => item.label))
        .range([0, innerWidth])
        .padding(0.5);
    const y = d3.scaleLinear()
        .domain([0, d3.max(data, item => item.count) || 0])
        .nice()
        .range([innerHeight, 0]);
    const area = d3.area()
        .x(item => x(item.label))
        .y0(innerHeight)
        .y1(item => y(item.count));
    const line = d3.line()
        .x(item => x(item.label))
        .y(item => y(item.count));

    group.append("g")
        .attr("class", "axis")
        .attr("transform", `translate(0,${innerHeight})`)
        .call(d3.axisBottom(x).tickFormat(label => truncate(label, 14)))
        .selectAll("text")
        .attr("transform", "rotate(-35)")
        .style("text-anchor", "end");
    group.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(6));
    group.append("text")
        .attr("x", 0)
        .attr("y", -8)
        .attr("class", "chart-caption")
        .text(`Rows grouped by ${field}`);
    group.append("path").datum(data).attr("class", "area-path").attr("d", area);
    group.append("path").datum(data).attr("class", "line-path").attr("d", line);
}

function renderDataPieChart(data, field, donut) {
    const {svg, width, height} = createDataChartSvg();
    const radius = Math.min(width, height) / 2 - 44;
    const group = svg.append("g").attr("transform", `translate(${width / 2},${height / 2})`);
    const color = d3.scaleOrdinal(d3.schemeTableau10);
    const pie = d3.pie().value(item => item.count);
    const arc = d3.arc().innerRadius(donut ? radius * 0.55 : 0).outerRadius(radius);

    svg.append("text")
        .attr("x", 24)
        .attr("y", 24)
        .attr("class", "chart-caption")
        .text(`Rows grouped by ${field}`);

    group.selectAll("path")
        .data(pie(data))
        .enter()
        .append("path")
        .attr("class", "slice")
        .attr("d", arc)
        .attr("fill", slice => color(slice.data.label))
        .append("title")
        .text(slice => `${slice.data.label}: ${slice.data.count}`);
}

function createDataChartSvg() {
    const bounds = elements.chart.getBoundingClientRect();
    const width = Math.max(bounds.width - 32, 640);
    const height = 360;
    const margin = {top: 34, right: 24, bottom: 92, left: 62};
    const svg = d3.select(elements.chart).append("svg").attr("viewBox", `0 0 ${width} ${height}`);
    return {svg, width, height, margin};
}

function operatorsForColumn(column) {
    if (!column) {
        return [{value: "EQ", label: "="}];
    }
    if (isTextColumn(column)) {
        return [
            {value: "CONTAINS", label: "contains"},
            {value: "EQ", label: "="},
            {value: "NE", label: "!="}
        ];
    }
    if (isComparableColumn(column)) {
        return [
            {value: "EQ", label: "="},
            {value: "NE", label: "!="},
            {value: "GT", label: ">"},
            {value: "GTE", label: ">="},
            {value: "LT", label: "<"},
            {value: "LTE", label: "<="}
        ];
    }
    return [
        {value: "EQ", label: "="},
        {value: "NE", label: "!="}
    ];
}

function inputTypeForColumn(column) {
    if (!column) {
        return "text";
    }
    const typeName = column.typeName.toLowerCase();
    if (column.numeric) {
        return "number";
    }
    if (typeName.includes("date") && !typeName.includes("time")) {
        return "date";
    }
    if (typeName.includes("timestamp") || typeName.includes("datetime")) {
        return "datetime-local";
    }
    if (typeName.includes("time")) {
        return "time";
    }
    return "text";
}

function isTextColumn(column) {
    const typeName = column.typeName.toLowerCase();
    return ["char", "text", "varchar"].some(type => typeName.includes(type));
}

function isComparableColumn(column) {
    const typeName = column.typeName.toLowerCase();
    return column.numeric || ["date", "time", "timestamp", "datetime"].some(type => typeName.includes(type));
}

function fieldLabel(column) {
    return `${column.name} (${column.typeName})`;
}

function clearData() {
    state.columns = [];
    state.rows = [];
    state.sortColumn = "";
    state.sortDirection = "ASC";
    elements.heading.textContent = "Select a table";
    elements.subtitle.textContent = "Table fields will appear as headings after loading data.";
    elements.rowCount.textContent = "";
    elements.fieldBadges.innerHTML = "";
    elements.filters.innerHTML = "";
    elements.chartFieldSelect.innerHTML = "";
    elements.chart.innerHTML = `<div class="empty-stat">Load table data to generate a chart.</div>`;
    elements.table.innerHTML = "";
    setStatus("Select a table to view its data.");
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

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function truncate(value, length) {
    const text = String(value);
    return text.length > length ? `${text.slice(0, length - 1)}...` : text;
}
