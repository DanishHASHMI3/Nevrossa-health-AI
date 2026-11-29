import React from 'react';

/** Colour tone for a status-like badge. Unknown values fall back to neutral. */
const STATUS_TONES = {
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Completed: 'bg-slate-100 text-slate-600 border-slate-200',
  Scheduled: 'bg-blue-50 text-blue-700 border-blue-200',
  Processing: 'bg-amber-50 text-amber-700 border-amber-200',
  Submitted: 'bg-amber-50 text-amber-700 border-amber-200',
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Suspended: 'bg-rose-50 text-rose-700 border-rose-200',
  Denied: 'bg-rose-50 text-rose-700 border-rose-200',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function StatusBadge({ status }) {
  if (!status) return <span className="text-slate-400">—</span>;
  const tone = STATUS_TONES[status] || 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${tone}`}>
      {status}
    </span>
  );
}

/** Short, human labels for audit actions. */
const ACTION_LABELS = {
  'admin.user_create': 'Admin created user',
  'admin.user_update': 'Admin updated user',
  'admin.user_suspend': 'Admin suspended user',
  'admin.user_reactivate': 'Admin reactivated user',
  'admin.password_reset': 'Admin reset password',
  'admin.settings_update': 'Admin updated settings',
  read: 'Read records',
  create: 'Created record',
  update: 'Updated record',
};

export function actionLabel(action) {
  if (!action) return '—';
  return ACTION_LABELS[action] || action.replace(/[._]/g, ' ');
}

function parse(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value) {
  const date = parse(value);
  if (!date) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(value) {
  const date = parse(value);
  if (!date) return '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
