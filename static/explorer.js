/**
 * Workbook Explorer — Phase 2.
 *
 * Standalone module for browsing any sheet in the workbook.
 * Wrapped in an IIFE to avoid variable collisions with app.js.
 *
 * To add a new tab/view:
 *   1. Add a <button class="tab" data-view="name"> in index.html
 *   2. Add a <div id="view-name" class="view"> container
 *   3. The tab-switching logic below handles the rest automatically.
 */
(function () {
    "use strict";

    // --- DOM references ---
    const allTabs = document.querySelectorAll(".tab");
    const allViews = document.querySelectorAll(".view");
    const appContainer = document.getElementById("app-container");

    const sheetListEl = document.getElementById("sheet-list");
    const explorerInfo = document.getElementById("explorer-info");
    const explorerControls = document.getElementById("explorer-controls");
    const explorerResults = document.getElementById("explorer-results");
    const explorerPagination = document.getElementById("explorer-pagination");
    const searchInput = document.getElementById("explorer-search");
    const exGeneSelect = document.getElementById("explorer-gene");
    const geneGroup = document.getElementById("explorer-gene-group");
    const exResetBtn = document.getElementById("explorer-reset-btn");
    const pagePrev = document.getElementById("page-prev");
    const pageNext = document.getElementById("page-next");
    const pageInfoEl = document.getElementById("page-info");

    // --- State ---
    let sheetsLoaded = false;
    const state = {
        sheetName: null,
        headers: [],
        normalizedHeaders: [],
        page: 1,
        query: "",
        gene: "",
        totalPages: 1,
    };

    // --- Tab switching ---

    allTabs.forEach((tab) => {
        tab.addEventListener("click", () => {
            const viewName = tab.dataset.view;

            allTabs.forEach((t) => t.classList.remove("active"));
            tab.classList.add("active");

            allViews.forEach((v) => {
                v.style.display = v.id === `view-${viewName}` ? "" : "none";
            });

            // Toggle wide layout for explorer
            if (viewName === "explorer") {
                appContainer.classList.add("container-wide");
                if (!sheetsLoaded) {
                    fetchSheets();
                }
            } else {
                appContainer.classList.remove("container-wide");
            }
        });
    });

    // --- API calls ---

    async function fetchSheets() {
        try {
            const res = await fetch("/api/sheets");
            const data = await res.json();
            if (data.error) {
                sheetListEl.innerHTML = `<p class="error-message">${escapeHtml(data.error)}</p>`;
                return;
            }
            renderSheetList(data.sheets);
            sheetsLoaded = true;
        } catch {
            sheetListEl.innerHTML = '<p class="error-message">Failed to load sheet list.</p>';
        }
    }

    async function selectSheet(name) {
        // Mark active sheet button
        sheetListEl.querySelectorAll(".sheet-btn").forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.sheet === name);
        });

        try {
            const res = await fetch(`/api/sheet/${encodeURIComponent(name)}`);
            const data = await res.json();
            if (data.error) {
                explorerResults.innerHTML = `<p class="error-message">${escapeHtml(data.error)}</p>`;
                return;
            }

            state.sheetName = name;
            state.headers = data.headers;
            state.normalizedHeaders = data.normalized_headers;
            state.page = 1;
            state.query = "";
            state.gene = "";

            // Show info bar
            explorerInfo.textContent = `Sheet: ${data.sheet_name}  |  ${data.row_count} rows  |  ${data.col_count} columns`;
            explorerInfo.style.display = "";

            // Show controls
            explorerControls.style.display = "";
            searchInput.value = "";

            // Gene filter: show only if sheet has gene column
            if (data.has_gene_column && data.genes && data.genes.length > 0) {
                geneGroup.style.display = "";
                populateGeneSelect(data.genes);
            } else {
                geneGroup.style.display = "none";
                exGeneSelect.innerHTML = '<option value="">All genes</option>';
            }

            fetchSheetData();
        } catch {
            explorerResults.innerHTML = '<p class="error-message">Failed to load sheet info.</p>';
        }
    }

    async function fetchSheetData() {
        if (!state.sheetName) return;

        const params = new URLSearchParams({
            page: state.page,
            per_page: 50,
        });
        if (state.query) params.set("q", state.query);
        if (state.gene) params.set("gene", state.gene);

        try {
            const res = await fetch(
                `/api/sheet/${encodeURIComponent(state.sheetName)}/data?${params}`
            );
            const data = await res.json();
            if (data.error) {
                explorerResults.innerHTML = `<p class="error-message">${escapeHtml(data.error)}</p>`;
                explorerPagination.style.display = "none";
                return;
            }

            state.totalPages = data.total_pages;
            state.page = data.page;
            renderExplorerTable(data.headers, data.normalized_headers, data.rows, data.total);
            renderPagination(data.page, data.total_pages, data.total);
        } catch {
            explorerResults.innerHTML = '<p class="error-message">Failed to load sheet data.</p>';
            explorerPagination.style.display = "none";
        }
    }

    // --- Event handlers ---

    let searchTimeout = null;
    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            state.query = searchInput.value;
            state.page = 1;
            fetchSheetData();
        }, 300);
    });

    exGeneSelect.addEventListener("change", () => {
        state.gene = exGeneSelect.value;
        state.page = 1;
        fetchSheetData();
    });

    exResetBtn.addEventListener("click", () => {
        searchInput.value = "";
        exGeneSelect.value = "";
        state.query = "";
        state.gene = "";
        state.page = 1;
        fetchSheetData();
    });

    pagePrev.addEventListener("click", () => {
        if (state.page > 1) {
            state.page--;
            fetchSheetData();
        }
    });

    pageNext.addEventListener("click", () => {
        if (state.page < state.totalPages) {
            state.page++;
            fetchSheetData();
        }
    });

    // --- Rendering ---

    function renderSheetList(sheets) {
        sheetListEl.innerHTML = "";
        sheets.forEach((name) => {
            const btn = document.createElement("button");
            btn.className = "sheet-btn";
            btn.dataset.sheet = name;
            btn.textContent = name;
            btn.addEventListener("click", () => selectSheet(name));
            sheetListEl.appendChild(btn);
        });
    }

    function populateGeneSelect(genes) {
        exGeneSelect.innerHTML = '<option value="">All genes</option>';
        genes.forEach((g) => {
            const opt = document.createElement("option");
            opt.value = g;
            opt.textContent = g;
            exGeneSelect.appendChild(opt);
        });
    }

    function renderExplorerTable(headers, normalizedHeaders, rows, total) {
        if (rows.length === 0) {
            explorerResults.innerHTML = '<p class="no-results">No rows found.</p>';
            return;
        }

        let html = `<p class="result-count">${total} row${total !== 1 ? "s" : ""} total</p>`;
        html += `<div class="table-scroll"><table class="data-table explorer-table" data-headers='${JSON.stringify(headers)}'><thead><tr>`;
        headers.forEach((h) => {
            html += `<th>${escapeHtml(h)}</th>`;
        });
        html += "</tr></thead><tbody>";

        rows.forEach((row) => {
            html += "<tr>";
            normalizedHeaders.forEach((key) => {
                const val = row[key];
                if (val) {
                    html += `<td>${escapeHtml(val)}</td>`;
                } else {
                    html += '<td class="empty-cell">\u2014</td>';
                }
            });
            html += "</tr>";
        });

        html += "</tbody></table></div>";
        explorerResults.innerHTML = html;
        if (typeof initDataTable === "function") initDataTable(explorerResults);
    }

    function renderPagination(page, totalPages, total) {
        if (totalPages <= 1) {
            explorerPagination.style.display = "none";
            return;
        }
        explorerPagination.style.display = "";
        pageInfoEl.textContent = `Page ${page} of ${totalPages}`;
        pagePrev.disabled = page <= 1;
        pageNext.disabled = page >= totalPages;
    }

    function escapeHtml(str) {
        const div = document.createElement("div");
        div.textContent = str;
        return div.innerHTML;
    }
})();
