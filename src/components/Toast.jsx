import React from 'react';

export default function Toast({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      className="fixed top-5 right-4 left-4 sm:left-auto z-[200] space-y-2 pointer-events-none flex flex-col items-stretch sm:items-end"
      role="status"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => {
        const bg =
          toast.type === 'success'
            ? 'bg-emerald-800'
            : toast.type === 'error'
            ? 'bg-rose-800'
            : 'bg-slate-800';

        const icon =
          toast.type === 'success'
            ? 'fa-solid fa-circle-check text-emerald-300'
            : toast.type === 'error'
            ? 'fa-solid fa-triangle-exclamation text-rose-300'
            : 'fa-solid fa-circle-info text-blue-300';

        return (
          <div
            key={toast.id}
            className={`p-3 rounded-xl text-white text-xs font-semibold shadow-2xl flex items-center gap-2 pointer-events-auto sm:max-w-sm ${bg}`}
          >
            <i className={icon} aria-hidden="true" />
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="icon-btn !min-w-[26px] !min-h-[26px] text-white/80 hover:text-white hover:!bg-white/15"
            >
              <i className="fa-solid fa-xmark text-[11px]" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
