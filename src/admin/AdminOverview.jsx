import React, { useEffect, useState } from 'react';
import DataState from '../components/DataState.jsx';
import { adminApi } from '../lib/adminApi.js';
import { actionLabel, formatDateTime, StatusBadge } from './adminUi.jsx';

function SummaryCard({ label, value, hint, icon, tone, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      {...(onClick ? { type: 'button', onClick, 'aria-label': `Open ${label}` } : {})}
      className="card !p-4 text-left w-full hover:border-slate-300 transition"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="card-title !mb-1">{label}</p>
          <p className="text-3xl font-black text-slate-900 leading-none">{value}</p>
          {hint && <p className="text-[11px] text-slate-500 mt-1.5">{hint}</p>}
        </div>
        <span
          className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-base ${tone}`}
          aria-hidden="true"
        >
          <i className={`fa-solid ${icon}`} />
        </span>
      </div>
    </Tag>
  );
}

export default function AdminOverview({ onNavigate }) {
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));

    adminApi
      .getOverview()
      .then((data) => {
        if (!cancelled) setState({ loading: false, error: null, data });
      })
      .catch((err) => {
        if (!cancelled) setState({ loading: false, error: err.message, data: null });
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const data = state.data;

  return (
    <div className="page !pt-0">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <p className="card-title">Platform snapshot · sample data</p>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900">Admin overview</h2>
        </div>
        <button
          type="button"
          className="btn btn-outline text-xs self-start sm:self-auto"
          onClick={() => setReloadKey((key) => key + 1)}
        >
          <i className="fa-solid fa-rotate-right" aria-hidden="true" />
          Refresh
        </button>
      </div>

      <DataState
        loading={state.loading}
        error={state.error}
        onRetry={() => setReloadKey((key) => key + 1)}
        loadingMessage="Loading platform metrics…"
      >
        {data && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <SummaryCard
                label="Users"
                value={data.users.total}
                hint={`${data.users.active} active · ${data.users.suspended} suspended · ${data.users.admins} admin`}
                icon="fa-users"
                tone="bg-blue-50 text-blue-600"
                onClick={() => onNavigate('users')}
              />
              <SummaryCard
                label="Open claims"
                value={data.claims.open}
                hint={`${data.claims.total} claims on file`}
                icon="fa-file-invoice-dollar"
                tone="bg-amber-50 text-amber-600"
                onClick={() => onNavigate('claims')}
              />
              <SummaryCard
                label="Denied claims"
                value={data.claims.denied}
                hint={`${data.claims.approved} approved`}
                icon="fa-circle-xmark"
                tone="bg-rose-50 text-rose-600"
                onClick={() => onNavigate('claims')}
              />
              <SummaryCard
                label="Chat sessions"
                value={data.chatSessions}
                hint="Distinct patients in AI chat"
                icon="fa-comments"
                tone="bg-teal-50 text-teal-600"
              />
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              <div className="card xl:col-span-1">
                <p className="card-title">Schedule</p>
                <h3 className="font-bold text-slate-900 mb-3">Appointments</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                    <span className="font-semibold text-slate-700">Upcoming</span>
                    <span className="font-black text-slate-900">
                      {data.appointments.upcoming}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                    <span className="font-semibold text-slate-700">All appointments</span>
                    <span className="font-black text-slate-900">{data.appointments.total}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary text-xs w-full mt-3"
                  onClick={() => onNavigate('appointments')}
                >
                  Manage appointments
                  <i className="fa-solid fa-arrow-right text-[10px]" aria-hidden="true" />
                </button>
              </div>

              <div className="card xl:col-span-2">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div>
                    <p className="card-title">Compliance</p>
                    <h3 className="font-bold text-slate-900">Recent admin activity</h3>
                  </div>
                  <button
                    type="button"
                    className="text-xs font-semibold text-blue-700 hover:underline"
                    onClick={() => onNavigate('audit')}
                  >
                    View audit log
                  </button>
                </div>

                {data.recentAudit.length === 0 ? (
                  <div className="state-card">
                    <i className="fa-solid fa-inbox text-slate-400" aria-hidden="true" />
                    <p>No audit entries yet.</p>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 text-xs">
                    {data.recentAudit.map((entry) => (
                      <li key={entry.id} className="py-2.5 flex flex-col sm:flex-row gap-1 sm:gap-3">
                        <span className="text-slate-400 tabular-nums flex-shrink-0">
                          {formatDateTime(entry.createdAt)}
                        </span>
                        <span className="font-semibold text-slate-800 flex-1">
                          {actionLabel(entry.action)}
                        </span>
                        <span className="flex items-center gap-2 flex-shrink-0">
                          <span className="text-slate-500">{entry.userName}</span>
                          <StatusBadge status={entry.userRole} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}
      </DataState>
    </div>
  );
}
