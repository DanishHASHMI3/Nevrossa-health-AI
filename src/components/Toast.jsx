import React from 'react';

export default function Toast({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div className="fixed top-5 right-5 z-[200] space-y-2 pointer-events-none">
      {toasts.map((toast) => {
        const bg =
          toast.type === 'success'
            ? 'bg-emerald-800'
            : toast.type === 'error'
            ? 'bg-rose-800'
            : 'bg-slate-800';

        return (
          <div
            key={toast.id}
            onClick={() => onDismiss(toast.id)}
            className={`p-3 rounded-xl text-white text-xs font-semibold shadow-2xl flex items-center gap-2 pointer-events-auto cursor-pointer transition transform ${bg}`}
          >
            <i
              className={
                toast.type === 'success'
                  ? 'fa-solid fa-circle-check text-emerald-300'
                  : toast.type === 'error'
                  ? 'fa-solid fa-triangle-exclamation text-rose-300'
                  : 'fa-solid fa-circle-info text-blue-300'
              }
            />
            <span>{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
}
