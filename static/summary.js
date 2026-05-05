/**
 * Gene Summary — Phase 3.
 *
 * Cross-sheet gene lookup. Selects a gene and displays all matching rows
 * from every sheet that has a Gene column, grouped by sheet.
 *
 * This module is generic enough that the same pattern could be reused for
 * a "Main Category Summary" or any other entity-level summary by pointing
 * to different API endpoints.
 */
(function () {
    "use strict";

    // --- DOM references ---
    const summaryGene = document.getElementById("summary-gene");
    const exportBtn = document.getElementById("summary-export-btn");
    const statsEl = document.getElementById("summary-stats");
    const jumpLinksEl = document.getElementById("summary-jump-links");
    const sectionsEl = document.getElementById("summary-sections");

    // --- State ---
    let genesLoaded = false;
    let currentGene = "";
    let currentSections = [];

    // --- Initialization (called by tab switch in explorer.js) ---

    // Watch for the summary tab becoming visible
    const observer = new MutationObserver(() => {
        const view = document.getElementById("view-summary");
        if (view && view.style.display !== "none" && !genesLoaded) {
            fetchGenes();
        }
    });
    const summaryView = document.getElementById("view-summary");
    if (summaryView) {
        observer.observe(summaryView, { attributes: true, attributeFilter: ["style"] });
    }

    // --- Event handlers ---

    summaryGene.addEventListener("change", () => {
        const gene = summaryGene.value;
        if (gene) {
            fetchGeneSummary(gene);
        } else {
            resetSummary();
        }
    });

    exportBtn.addEventListener("click", () => {
        if (currentGene && currentSections.length > 0) {
            exportCsv();
        }
    });

    // --- API calls ---

    async function fetchGenes() {
        try {
            const res = await fetch("/api/summary/genes");
            const data = await res.json();
            if (data.error) {
                sectionsEl.innerHTML = `<p class="error-message">${escapeHtml(data.error)}</p>`;
                return;
            }
            populateSelect(summaryGene, data.genes, "Select a gene...");
            genesLoaded = true;
        } catch {
            sectionsEl.innerHTML = '<p class="error-message">Failed to load gene list.</p>';
        }
    }

    async function fetchGeneSummary(gene) {
        currentGene = gene;
        sectionsEl.innerHTML = '<p class="placeholder">Loading...</p>';
        statsEl.style.display = "none";
        jumpLinksEl.style.display = "none";
        exportBtn.disabled = true;

        try {
            const res = await fetch(`/api/summary/gene/${encodeURIComponent(gene)}`);
            const data = await res.json();
            if (data.error) {
                sectionsEl.innerHTML = `<p class="error-message">${escapeHtml(data.error)}</p>`;
                return;
            }

            currentSections = data.sections;

            if (data.total_rows === 0) {
                sectionsEl.innerHTML = '<p class="no-results">No data found for this gene in any sheet.</p>';
                statsEl.style.display = "none";
                jumpLinksEl.style.display = "none";
                return;
            }

            renderStats(data.gene, data.sheets_with_matches, data.total_rows);
            renderJumpLinks(data.sections);
            renderSections(data.sections);
            exportBtn.disabled = false;
        } catch {
            sectionsEl.innerHTML = '<p class="error-message">Failed to load gene summary.</p>';
        }
    }

    // --- Rendering ---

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

    function renderStats(gene, sheetsCount, totalRows) {
        statsEl.innerHTML =
            `<span class="stat"><strong>${escapeHtml(gene)}</strong></span>` +
            `<span class="stat">${sheetsCount} sheet${sheetsCount !== 1 ? "s" : ""} with data</span>` +
            `<span class="stat">${totalRows} total row${totalRows !== 1 ? "s" : ""}</span>`;
        statsEl.style.display = "";
    }

    function renderJumpLinks(sections) {
        if (sections.length <= 1) {
            jumpLinksEl.style.display = "none";
            return;
        }
        let html = '<span class="jump-label">Jump to:</span>';
        sections.forEach((sec) => {
            const id = sectionId(sec.sheet_name);
            html += `<a href="#${id}" class="jump-link">${escapeHtml(sec.sheet_name)} <span class="badge">${sec.row_count}</span></a>`;
        });
        jumpLinksEl.innerHTML = html;
        jumpLinksEl.style.display = "";
    }

    function renderSections(sections) {
        let html = "";
        sections.forEach((sec) => {
            const id = sectionId(sec.sheet_name);
            html += `<details class="summary-section" id="${id}" open>`;
            html += `<summary class="section-header">`;
            html += `<span class="section-title">${escapeHtml(sec.sheet_name)}</span>`;
            html += `<span class="badge">${sec.row_count} row${sec.row_count !== 1 ? "s" : ""}</span>`;
            html += `</summary>`;
            html += `<div class="table-scroll"><table class="data-table explorer-table" data-headers='${JSON.stringify(sec.headers)}'><thead><tr>`;
            sec.headers.forEach((h) => {
                html += `<th>${escapeHtml(h)}</th>`;
            });
            html += "</tr></thead><tbody>";
            sec.rows.forEach((row) => {
                html += "<tr>";
                sec.normalized_headers.forEach((key) => {
                    const val = row[key];
                    if (val) {
                        html += `<td>${escapeHtml(val)}</td>`;
                    } else {
                        html += '<td class="empty-cell">\u2014</td>';
                    }
                });
                html += "</tr>";
            });
            html += "</tbody></table></div></details>";
        });
        sectionsEl.innerHTML = html;
        if (typeof initDataTable === "function") initDataTable(sectionsEl);
    }

    function resetSummary() {
        currentGene = "";
        currentSections = [];
        statsEl.style.display = "none";
        jumpLinksEl.style.display = "none";
        exportBtn.disabled = true;
        sectionsEl.innerHTML = '<p class="placeholder">Select a Gene to view its data across all sheets.</p>';
    }

    // --- CSV Export ---

    function exportCsv() {
        const lines = [];
        currentSections.forEach((sec) => {
            // Sheet separator
            lines.push(`--- ${sec.sheet_name} (${sec.row_count} rows) ---`);
            // Headers
            lines.push(sec.headers.map(csvEscape).join(","));
            // Data rows
            sec.rows.forEach((row) => {
                const vals = sec.normalized_headers.map((key) => csvEscape(row[key] || ""));
                lines.push(vals.join(","));
            });
            lines.push(""); // blank line between sections
        });

        const csv = lines.join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `Gene_Summary_${currentGene}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }

    function csvEscape(val) {
        const str = String(val);
        if (str.includes(",") || str.includes('"') || str.includes("\n")) {
            return '"' + str.replace(/"/g, '""') + '"';
        }
        return str;
    }

    // --- Helpers ---

    function sectionId(sheetName) {
        return "section-" + sheetName.replace(/[^a-zA-Z0-9]/g, "-").toLowerCase();
    }

    function escapeHtml(str) {
        const div = document.createElement("div");
        div.textContent = str;
        return div.innerHTML;
    }
})();
