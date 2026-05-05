"""
Cancer Screening Guidelines Lookup App

Flask application that serves a web interface for looking up cancer screening
guidelines from an Excel workbook.

Features:
  - Screening Lookup: dedicated gene/category search for the Screening sheet
  - Workbook Explorer: browse any sheet with search, gene filter, and pagination
  - Gene Summary: cross-sheet view of all data for a selected gene

To add a new dedicated sheet tool:
  1. Add a loader function in data/loader.py
  2. Add filter functions in data/filters.py
  3. Add new route group below (e.g. /api/intervention/...)
  4. Add a new tab/section in templates/index.html
"""

import os
from flask import Flask, jsonify, render_template, request

from data.loader import load_screening_data, get_sheet_names, load_sheet_data
from data.filters import (
    get_categories_for_gene, filter_rows,
    search_rows, filter_rows_by_gene, paginate_rows,
)

app = Flask(__name__)

# Path to the Excel workbook (same directory as app.py)
WORKBOOK_PATH = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "Cancer Clinical Validity Document Template.xlsx",
)

# Load data once at startup
screening_data = None
load_error = None

try:
    screening_data = load_screening_data(WORKBOOK_PATH)
except Exception as e:
    load_error = str(e)


# --- Page routes ---

@app.route("/")
def index():
    return render_template("index.html")


# --- Screening API routes ---

@app.route("/api/info")
def api_info():
    if load_error:
        return jsonify({"error": load_error}), 500
    return jsonify({
        "workbook_name": screening_data["workbook_name"],
        "sheet_name": screening_data["sheet_name"],
        "row_count": len(screening_data["rows"]),
    })


@app.route("/api/genes")
def api_genes():
    if load_error:
        return jsonify({"error": load_error}), 500
    return jsonify({"genes": screening_data["genes"]})


@app.route("/api/categories")
def api_categories():
    if load_error:
        return jsonify({"error": load_error}), 500

    gene = request.args.get("gene", "").strip()
    if not gene:
        return jsonify({"error": "Missing 'gene' parameter"}), 400

    categories = get_categories_for_gene(screening_data["rows"], gene)
    return jsonify({"categories": categories})


@app.route("/api/search")
def api_search():
    if load_error:
        return jsonify({"error": load_error}), 500

    gene = request.args.get("gene", "").strip()
    category = request.args.get("category", "").strip()

    if not gene or not category:
        return jsonify({"error": "Both 'gene' and 'category' parameters are required"}), 400

    results = filter_rows(screening_data["rows"], gene, category)
    return jsonify({"results": results, "count": len(results)})


# --- Workbook Explorer API routes ---

# On-demand cache for generic sheet data (keyed by sheet name)
_sheet_cache = {}


def _get_sheet(name):
    """Load a sheet on demand and cache it."""
    if name not in _sheet_cache:
        _sheet_cache[name] = load_sheet_data(WORKBOOK_PATH, name)
    return _sheet_cache[name]


@app.route("/api/sheets")
def api_sheets():
    """List all sheet names in the workbook."""
    try:
        names = get_sheet_names(WORKBOOK_PATH)
        return jsonify({"sheets": names})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/sheet/<name>")
def api_sheet_info(name):
    """Return metadata for a specific sheet (no row data)."""
    try:
        data = _get_sheet(name)
    except ValueError as e:
        return jsonify({"error": str(e)}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 500

    return jsonify({
        "sheet_name": data["sheet_name"],
        "headers": data["headers"],
        "normalized_headers": data["normalized_headers"],
        "row_count": data["row_count"],
        "col_count": data["col_count"],
        "has_gene_column": data["has_gene_column"],
        "genes": data["genes"],
    })


@app.route("/api/sheet/<name>/data")
def api_sheet_data(name):
    """Return filtered, paginated rows for a specific sheet."""
    try:
        data = _get_sheet(name)
    except ValueError as e:
        return jsonify({"error": str(e)}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 500

    rows = data["rows"]

    # Apply text search
    query = request.args.get("q", "").strip()
    if query:
        rows = search_rows(rows, query)

    # Apply gene filter (only if the sheet has a gene column)
    gene = request.args.get("gene", "").strip()
    if gene and data["has_gene_column"]:
        rows = filter_rows_by_gene(rows, gene)

    # Paginate
    page = request.args.get("page", 1, type=int)
    per_page = request.args.get("per_page", 50, type=int)
    per_page = min(per_page, 200)  # cap at 200

    result = paginate_rows(rows, page, per_page)

    return jsonify({
        "sheet_name": data["sheet_name"],
        "headers": data["headers"],
        "normalized_headers": data["normalized_headers"],
        **result,
    })


# --- Gene Summary API routes ---


def _get_gene_bearing_sheets():
    """Return list of (sheet_name, sheet_data) for sheets that have a gene column."""
    result = []
    try:
        names = get_sheet_names(WORKBOOK_PATH)
    except Exception:
        return result
    for name in names:
        try:
            data = _get_sheet(name)
            if data["has_gene_column"]:
                result.append((name, data))
        except Exception:
            continue
    return result


@app.route("/api/summary/genes")
def api_summary_genes():
    """Return sorted list of all unique genes across all gene-bearing sheets."""
    all_genes = set()
    for name, data in _get_gene_bearing_sheets():
        if data["genes"]:
            all_genes.update(data["genes"])
    return jsonify({"genes": sorted(all_genes, key=str.casefold)})


@app.route("/api/summary/gene/<gene_name>")
def api_summary_gene(gene_name):
    """Return cross-sheet results for a single gene, grouped by sheet."""
    gene_name = gene_name.strip()
    if not gene_name:
        return jsonify({"error": "Gene name is required"}), 400

    sections = []
    total_rows = 0

    for name, data in _get_gene_bearing_sheets():
        matching = filter_rows_by_gene(data["rows"], gene_name)
        if matching:
            sections.append({
                "sheet_name": name,
                "headers": data["headers"],
                "normalized_headers": data["normalized_headers"],
                "rows": matching,
                "row_count": len(matching),
            })
            total_rows += len(matching)

    return jsonify({
        "gene": gene_name,
        "sheets_with_matches": len(sections),
        "total_rows": total_rows,
        "sections": sections,
    })


# --- Future dedicated route groups go here ---
# @app.route("/api/intervention/...")


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(debug=True, port=port)
