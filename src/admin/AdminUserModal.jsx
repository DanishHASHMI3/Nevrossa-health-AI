import React, { useEffect, useState } from 'react';

/**
 * Add / edit a user. Editing cannot change the email (it identifies the
 * account); creating requires an initial password.
 */
export default function AdminUserModal({ mode, user, roles, onClose, onSubmit, busy, error }) {
  const isEdit = mode === 'edit';
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(user?.role || 'Doctor');

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isEdit) {
      onSubmit({ name: name.trim(), role });
    } else {
      onSubmit({ name: name.trim(), email: email.trim(), password, role });
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content !max-w-md p-5"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-user-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 mb-3">
          <div>
            <p className="card-title">{isEdit ? 'Edit account' : 'New account'}</p>
            <h2 id="admin-user-modal-title" className="font-bold text-base text-slate-900">
              {isEdit ? user?.name : 'Add a user'}
            </h2>
          </div>
          <button type="button" className="icon-btn flex-shrink-0" onClick={onClose} aria-label="Close">
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label htmlFor="admin-user-name" className="font-bold text-slate-700 block mb-1">
              Full name
            </label>
            <input
              id="admin-user-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="admin-input"
              maxLength={120}
              required
            />
          </div>

          <div>
            <label htmlFor="admin-user-email" className="font-bold text-slate-700 block mb-1">
              Email
            </label>
            <input
              id="admin-user-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="admin-input"
              disabled={isEdit}
              required
            />
            {isEdit && (
              <p className="text-[10px] text-slate-400 mt-1">
                The email is the account identifier and cannot be changed.
              </p>
            )}
          </div>

          {!isEdit && (
            <div>
              <label htmlFor="admin-user-password" className="font-bold text-slate-700 block mb-1">
                Initial password
              </label>
              <input
                id="admin-user-password"
                type="text"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="admin-input font-mono"
                minLength={8}
                autoComplete="new-password"
                required
              />
              <p className="text-[10px] text-slate-400 mt-1">
                At least 8 characters. Share it with the user directly.
              </p>
            </div>
          )}

          <div>
            <label htmlFor="admin-user-role" className="font-bold text-slate-700 block mb-1">
              Role
            </label>
            <select
              id="admin-user-role"
              value={role}
              onChange={(event) => setRole(event.target.value)}
              className="admin-input"
            >
              {roles.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2" role="alert">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" className="btn btn-secondary text-xs" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary text-xs" disabled={busy}>
              {busy ? (
                <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />
              ) : (
                <i className="fa-solid fa-check" aria-hidden="true" />
              )}
              {isEdit ? 'Save changes' : 'Create user'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
