/**
 * Frontend logic for Cancer Screening Guidelines Lookup.
 *
 * Handles dropdown cascading, API calls, and results rendering.
 * Phase 1: Screening sheet only.
 *
 * To extend for new sheets:
 *   1. Add new dropdown/filter elements in index.html.
 *   2. Add corresponding fetch + render functions here.
 *   3. New API endpoints are defined in app.py.
 */

const geneSelect = document.getElementById("gene-select");
const categorySelect = document.getElementById("category-select");
const resetBtn = document.getElementById("reset-btn");
const resultsSection = document.getElementById("results-section");
const workbookInfo = document.getElementById("workbook-info");

// Column display names for the results table
const DISPLAY_COLUMNS = [
    { key: "screening age (1.8)", label: "Screening Age" },
    { key: "screening method (1.8)", label: "Screening Method" },
    { key: "screening frequency (once in x years) (1.8)", label: "Screening Frequency (years)" },
];

// --- Initialization ---

document.addEventListener("DOMContentLoaded", () => {
    fetchInfo();
    fetchGenes();
    geneSelect.addEventListener("change", onGeneChange);
    categorySelect.addEventListener("change", onCategoryChange);
    resetBtn.addEventListener("click", onReset);
});

// --- API calls ---

async function fetchInfo() {
    try {
        const res = await fetch("/api/info");
        const data = await res.json();
        if (data.error) {
            workbookInfo.textContent = "Error: " + data.error;
            return;
        }
        workbookInfo.textContent =
            `Workbook: ${data.workbook_name}  |  Sheet: ${data.sheet_name}  |  ${data.row_count} rows`;
    } catch {
        workbookInfo.textContent = "Could not load workbook info.";
    }
}

async function fetchGenes() {
    try {
        const res = await fetch("/api/genes");
        const data = await res.json();
        if (data.error) {
            showError(data.error);
            return;
        }
        populateSelect(geneSelect, data.genes, "Select a gene...");
    } catch {
        showError("Failed to load gene list.");
    }
}

async function fetchCategories(gene) {
    try {
        const res = await fetch(`/api/categories?gene=${encodeURIComponent(gene)}`);
        const data = await res.json();
        if (data.error) {
            showError(data.error);
            return;
        }
        populateSelect(categorySelect, data.categories, "Select a category...");
        categorySelect.disabled = false;
    } catch {
        showError("Failed to load categories.");
    }
}

async function fetchResults(gene, category) {
    try {
        const res = await fetch(
            `/api/search?gene=${encodeURIComponent(gene)}&category=${encodeURIComponent(category)}`
        );
        const data = await res.json();
        if (data.error) {
            showError(data.error);
            return;
        }
        renderResults(data.results, data.count);
    } catch {
        showError("Failed to load results.");
    }
}

// --- Event handlers ---

function onGeneChange() {
    const gene = geneSelect.value;
    // Reset category and results
    categorySelect.innerHTML = "";
    categorySelect.disabled = true;
    showPlaceholder();

    if (gene) {
        fetchCategories(gene);
    } else {
        populateSelect(categorySelect, [], "Select a gene first...");
    }
}

function onCategoryChange() {
    const gene = geneSelect.value;
    const category = categorySelect.value;
    if (gene && category) {
        fetchResults(gene, category);
    } else {
        showPlaceholder();
    }
}

function onReset() {
    geneSelect.value = "";
    categorySelect.innerHTML = "";
    populateSelect(categorySelect, [], "Select a gene first...");
    categorySelect.disabled = true;
    showPlaceholder();
}

// --- Rendering helpers ---

function populateSelect(selectEl, items, placeholder) {
    selectEl.innerHTML = "";
    const defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = placeholder;
    selectEl.appendChild(defaultOpt);

    items.forEach((item) => {
        const opt = document.createElement("option");
        opt.value = item;
        opt.textContent = item;
        selectEl.appendChild(opt);
    });
}

function renderResults(results, count) {
    if (count === 0) {
        resultsSection.innerHTML = '<p class="no-results">No results found.</p>';
        return;
    }

    const headerLabels = DISPLAY_COLUMNS.map((col) => col.label);
    let html = `<p class="result-count">${count} result${count !== 1 ? "s" : ""} found</p>`;
    html += `<div class="table-scroll"><table class="data-table" data-headers='${JSON.stringify(headerLabels)}'><thead><tr>`;
    DISPLAY_COLUMNS.forEach((col) => {
        html += `<th>${col.label}</th>`;
    });
    html += "</tr></thead><tbody>";

    results.forEach((row) => {
        html += "<tr>";
        DISPLAY_COLUMNS.forEach((col) => {
            const val = row[col.key];
            if (val) {
                html += `<td>${escapeHtml(val)}</td>`;
            } else {
                html += '<td class="empty-cell">\u2014</td>';
            }
        });
        html += "</tr>";
    });

    html += "</tbody></table></div>";
    resultsSection.innerHTML = html;
    if (typeof initDataTable === "function") initDataTable(resultsSection);
}

function showPlaceholder() {
    resultsSection.innerHTML =
        '<p class="placeholder">Select a Gene and Main Category to view screening guidelines.</p>';
}

function showError(message) {
    resultsSection.innerHTML = `<p class="error-message">${escapeHtml(message)}</p>`;
}

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
}
