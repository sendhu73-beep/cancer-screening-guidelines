# Cancer Clinical Validity Explorer

A web app for exploring cancer clinical validity data from an Excel workbook.

## Features

- **Screening Lookup** — Dedicated tool to look up screening guidelines by Gene and Main Category (age, method, frequency).
- **Workbook Explorer** — Browse any sheet in the workbook with text search, optional gene filtering, and pagination.
- **Gene Summary** — Cross-sheet view of all data for a selected gene, grouped by sheet with collapsible sections and CSV export.

## Prerequisites

- Python 3.10+

## Setup

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

## Run

```bash
python3 app.py
```

Open http://localhost:5000 in your browser.

## Excel File

Place `Cancer Clinical Validity Document Template.xlsx` in the project root directory (same folder as `app.py`).

## How It Works

### Screening Lookup
Select a Gene from the dropdown, then a Main Category. The app shows matching screening guidelines with age, method, and frequency columns.

### Workbook Explorer
Click the "Workbook Explorer" tab. Select any sheet from the pill buttons. The sheet is displayed as a paginated table (50 rows per page). Use the search box to filter across all columns. If the sheet has a Gene column, an optional gene filter dropdown appears.

### Gene Summary
Click the "Gene Summary" tab. Select a gene from the dropdown. The app searches all sheets that have a Gene column and displays matching rows grouped by sheet in collapsible sections. Jump links at the top let you navigate between sections. Use the "Export CSV" button to download the full summary.

## Folder Structure

```
├── app.py                 # Flask app — all API routes
├── data/
│   ├── loader.py          # Excel loading — generic + screening-specific loaders
│   └── filters.py         # Filtering — screening, search, gene filter, pagination
├── static/
│   ├── style.css          # All styling
│   ├── app.js             # Screening Lookup frontend
│   ├── explorer.js        # Workbook Explorer frontend
│   └── summary.js         # Gene Summary frontend
├── templates/
│   └── index.html         # Single page with tab navigation
├── requirements.txt       # Python dependencies
└── README.md              # This file
```

## Adding a New Dedicated Sheet Tool

1. Add a loader function in `data/loader.py` (e.g. `load_intervention_data()`).
2. Add filter functions in `data/filters.py`.
3. Add new API routes in `app.py`.
4. Add a new tab button and view div in `templates/index.html`.
5. Create a new JS file in `static/` for that view's frontend logic.

## Adding Gene Column Aliases

Some sheets use a different column name for gene data (e.g. "Main category" in "Baseline gene-cancer data"). To include these in Gene Summary, edit the `GENE_COLUMN_ALIASES` dict in `data/loader.py`.

## Recommended Next Features

- **Main Category Summary** — same cross-sheet pattern as Gene Summary, grouped by cancer type.
- **Dedicated sheet modules** — specialized lookup tools for Intervention, Risks, etc. with sheet-specific filters.
- **Export/report generation** — PDF or Excel export of summary views.
- **Validation rules** — check for missing required columns, data quality issues, and flag incomplete rows.
- **Comparison view** — compare screening/risk data across multiple genes side by side.
