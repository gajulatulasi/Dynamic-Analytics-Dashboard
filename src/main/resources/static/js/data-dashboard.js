const state = {
    tables: [],
    columns: [],
    rows: []
};

const elements = {
    tableSelect: document.querySelector("#dataTableSelect"),
    limitInput: document.querySelector("#dataLimitInput"),
    loadButton: document.querySelector("#loadTableDataBtn"),
    heading: document.querySelector("#selectedTableHeading"),
    subtitle: document.querySelector("#selectedTableSubtitle"),
    rowCount: document.querySelector("#dataRowCount"),
    fieldBadges: document.querySelector("#fieldBadges"),
    status: document.querySelector("#dataStatus"),
    table: document.querySelector("#rawDataTable")
};

elements.loadButton.addEventListener("click", loadSelectedTableData);
elements.tableSelect.addEventListener("change", loadSelectedTableData);

loadTables();

async function api(path) {
    const response = await fetch(path);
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
        const limit = Number(elements.limitInput.value || 100);
        const data = await api(`/api/tables/${encodeURIComponent(tableName)}/data?limit=${encodeURIComponent(limit)}`);
        state.columns = data.columns || [];
        state.rows = data.rows || [];
        renderData(data.tableName, state.columns, state.rows);
        setStatus(`Loaded ${state.rows.length} rows.`);
    } catch (error) {
        setError(error.message);
    }
}

function renderData(tableName, columns, rows) {
    elements.heading.textContent = tableName;
    elements.subtitle.textContent = `${columns.length} fields available in this table.`;
    elements.rowCount.textContent = `${rows.length} rows`;
    elements.fieldBadges.innerHTML = columns
        .map(column => `<span>${escapeHtml(column.name)} <small>${escapeHtml(column.typeName)}</small></span>`)
        .join("");

    if (!rows.length) {
        elements.table.innerHTML = `
            <thead><tr>${columns.map(column => `<th>${escapeHtml(column.name)}</th>`).join("")}</tr></thead>
            <tbody><tr><td colspan="${Math.max(columns.length, 1)}">No rows found.</td></tr></tbody>
        `;
        return;
    }

    const columnNames = columns.map(column => column.name);
    elements.table.innerHTML = `
        <thead>
            <tr>${columnNames.map(column => `<th>${escapeHtml(column)}</th>`).join("")}</tr>
        </thead>
        <tbody>
            ${rows.map(row => `
                <tr>${columnNames.map(column => `<td>${escapeHtml(row[column])}</td>`).join("")}</tr>
            `).join("")}
        </tbody>
    `;
}

function clearData() {
    state.columns = [];
    state.rows = [];
    elements.heading.textContent = "Select a table";
    elements.subtitle.textContent = "Table fields will appear as headings after loading data.";
    elements.rowCount.textContent = "";
    elements.fieldBadges.innerHTML = "";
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

function optionHtml(value, label) {
    return `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
}

function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
