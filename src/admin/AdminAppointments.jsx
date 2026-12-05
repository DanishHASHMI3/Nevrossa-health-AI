import React, { useEffect, useState } from 'react';
import AdminDataTable from './AdminDataTable.jsx';
import { adminApi } from '../lib/adminApi.js';
import { StatusBadge, formatDateTime } from './adminUi.jsx';

const PAGE_SIZE = 10;
const STATUSES = ['Scheduled', 'Completed', 'Cancelled'];
const MODES = [
  { value: 'in-person', label: 'In person' },
  { value: 'telehealth', label: 'Telehealth' },
];

export default function AdminAppointments() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [mode, setMode] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));

    adminApi
      .listAppointments({ search, status, mode, page, pageSize: PAGE_SIZE })
      .then((data) => {
        if (!cancelled) setState({ loading: false, error: null, data });
      })
      .catch((err) => {
        if (!cancelled) setState({ loading: false, error: err.message, data: null });
      });

    return () => {
      cancelled = true;
    };
  }, [search, status, mode, page, reloadKey]);

  const data = state.data;

  const columns = [
    {
      key: 'patientName',
      label: 'Patient',
      render: (appointment) => (
        <div className="min-w-0">
          <span className="block font-semibold text-slate-900 truncate">
            {appointment.patientName}
          </span>
          <span className="block text-[11px] text-slate-500 truncate max-w-[220px]">
            {appointment.provider}
          </span>
        </div>
      ),
    },
    {
      key: 'reason',
      label: 'Reason',
      className: 'hidden md:table-cell',
      cellClassName: 'hidden md:table-cell text-slate-600',
      render: (appointment) => appointment.reason || '—',
    },
    {
      key: 'startsAt',
      label: 'Scheduled',
      cellClassName: 'whitespace-nowrap text-slate-500',
      render: (appointment) => formatDateTime(appointment.startsAt),
    },
    {
      key: 'mode',
      label: 'Mode',
      className: 'hidden sm:table-cell',
      cellClassName: 'hidden sm:table-cell',
      render: (appointment) => (
        <span className="badge bg-slate-100 text-slate-700 capitalize">
          <i
            className={`fa-solid ${
              appointment.mode === 'telehealth' ? 'fa-video' : 'fa-building-user'
            } mr-1 text-[10px]`}
            aria-hidden="true"
          />
          {appointment.mode}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (appointment) => <StatusBadge status={appointment.status} />,
    },
  ];

  return (
    <div className="page !pt-0">
      <div>
        <p className="card-title">Scheduling · sample data</p>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900">Appointments</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl">
          Every booked visit, newest first, filterable by status and mode.
        </p>
      </div>

      <AdminDataTable
        columns={columns}
        rows={data?.rows || []}
        loading={state.loading}
        error={state.error}
        onRetry={() => setReloadKey((key) => key + 1)}
        emptyMessage="No appointments match these filters."
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search patient, provider or reason…"
        filters={[
          {
            key: 'status',
            label: 'All statuses',
            value: status,
            onChange: (value) => {
              setStatus(value);
              setPage(1);
            },
            options: STATUSES.map((option) => ({ value: option, label: option })),
          },
          {
            key: 'mode',
            label: 'All modes',
            value: mode,
            onChange: (value) => {
              setMode(value);
              setPage(1);
            },
            options: MODES,
          },
        ]}
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total || 0, onPageChange: setPage }}
      />
    </div>
  );
}
