/**
 * Shared table utilities — tooltip and expandable rows.
 *
 * Usage: after rendering a table with class "data-table" inside a container,
 * call initDataTable(containerEl) to attach interactive behaviors.
 *
 * The table must store its header labels as a JSON attribute:
 *   <table class="data-table" data-headers='["Gene","Main Category",...]'>
 *
 * To configure for future sheets, just ensure the table has the data-headers
 * attribute and the "data-table" class. Everything else is automatic.
 */

(function () {
    "use strict";

    // --- Tooltip singleton ---
    const tooltip = document.createElement("div");
    tooltip.id = "cell-tooltip";
    tooltip.setAttribute("role", "tooltip");
    document.body.appendChild(tooltip);

    let tooltipVisible = false;

    function showTooltip(e, text) {
        tooltip.textContent = text;
        tooltipVisible = true;
        tooltip.classList.add("visible");
        positionTooltip(e);
    }

    function hideTooltip() {
        tooltipVisible = false;
        tooltip.classList.remove("visible");
    }

    function positionTooltip(e) {
        const pad = 12;
        const rect = tooltip.getBoundingClientRect();
        let x = e.clientX + pad;
        let y = e.clientY + pad;
        // Keep on screen
        if (x + rect.width > window.innerWidth - pad) {
            x = e.clientX - rect.width - pad;
        }
        if (y + rect.height > window.innerHeight - pad) {
            y = e.clientY - rect.height - pad;
        }
        tooltip.style.left = x + "px";
        tooltip.style.top = y + "px";
    }

    // Track mouse for tooltip positioning
    document.addEventListener("mousemove", (e) => {
        if (tooltipVisible) positionTooltip(e);
    });

    // --- Expandable row ---

    function toggleExpandedRow(tr, table) {
        const existing = tr.nextElementSibling;
        if (existing && existing.classList.contains("expanded-row")) {
            existing.remove();
            tr.classList.remove("row-expanded");
            return;
        }

        // Collapse any other expanded row in this table
        table.querySelectorAll(".expanded-row").forEach((r) => r.remove());
        table.querySelectorAll(".row-expanded").forEach((r) => r.classList.remove("row-expanded"));

        // Build expanded content
        let headersAttr = table.getAttribute("data-headers");
        let headers;
        try {
            headers = JSON.parse(headersAttr);
        } catch {
            headers = null;
        }

        const cells = tr.querySelectorAll("td");
        let html = '<div class="expand-content">';
        cells.forEach((cell, i) => {
            const label = headers && headers[i] ? headers[i] : `Column ${i + 1}`;
            const value = cell.textContent.trim() || "\u2014";
            html += `<div class="expand-field">`;
            html += `<span class="expand-label">${escapeHtml(label)}</span>`;
            html += `<span class="expand-value">${escapeHtml(value)}</span>`;
            html += `</div>`;
        });
        html += "</div>";

        const expandedTr = document.createElement("tr");
        expandedTr.className = "expanded-row";
        const td = document.createElement("td");
        td.colSpan = cells.length;
        td.innerHTML = html;
        expandedTr.appendChild(td);

        // Click expanded row to collapse
        expandedTr.addEventListener("click", (e) => {
            e.stopPropagation();
            expandedTr.remove();
            tr.classList.remove("row-expanded");
        });

        tr.classList.add("row-expanded");
        tr.after(expandedTr);
    }

    // --- Public API ---

    window.initDataTable = function (containerEl) {
        if (!containerEl) return;

        const tables = containerEl.querySelectorAll("table.data-table");
        tables.forEach((table) => {
            // Tooltip on cells
            table.addEventListener("mouseenter", (e) => {
                if (e.target.tagName !== "TD") return;
                const td = e.target;
                const text = td.textContent.trim();
                // Show tooltip if text is long or cell is visually truncated
                if (text.length > 60 || td.scrollWidth > td.clientWidth + 2) {
                    showTooltip(e, text);
                }
            }, true);

            table.addEventListener("mouseleave", (e) => {
                if (e.target.tagName === "TD") hideTooltip();
            }, true);

            // Expandable rows on click
            const rows = table.querySelectorAll("tbody tr:not(.expanded-row)");
            rows.forEach((tr) => {
                tr.style.cursor = "pointer";
                tr.addEventListener("click", () => toggleExpandedRow(tr, table));
            });
        });
    };

    function escapeHtml(str) {
        const div = document.createElement("div");
        div.textContent = str;
        return div.innerHTML;
    }
})();
