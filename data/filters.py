"""
Filtering and lookup logic.

Contains both screening-specific filters and generic filters used by
the Workbook Explorer. All functions operate on the list[dict] rows
returned by loader.py.
"""

from math import ceil

from data.loader import COL_GENE, COL_CATEGORY, SCREENING_DISPLAY_COLUMNS


def get_genes(rows):
    """Return sorted unique gene names from the data."""
    genes = set()
    for row in rows:
        gene = row.get(COL_GENE, "").strip()
        if gene:
            genes.add(gene)
    return sorted(genes, key=str.casefold)


def get_categories_for_gene(rows, gene):
    """Return sorted unique categories for a given gene (case-insensitive match)."""
    gene_lower = gene.strip().lower()
    categories = set()
    for row in rows:
        if row.get(COL_GENE, "").strip().lower() == gene_lower:
            cat = row.get(COL_CATEGORY, "").strip()
            if cat:
                categories.add(cat)
    return sorted(categories, key=str.casefold)


def filter_rows(rows, gene, category):
    """
    Return all rows matching the given gene and category.

    Matching is case-insensitive with trimmed whitespace.
    Returns a list of dicts with the display columns.
    """
    gene_lower = gene.strip().lower()
    cat_lower = category.strip().lower()

    results = []
    for row in rows:
        row_gene = row.get(COL_GENE, "").strip().lower()
        row_cat = row.get(COL_CATEGORY, "").strip().lower()
        if row_gene == gene_lower and row_cat == cat_lower:
            result = {col: row.get(col, "") for col in SCREENING_DISPLAY_COLUMNS}
            results.append(result)

    return results


# --- Generic filters (used by Workbook Explorer) ---


def search_rows(rows, query):
    """Case-insensitive substring search across all values in each row."""
    query_lower = query.strip().lower()
    if not query_lower:
        return rows
    return [
        row for row in rows
        if any(query_lower in str(v).lower() for v in row.values())
    ]


def filter_rows_by_gene(rows, gene):
    """Filter rows by gene value (case-insensitive)."""
    gene_lower = gene.strip().lower()
    if not gene_lower:
        return rows
    return [
        row for row in rows
        if row.get(COL_GENE, "").strip().lower() == gene_lower
    ]


def paginate_rows(rows, page=1, per_page=50):
    """
    Paginate a list of rows.

    Returns a dict with paginated rows and pagination metadata.
    """
    total = len(rows)
    total_pages = max(1, ceil(total / per_page))
    page = max(1, min(page, total_pages))
    start = (page - 1) * per_page
    return {
        "rows": rows[start:start + per_page],
        "total": total,
        "page": page,
        "per_page": per_page,
        "total_pages": total_pages,
    }
