import React, { useEffect, useState } from 'react';
import AdminDataTable from './AdminDataTable.jsx';
import { adminApi } from '../lib/adminApi.js';
import { actionLabel, formatDateTime } from './adminUi.jsx';

const PAGE_SIZE = 15;

export default function AdminAuditLog() {
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));

    adminApi
      .listAuditLog({ search, action, page, pageSize: PAGE_SIZE })
      .then((data) => {
        if (!cancelled) setState({ loading: false, error: null, data });
      })
      .catch((err) => {
        if (!cancelled) setState({ loading: false, error: err.message, data: null });
      });

    return () => {
      cancelled = true;
    };
  }, [search, action, page, reloadKey]);

  const data = state.data;

  const columns = [
    {
      key: 'createdAt',
      label: 'Time',
      cellClassName: 'whitespace-nowrap text-slate-500 tabular-nums',
      render: (entry) => formatDateTime(entry.createdAt),
    },
    {
      key: 'userName',
      label: 'User',
      render: (entry) => (
        <div className="min-w-0">
          <span className="block font-semibold text-slate-900 truncate">{entry.userName}</span>
          <span className="block text-[11px] text-slate-500">{entry.userRole || '—'}</span>
        </div>
      ),
    },
    {
      key: 'action',
      label: 'Action',
      render: (entry) => (
        <div className="min-w-0">
          <span className="block font-semibold text-slate-800">{actionLabel(entry.action)}</span>
          <span className="block text-[10px] text-slate-400 font-mono truncate">{entry.action}</span>
        </div>
      ),
    },
    {
      key: 'resourceType',
      label: 'Resource',
      className: 'hidden md:table-cell',
      cellClassName: 'hidden md:table-cell text-slate-600',
      render: (entry) => (
        <span>
          {entry.resourceType}
          {entry.resourceId && (
            <span className="block text-[10px] text-slate-400 font-mono truncate max-w-[160px]">
              {entry.resourceId}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'ipAddress',
      label: 'IP',
      className: 'hidden xl:table-cell',
      cellClassName: 'hidden xl:table-cell text-slate-500 font-mono text-[11px]',
      render: (entry) => entry.ipAddress || '—',
    },
  ];

  return (
    <div className="page !pt-0">
      <div>
        <p className="card-title">Compliance · append-only</p>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900">Audit log</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl">
          Every admin action — user suspended, password reset, settings changed — is recorded here
          with identifiers only, never patient data.
        </p>
      </div>

      <AdminDataTable
        columns={columns}
        rows={data?.rows || []}
        loading={state.loading}
        error={state.error}
        onRetry={() => setReloadKey((key) => key + 1)}
        emptyMessage="No audit entries yet. Suspending a user or resetting a password will appear here."
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search action, user or email…"
        filters={[
          {
            key: 'action',
            label: 'All actions',
            value: action,
            onChange: (value) => {
              setAction(value);
              setPage(1);
            },
            options: (data?.actions || []).map((option) => ({
              value: option,
              label: actionLabel(option),
            })),
          },
        ]}
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total || 0, onPageChange: setPage }}
      />
    </div>
  );
}
