"""
Excel workbook loading module.

Provides both generic sheet-loading utilities and sheet-specific loaders.

Generic utilities (used by Workbook Explorer):
  - get_sheet_names(filepath) -> list of sheet names
  - load_sheet_data(filepath, sheet_name) -> generic sheet data

Sheet-specific loaders (used by dedicated lookup tools):
  - load_screening_data(filepath) -> screening-specific data with gene/category indexes

To add a new dedicated sheet loader:
  1. Define a function like load_<sheet>_data(filepath) following the same pattern.
  2. Return a dict with keys: workbook_name, sheet_name, headers, rows, plus
     any sheet-specific index structures (e.g. genes, categories_by_gene).
  3. Wire it up in app.py with new API routes.
"""

import os
from datetime import datetime, date
from openpyxl import load_workbook


# --- Column names and aliases ---
COL_GENE = "gene"
COL_CATEGORY = "main category"

# Configurable mapping of column aliases that are equivalent to "gene".
# Keys are normalized column names; values are lists of sheet names where
# that column should be treated as the gene column.
# Example: to include "Baseline gene-cancer data" where column "main category"
# actually contains gene names, add:
#   "main category": ["Baseline gene-cancer data"]
GENE_COLUMN_ALIASES = {}
SCREENING_DISPLAY_COLUMNS = [
    "screening age (1.8)",
    "screening method (1.8)",
    "screening frequency (once in x years) (1.8)",
]
SCREENING_REQUIRED_COLUMNS = [COL_GENE, COL_CATEGORY] + SCREENING_DISPLAY_COLUMNS


def _clean_value(value, number_format=None):
    """Convert a cell value to a clean display string."""
    if value is None:
        return ""
    if isinstance(value, (datetime, date)):
        # Excel often misinterprets entries like "1-2" as dates (format "m-d").
        # Recover the original intent: month-day -> "month-day" string.
        if number_format and "m" in str(number_format).lower() and "y" not in str(number_format).lower():
            return f"{value.month}-{value.day}"
        return str(value)
    if isinstance(value, float):
        # Convert 20.0 -> "20", but keep 0.5 -> "0.5"
        if value == int(value):
            return str(int(value))
        return str(value)
    if isinstance(value, int):
        return str(value)
    return str(value).strip()


def _normalize_header(header):
    """Lowercase and strip a header name for consistent matching."""
    if header is None:
        return ""
    return str(header).strip().lower()


def load_screening_data(filepath):
    """
    Load and parse the 'Screening' sheet from the workbook.

    Returns a dict:
        workbook_name: str - filename of the workbook
        sheet_name: str - name of the sheet read
        headers: list[str] - original header names
        rows: list[dict] - each row as {header_name: value}
        genes: list[str] - sorted unique gene names
        categories_by_gene: dict[str, list[str]] - gene -> sorted categories

    Raises ValueError if required columns are missing.
    """
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"Workbook not found: {filepath}")

    wb = load_workbook(filepath, data_only=True)
    workbook_name = os.path.basename(filepath)

    if "Screening" not in wb.sheetnames:
        wb.close()
        raise ValueError(
            f"Sheet 'Screening' not found. Available sheets: {wb.sheetnames}"
        )

    ws = wb["Screening"]

    # Read headers from row 1
    raw_headers = []
    for cell in next(ws.iter_rows(min_row=1, max_row=1)):
        raw_headers.append(cell.value)

    # Build a mapping: normalized header -> column index
    header_map = {}
    original_headers = []
    for idx, h in enumerate(raw_headers):
        if h is not None:
            normalized = _normalize_header(h)
            header_map[normalized] = idx
            original_headers.append(str(h).strip())

    # Validate required columns exist
    missing = [
        col for col in SCREENING_REQUIRED_COLUMNS if col not in header_map
    ]
    if missing:
        wb.close()
        raise ValueError(
            f"Missing required columns in Screening sheet: {missing}. "
            f"Available columns: {list(header_map.keys())}"
        )

    # Read data rows
    rows = []
    gene_idx = header_map[COL_GENE]
    category_idx = header_map[COL_CATEGORY]

    for row in ws.iter_rows(min_row=2):
        cells = list(row)
        values = [cell.value for cell in cells]

        # Skip fully blank rows (gene and category both empty)
        gene_val = values[gene_idx] if gene_idx < len(values) else None
        cat_val = values[category_idx] if category_idx < len(values) else None
        if gene_val is None and cat_val is None:
            continue

        # Build row dict keyed by normalized header names
        row_dict = {}
        for normalized, idx in header_map.items():
            if idx < len(cells):
                val = cells[idx].value
                fmt = cells[idx].number_format
            else:
                val = None
                fmt = None
            row_dict[normalized] = _clean_value(val, fmt)
        rows.append(row_dict)

    wb.close()

    # Build index structures for dropdowns
    genes_set = set()
    categories_by_gene = {}
    for row in rows:
        gene = row.get(COL_GENE, "")
        category = row.get(COL_CATEGORY, "")
        if gene:
            genes_set.add(gene)
            if gene not in categories_by_gene:
                categories_by_gene[gene] = set()
            if category:
                categories_by_gene[gene].add(category)

    # Sort everything for consistent display
    genes = sorted(genes_set, key=str.casefold)
    for gene in categories_by_gene:
        categories_by_gene[gene] = sorted(
            categories_by_gene[gene], key=str.casefold
        )

    return {
        "workbook_name": workbook_name,
        "sheet_name": "Screening",
        "headers": original_headers,
        "rows": rows,
        "genes": genes,
        "categories_by_gene": categories_by_gene,
    }


# --- Generic sheet utilities (used by Workbook Explorer) ---


def get_sheet_names(filepath):
    """Return a list of all sheet names in the workbook."""
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"Workbook not found: {filepath}")
    wb = load_workbook(filepath, read_only=True)
    names = wb.sheetnames
    wb.close()
    return names


def load_sheet_data(filepath, sheet_name):
    """
    Load any sheet generically for the Workbook Explorer.

    Returns a dict:
        sheet_name: str
        headers: list[str] - original (display) header names
        normalized_headers: list[str] - lowercase header keys matching row dicts
        rows: list[dict] - each row as {normalized_header: value}
        row_count: int
        col_count: int
        has_gene_column: bool
        genes: list[str] | None - sorted unique genes if gene column exists

    Raises ValueError if sheet not found.
    """
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"Workbook not found: {filepath}")

    wb = load_workbook(filepath, data_only=True)

    if sheet_name not in wb.sheetnames:
        wb.close()
        raise ValueError(
            f"Sheet '{sheet_name}' not found. Available: {wb.sheetnames}"
        )

    ws = wb[sheet_name]

    # Detect header row: some sheets use a two-row header where row 1
    # has category spans and row 2 has the actual column names.
    # Heuristic: if row 2 has more non-empty cells than row 1, use row 2.
    top_rows = list(ws.iter_rows(min_row=1, max_row=2))
    if not top_rows:
        wb.close()
        return {
            "sheet_name": sheet_name,
            "headers": [],
            "normalized_headers": [],
            "rows": [],
            "row_count": 0,
            "col_count": 0,
            "has_gene_column": False,
            "genes": None,
        }

    row1_values = [cell.value for cell in top_rows[0]]
    row1_count = sum(1 for v in row1_values if v is not None)

    header_row_idx = 1  # 1-based row number used as the header
    raw_headers = row1_values

    if len(top_rows) > 1:
        row2_values = [cell.value for cell in top_rows[1]]
        row2_count = sum(1 for v in row2_values if v is not None)
        if row2_count > row1_count * 2 and row2_count >= 3:
            # Row 2 looks more like the real header row
            raw_headers = row2_values
            header_row_idx = 2

    # Build header mapping
    header_map = {}
    original_headers = []
    normalized_headers = []
    for idx, h in enumerate(raw_headers):
        if h is not None:
            normalized = _normalize_header(h)
            # Handle duplicate headers by appending column index
            if normalized in header_map:
                normalized = f"{normalized}_{idx}"
            header_map[normalized] = idx
            original_headers.append(str(h).strip())
            normalized_headers.append(normalized)

    # Read data rows — skip rows where ALL cells are None
    data_start_row = header_row_idx + 1
    rows = []
    for row in ws.iter_rows(min_row=data_start_row):
        cells = list(row)
        values = [cell.value for cell in cells]

        if all(v is None for v in values):
            continue

        row_dict = {}
        for normalized, idx in header_map.items():
            if idx < len(cells):
                val = cells[idx].value
                fmt = cells[idx].number_format
            else:
                val = None
                fmt = None
            row_dict[normalized] = _clean_value(val, fmt)
        rows.append(row_dict)

    wb.close()

    # Detect gene column and extract unique genes if present
    has_gene_column = COL_GENE in header_map
    genes = None
    if has_gene_column:
        genes_set = set()
        for row in rows:
            gene = row.get(COL_GENE, "").strip()
            if gene:
                genes_set.add(gene)
        genes = sorted(genes_set, key=str.casefold)

    return {
        "sheet_name": sheet_name,
        "headers": original_headers,
        "normalized_headers": normalized_headers,
        "rows": rows,
        "row_count": len(rows),
        "col_count": len(original_headers),
        "has_gene_column": has_gene_column,
        "genes": genes,
    }


# --- Future dedicated sheet loaders go here ---
# def load_intervention_data(filepath):
#     """Load the 'Intervention' sheet with intervention-specific indexes."""
#     pass
