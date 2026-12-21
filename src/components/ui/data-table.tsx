"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  useReactTable, getCoreRowModel, getSortedRowModel, getFilteredRowModel, getPaginationRowModel,
  type ColumnDef, type SortingState, type ColumnFiltersState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Download, Search } from "lucide-react";
import { Badge, btn, input } from "./primitives";
import { cn } from "@/lib/utils";

export type ColType = "text" | "badge" | "number" | "date" | "php" | "pct" | "bool" | "mono" | "list";
export interface Col { key: string; label: string; type?: ColType; filter?: boolean; width?: string; link?: string /* row key holding href */ }
export type Row = Record<string, unknown> & { _href?: string };

function render(v: unknown, type: ColType = "text") {
  if (v === null || v === undefined || v === "") return <span className="text-muted">—</span>;
  switch (type) {
    case "badge": return <Badge value={String(v)} />;
    case "number": return <span className="tabular">{Number(v).toLocaleString("en-PH")}</span>;
    case "php": return <span className="tabular">{new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 }).format(Number(v))}</span>;
    case "pct": return <span className="tabular">{Number(v).toFixed(1)}%</span>;
    case "date": return <span className="tabular">{String(v).slice(0, 10)}</span>;
    case "bool": return v ? <span className="text-ok">Yes</span> : <span className="text-muted">No</span>;
    case "mono": return <span className="font-mono text-[12.5px]">{String(v)}</span>;
    case "list": return <span className="text-[12.5px]">{(v as string[]).join(", ")}</span>;
    default: return String(v);
  }
}

export function DataTable({ columns, rows, pageSize = 25, exportName, initialFilters, dense }: {
  columns: Col[]; rows: Row[]; pageSize?: number; exportName?: string; initialFilters?: Record<string, string>; dense?: boolean;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>(
    Object.entries(initialFilters ?? {}).map(([id, value]) => ({ id, value })),
  );

  const defs = useMemo<ColumnDef<Row>[]>(() => columns.map((c) => ({
    id: c.key, accessorFn: (r) => r[c.key], header: c.label,
    filterFn: (row, id, value) => !value || String(row.getValue(id)) === value,
    sortingFn: c.type && ["number", "php", "pct"].includes(c.type) ? "basic" : "alphanumeric",
    cell: (ctx) => {
      const node = render(ctx.getValue(), c.type);
      const href = c.link ? (ctx.row.original[c.link] as string | undefined) : undefined;
      return href ? <Link className="text-accent hover:underline" href={href}>{node}</Link> : node;
    },
  })), [columns]);

  const table = useReactTable({
    data: rows, columns: defs, state: { sorting, globalFilter, columnFilters },
    onSortingChange: setSorting, onGlobalFilterChange: setGlobalFilter, onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize } },
    globalFilterFn: (row, _id, value) => {
      const q = String(value).toLowerCase();
      return columns.some((c) => String(row.original[c.key] ?? "").toLowerCase().includes(q));
    },
  });

  const filterCols = columns.filter((c) => c.filter);
  const options = (key: string) => [...new Set(rows.map((r) => r[key]).filter((v) => v !== null && v !== undefined).map(String))].sort();

  function exportCsv() {
    const data = table.getFilteredRowModel().rows.map((r) => r.original);
    const esc = (v: unknown) => {
      let s = Array.isArray(v) ? v.join("; ") : String(v ?? "");
      if (/^[=+\-@]/.test(s)) s = "'" + s; // neutralise spreadsheet formula injection
      return `"${s.replaceAll('"', '""')}"`;
    };
    const csv = [columns.map((c) => esc(c.label)).join(","), ...data.map((r) => columns.map((c) => esc(r[c.key])).join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = `${exportName ?? "export"}.csv`; a.click(); URL.revokeObjectURL(url);
  }

  const filtered = table.getFilteredRowModel().rows.length;
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="relative w-56">
          <Search className="pointer-events-none absolute left-2 top-1.5 h-3.5 w-3.5 text-muted" />
          <input aria-label="Search table" className={cn(input, "pl-7")} placeholder="Search…" value={globalFilter} onChange={(e) => setGlobalFilter(e.target.value)} />
        </div>
        {filterCols.map((c) => (
          <select key={c.key} aria-label={`Filter ${c.label}`} className={cn(input, "w-auto")} value={(table.getColumn(c.key)?.getFilterValue() as string) ?? ""} onChange={(e) => table.getColumn(c.key)?.setFilterValue(e.target.value || undefined)}>
            <option value="">{c.label}: all</option>
            {options(c.key).map((o) => <option key={o} value={o}>{o.replaceAll("_", " ")}</option>)}
          </select>
        ))}
        <span className="ml-auto text-[12px] text-muted tabular">{filtered.toLocaleString()} of {rows.length.toLocaleString()} rows</span>
        {exportName && <button type="button" className={btn} onClick={exportCsv}><Download className="h-3.5 w-3.5" />CSV</button>}
      </div>
      <div className="overflow-x-auto rounded border">
        <table className="w-full border-collapse text-left">
          <thead className="bg-panel-2 text-[12px] uppercase tracking-wide text-muted">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => (
                  <th key={h.id} className="cursor-pointer select-none whitespace-nowrap px-2 py-1.5 font-medium" onClick={h.column.getToggleSortingHandler()}>
                    <span className="inline-flex items-center gap-1">
                      {String(h.column.columnDef.header)}
                      {h.column.getIsSorted() === "asc" ? <ArrowUp className="h-3 w-3" /> : h.column.getIsSorted() === "desc" ? <ArrowDown className="h-3 w-3" /> : null}
                    </span>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.length === 0 && (
              <tr><td colSpan={columns.length} className="px-2 py-6 text-center text-muted">No matching records</td></tr>
            )}
            {table.getRowModel().rows.map((r) => (
              <tr key={r.id} className="border-t hover:bg-panel-2/60">
                {r.getVisibleCells().map((c) => (
                  <td key={c.id} className={cn("px-2 align-top", dense ? "py-1" : "py-1.5")}>
                    {(c.column.columnDef.cell as (x: unknown) => React.ReactNode)(c.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.getPageCount() > 1 && (
        <div className="mt-2 flex items-center justify-end gap-2 text-[12px]">
          <button type="button" className={btn} disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>Prev</button>
          <span className="tabular text-muted">Page {table.getState().pagination.pageIndex + 1} / {table.getPageCount()}</span>
          <button type="button" className={btn} disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>Next</button>
        </div>
      )}
    </div>
  );
}
