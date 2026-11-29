import React, { useEffect, useRef, useState } from 'react';
import DataState from '../components/DataState.jsx';

/**
 * Shared admin table: debounced search, dropdown filters, server-side
 * pagination, and the loading / empty / error states.
 *
 * `columns` entries: { key, label, render?(row), className?, cellClassName? }
 */
export default function AdminDataTable({
  columns,
  rows = [],
  loading = false,
  error = null,
  onRetry,
  emptyMessage = 'Nothing to show yet.',
  search,
  onSearchChange,
  searchPlaceholder = 'Search…',
  filters = [],
  pagination = null,
  actions = null,
  footerNote = null,
}) {
  const [text, setText] = useState(search || '');
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const handleSearch = (value) => {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onSearchChange?.(value), 300);
  };

  const total = pagination?.total ?? rows.length;
  const page = pagination?.page ?? 1;
  const pageSize = pagination?.pageSize ?? rows.length;
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);

  const goTo = (next) => {
    const clamped = Math.min(totalPages, Math.max(1, next));
    if (clamped !== page) pagination?.onPageChange?.(clamped);
  };

  return (
    <div className="card !p-0 overflow-hidden">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between p-3 sm:p-4 border-b border-slate-200">
        <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
          <label className="admin-search w-full sm:w-64">
            <span className="sr-only">{searchPlaceholder}</span>
            <i className="fa-solid fa-magnifying-glass text-slate-400 text-sm" aria-hidden="true" />
            <input
              type="search"
              value={text}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder={searchPlaceholder}
            />
          </label>

          {filters.map((filter) => (
            <label key={filter.key} className="w-full sm:w-auto">
              <span className="sr-only">{filter.label}</span>
              <select
                value={filter.value}
                onChange={(e) => filter.onChange(e.target.value)}
                className="admin-select"
              >
                <option value="">{filter.label}</option>
                {filter.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>

        {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
      </div>

      <DataState
        loading={loading}
        error={error}
        onRetry={onRetry}
        empty={!loading && !error && rows.length === 0}
        loadingMessage="Loading admin data…"
        emptyMessage={emptyMessage}
      >
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column.key} scope="col" className={column.className}>
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id ?? index}>
                  {columns.map((column) => (
                    <td key={column.key} className={column.cellClassName}>
                      {column.render ? column.render(row) : row[column.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-3 sm:px-4 py-3 border-t border-slate-200 text-xs text-slate-500">
          <span>
            {total === 0 ? 'No results' : `Showing ${first}–${last} of ${total}`}
            {footerNote ? ` · ${footerNote}` : ''}
          </span>

          <div className="flex items-center gap-1.5 self-start sm:self-auto">
            <button
              type="button"
              className="admin-page-btn"
              onClick={() => goTo(page - 1)}
              disabled={page <= 1}
              aria-label="Previous page"
            >
              <i className="fa-solid fa-chevron-left" aria-hidden="true" />
            </button>
            <span className="px-1 font-semibold text-slate-600">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="admin-page-btn"
              onClick={() => goTo(page + 1)}
              disabled={page >= totalPages}
              aria-label="Next page"
            >
              <i className="fa-solid fa-chevron-right" aria-hidden="true" />
            </button>
          </div>
        </div>
      </DataState>
    </div>
  );
}
