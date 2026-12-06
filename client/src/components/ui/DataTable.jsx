import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Card } from './Card.jsx';
import { Button } from './Button.jsx';

export function DataTable({
  columns,
  data = [],
  meta = { page: 1, totalPages: 1, total: 0 },
  isLoading = false,
  error = null,
  search = '',
  onSearchChange,
  searchPlaceholder = 'Search records...',
  sortBy,
  sortOrder,
  onSortChange,
  onPageChange,
  emptyTitle = 'No records found',
  emptyDescription = 'Adjust your filters or create a new record to get started.',
  emptyAction = null,
  filters = null,
  onRowClick = null,
}) {
  return (
    <Card className="overflow-hidden">
      {(onSearchChange || filters) ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#151515]/10 bg-[#FFFCF7] px-5 py-3.5">
          {onSearchChange ? (
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#303030]/50" />
              <input
                type="search"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full rounded-xl border border-[#151515]/15 bg-[#F6F0E7]/60 py-2 pl-9 pr-3 text-sm text-[#151515] placeholder:text-[#303030]/50 focus:border-[#B91F35] focus:bg-[#FFFCF7] focus:outline-none"
              />
            </div>
          ) : <div />}
          {filters ? <div className="flex flex-wrap items-center gap-2.5">{filters}</div> : null}
        </div>
      ) : null}

      {error ? (
        <div className="p-8 text-center">
          <p className="text-sm font-semibold text-[#8F1428]">Failed to load records</p>
          <p className="mt-1 text-xs text-[#303030]/75">{error}</p>
        </div>
      ) : isLoading ? (
        <div className="divide-y divide-[#151515]/8 p-5">
          {[...Array(5)].map((_, idx) => (
            <div key={idx} className="flex items-center gap-4 py-3.5 animate-pulse">
              <div className="h-4 w-1/4 rounded bg-[#EDE4D9]" />
              <div className="h-4 w-1/3 rounded bg-[#EDE4D9]" />
              <div className="h-4 w-1/6 rounded bg-[#EDE4D9]" />
              <div className="ml-auto h-4 w-16 rounded bg-[#EDE4D9]" />
            </div>
          ))}
        </div>
      ) : data.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-base font-semibold text-[#151515]">{emptyTitle}</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#303030]/70">{emptyDescription}</p>
          {emptyAction ? <div className="mt-4">{emptyAction}</div> : null}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#151515]/10 bg-[#EDE4D9]/55">
                {columns.map((col) => {
                  const isSorted = sortBy && col.sortKey === sortBy;
                  return (
                    <th
                      key={col.key}
                      className={`px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#303030] ${col.className || ''}`}
                    >
                      {col.sortKey && onSortChange ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSortChange(col.sortKey, isSorted && sortOrder === 'asc' ? 'desc' : 'asc')
                          }
                          className="inline-flex items-center gap-1 hover:text-[#151515]"
                        >
                          <span>{col.label}</span>
                          {isSorted ? (
                            sortOrder === 'asc' ? <ArrowUp className="h-3 w-3 text-[#B91F35]" /> : <ArrowDown className="h-3 w-3 text-[#B91F35]" />
                          ) : null}
                        </button>
                      ) : (
                        col.label
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#151515]/8">
              {data.map((row, index) => (
                <tr
                  key={row._id || row.id || index}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={`transition-colors ${
                    onRowClick ? 'cursor-pointer hover:bg-[#EDE4D9]/45' : 'hover:bg-[#F6F0E7]/60'
                  }`}
                >
                  {columns.map((col) => (
                    <td key={col.key} className={`px-5 py-3.5 align-middle ${col.cellClassName || ''}`}>
                      {col.render ? col.render(row) : row[col.key] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {onPageChange && meta && meta.total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#151515]/10 bg-[#FFFCF7] px-5 py-3 text-xs text-[#303030]">
          <span className="tabular-nums">
            Showing page <strong>{meta.page}</strong> of <strong>{meta.totalPages || 1}</strong> ({meta.total} total)
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={meta.page <= 1}
              onClick={() => onPageChange(meta.page - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={meta.page >= (meta.totalPages || 1)}
              onClick={() => onPageChange(meta.page + 1)}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
