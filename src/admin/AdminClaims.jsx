import React, { useEffect, useState } from 'react';
import AdminDataTable from './AdminDataTable.jsx';
import { adminApi } from '../lib/adminApi.js';
import { StatusBadge, formatDate, formatMoney } from './adminUi.jsx';

const PAGE_SIZE = 10;
const FALLBACK_STATUSES = ['Processing', 'Submitted', 'Pending', 'Approved', 'Denied', 'Paid'];

export default function AdminClaims() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));

    adminApi
      .listClaims({ search, status, page, pageSize: PAGE_SIZE })
      .then((data) => {
        if (!cancelled) setState({ loading: false, error: null, data });
      })
      .catch((err) => {
        if (!cancelled) setState({ loading: false, error: err.message, data: null });
      });

    return () => {
      cancelled = true;
    };
  }, [search, status, page, reloadKey]);

  const data = state.data;
  const statuses = data?.statuses || FALLBACK_STATUSES;

  const columns = [
    {
      key: 'claimNumber',
      label: 'Claim',
      render: (claim) => (
        <div className="min-w-0">
          <span className="block font-semibold text-slate-900 font-mono text-[11px]">
            {claim.claimNumber}
          </span>
          <span className="block text-[11px] text-slate-500 truncate max-w-[220px]">
            {claim.title}
          </span>
        </div>
      ),
    },
    {
      key: 'patientName',
      label: 'Patient',
      className: 'hidden sm:table-cell',
      cellClassName: 'hidden sm:table-cell text-slate-700',
      render: (claim) => claim.patientName,
    },
    {
      key: 'serviceDate',
      label: 'Service date',
      className: 'hidden lg:table-cell',
      cellClassName: 'hidden lg:table-cell text-slate-500 whitespace-nowrap',
      render: (claim) => formatDate(claim.serviceDate),
    },
    {
      key: 'billed',
      label: 'Billed',
      className: 'text-right hidden md:table-cell',
      cellClassName: 'text-right hidden md:table-cell tabular-nums text-slate-700',
      render: (claim) => formatMoney(claim.billed),
    },
    {
      key: 'insurancePaid',
      label: 'Insurer paid',
      className: 'text-right hidden xl:table-cell',
      cellClassName: 'text-right hidden xl:table-cell tabular-nums text-slate-500',
      render: (claim) => formatMoney(claim.insurancePaid),
    },
    {
      key: 'status',
      label: 'Status',
      render: (claim) => <StatusBadge status={claim.status} />,
    },
  ];

  return (
    <div className="page !pt-0">
      <div>
        <p className="card-title">Revenue cycle · sample data</p>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900">Claims</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl">
          All claims on file across patients, with payer status and amounts.
        </p>
      </div>

      <AdminDataTable
        columns={columns}
        rows={data?.rows || []}
        loading={state.loading}
        error={state.error}
        onRetry={() => setReloadKey((key) => key + 1)}
        emptyMessage="No claims match these filters."
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search claim, title or patient…"
        filters={[
          {
            key: 'status',
            label: 'All statuses',
            value: status,
            onChange: (value) => {
              setStatus(value);
              setPage(1);
            },
            options: statuses.map((option) => ({ value: option, label: option })),
          },
        ]}
        pagination={{ page, pageSize: PAGE_SIZE, total: data?.total || 0, onPageChange: setPage }}
      />
    </div>
  );
}
