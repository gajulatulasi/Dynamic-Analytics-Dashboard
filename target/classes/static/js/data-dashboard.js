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
    table: document.querySelector("#rawDataTable")
};

elements.loadButton.addEventListener("click", loadSelectedTableData);
elements.tableSelect.addEventListener("change", loadSelectedTableData);
elements.addFilterButton.addEventListener("click", () => addFilterRow());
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
        renderData(data.tableName, state.columns, state.rows);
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
    const indicator = sorted ? (state.sortDirection === "ASC" ? "▲" : "▼") : "";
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
