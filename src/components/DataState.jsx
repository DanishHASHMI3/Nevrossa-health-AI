import React from 'react';

/**
 * Renders loading, error or empty feedback for a data-backed list.
 * When none of those states apply, the children (the list) are rendered.
 */
export default function DataState({
  loading = false,
  error = null,
  onRetry,
  empty = false,
  loadingMessage = 'Loading sample data…',
  emptyMessage = 'Nothing here yet.',
  children,
}) {
  if (loading) {
    return (
      <div className="state-card" role="status" aria-live="polite">
        <i className="fa-solid fa-circle-notch fa-spin text-teal-600" aria-hidden="true" />
        <p>{loadingMessage}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="state-card error" role="alert">
        <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
        <p>{error}</p>
        {onRetry && (
          <button type="button" className="btn btn-secondary text-xs mt-1" onClick={onRetry}>
            <i className="fa-solid fa-rotate-right" aria-hidden="true" />
            Try again
          </button>
        )}
      </div>
    );
  }

  if (empty) {
    return (
      <div className="state-card">
        <i className="fa-solid fa-inbox text-slate-400" aria-hidden="true" />
        <p>{emptyMessage}</p>
      </div>
    );
  }

  return children;
}
