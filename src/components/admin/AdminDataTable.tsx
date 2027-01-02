"use client";

import React, { useMemo, useState } from "react";
import { Download, Search, ArrowUpDown, X, ChevronLeft, ChevronRight } from "lucide-react";

export interface AdminColumn<T> {
  key: string;
  label: string;
  align?: "left" | "right" | "center";
  sortValue?: (row: T) => string | number | null;
  render: (row: T) => React.ReactNode;
  csvValue?: (row: T) => string | number;
}

export function AdminDataTable<T extends { id: string | number }>({
  rows,
  columns,
  searchPlaceholder = "Search...",
  searchFn,
  pageSize = 15,
  loading = false,
  emptyMessage = "No matching records found.",
  toolbarExtra,
  onRowClick,
  exportFilename,
  drawerTitle,
  renderDrawer,
}: {
  rows: T[];
  columns: AdminColumn<T>[];
  searchPlaceholder?: string;
  searchFn?: (row: T, query: string) => boolean;
  pageSize?: number;
  loading?: boolean;
  emptyMessage?: string;
  toolbarExtra?: React.ReactNode;
  onRowClick?: (row: T) => void;
  exportFilename?: string;
  drawerTitle?: (row: T) => string;
  renderDrawer?: (row: T, close: () => void) => React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [selectedRow, setSelectedRow] = useState<T | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = !q || !searchFn ? rows : rows.filter((r) => searchFn(r, q));
    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey);
      if (col?.sortValue) {
        list = [...list].sort((a, b) => {
          const av = col.sortValue!(a);
          const bv = col.sortValue!(b);
          if (av === null || av === undefined) return 1;
          if (bv === null || bv === undefined) return -1;
          if (typeof av === "number" && typeof bv === "number") {
            return sortDir === "asc" ? av - bv : bv - av;
          }
          return sortDir === "asc"
            ? String(av).localeCompare(String(bv))
            : String(bv).localeCompare(String(av));
        });
      }
    }
    return list;
  }, [rows, query, searchFn, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const handleExport = () => {
    const header = columns.map((c) => `"${c.label.replace(/"/g, '""')}"`).join(",");
    const body = filtered
      .map((r) =>
        columns
          .map((c) => {
            const val = c.csvValue ? c.csvValue(r) : "";
            return `"${String(val).replace(/"/g, '""')}"`;
          })
          .join(",")
      )
      .join("\n");
    const blob = new Blob([`${header}\n${body}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFilename || "bongo-charts-export.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="adm-panel">
      <div className="adm-toolbar">
        <div className="adm-toolbar-group" style={{ flex: "1 1 180px", minWidth: "0" }}>
          <div style={{ position: "relative", flex: 1, maxWidth: "320px", minWidth: "0" }}>
            <Search
              size={13}
              style={{
                position: "absolute",
                left: "9px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "#9CA3AF",
              }}
            />
            <input
              type="text"
              className="adm-input"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={searchPlaceholder}
              style={{ width: "100%", paddingLeft: "28px" }}
            />
          </div>
          {toolbarExtra}
        </div>

        <div className="adm-toolbar-group">
          <span style={{ fontSize: "12px", color: "#6B7280" }}>
            {filtered.length} records
          </span>
          {exportFilename ? (
            <button type="button" className="adm-btn" onClick={handleExport}>
              <Download size={13} strokeWidth={1.7} />
              Export CSV
            </button>
          ) : null}
        </div>
      </div>

      <div className="adm-table-wrap">
        {loading ? (
          <div className="adm-empty">Loading data...</div>
        ) : pageRows.length === 0 ? (
          <div className="adm-empty">{emptyMessage}</div>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={col.sortValue ? "sortable" : undefined}
                    style={{ textAlign: col.align || "left" }}
                    onClick={col.sortValue ? () => toggleSort(col.key) : undefined}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                      }}
                    >
                      {col.label}
                      {col.sortValue ? <ArrowUpDown size={11} style={{ opacity: sortKey === col.key ? 1 : 0.4 }} /> : null}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row) => (
                <tr
                  key={row.id}
                  className={renderDrawer || onRowClick ? "clickable" : undefined}
                  onClick={() => {
                    if (renderDrawer) setSelectedRow(row);
                    onRowClick?.(row);
                  }}
                >
                  {columns.map((col) => (
                    <td key={col.key} style={{ textAlign: col.align || "left" }}>
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 ? (
        <div className="adm-pagination">
          <span>
            Page {safePage} of {totalPages}
          </span>
          <div style={{ display: "flex", gap: "6px" }}>
            <button
              type="button"
              className="adm-btn"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={13} />
              Prev
            </button>
            <button
              type="button"
              className="adm-btn"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      ) : null}

      {selectedRow && renderDrawer ? (
        <div className="adm-drawer-backdrop" onClick={() => setSelectedRow(null)}>
          <div className="adm-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="adm-drawer-head">
              <h3 className="adm-panel-title">
                {drawerTitle ? drawerTitle(selectedRow) : "Record details"}
              </h3>
              <button
                type="button"
                className="adm-btn"
                onClick={() => setSelectedRow(null)}
                style={{ padding: "5px" }}
              >
                <X size={14} />
              </button>
            </div>
            <div className="adm-drawer-body">
              {renderDrawer(selectedRow, () => setSelectedRow(null))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
