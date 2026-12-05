import React, { useEffect, useState } from 'react';
import AdminDataTable from './AdminDataTable.jsx';
import AdminUserModal from './AdminUserModal.jsx';
import { adminApi } from '../lib/adminApi.js';
import { StatusBadge, formatDate } from './adminUi.jsx';

const PAGE_SIZE = 10;
const FALLBACK_ROLES = ['Doctor', 'Billing Staff', 'Patient', 'Admin'];

export default function AdminUsers({ currentUser, onShowToast }) {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const [modal, setModal] = useState(null); // { mode: 'create' | 'edit', user }
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [rowBusy, setRowBusy] = useState(null);
  const [resetResult, setResetResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setState((prev) => ({ ...prev, loading: true, error: null }));

    adminApi
      .listUsers({ search, role, status, page, pageSize: PAGE_SIZE })
      .then((data) => {
        if (!cancelled) setState({ loading: false, error: null, data });
      })
      .catch((err) => {
        if (!cancelled) setState({ loading: false, error: err.message, data: null });
      });

    return () => {
      cancelled = true;
    };
  }, [search, role, status, page, reloadKey]);

  const refresh = () => setReloadKey((key) => key + 1);
  const data = state.data;
  const roles = data?.roles || FALLBACK_ROLES;
  const statuses = data?.statuses || ['Active', 'Suspended'];
  const rows = data?.rows || [];

  const submitModal = async (payload) => {
    setBusy(true);
    setFormError('');
    try {
      if (modal.mode === 'edit') {
        await adminApi.updateUser(modal.user.id, payload);
        onShowToast?.('User updated.', 'success');
      } else {
        await adminApi.createUser(payload);
        onShowToast?.('User created.', 'success');
      }
      setModal(null);
      refresh();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleStatusToggle = async (user) => {
    const next = user.status === 'Suspended' ? 'Active' : 'Suspended';
    if (next === 'Suspended' && !window.confirm(`Suspend ${user.name}? They will not be able to sign in.`)) {
      return;
    }
    setRowBusy(user.id);
    try {
      await adminApi.setUserStatus(user.id, next);
      onShowToast?.(next === 'Suspended' ? 'User suspended.' : 'User reactivated.', 'success');
      refresh();
    } catch (err) {
      onShowToast?.(err.message, 'error');
    } finally {
      setRowBusy(null);
    }
  };

  const handleResetPassword = async (user) => {
    if (!window.confirm(`Reset the password for ${user.name}?`)) return;
    setRowBusy(user.id);
    try {
      const result = await adminApi.resetUserPassword(user.id);
      setResetResult(result);
      onShowToast?.('Password reset. Share the temporary password securely.', 'success');
      refresh();
    } catch (err) {
      onShowToast?.(err.message, 'error');
    } finally {
      setRowBusy(null);
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'User',
      render: (user) => (
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-teal-400 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">
            {user.avatarInitials || user.name?.slice(0, 2).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block font-semibold text-slate-900 truncate">{user.name}</span>
            <span className="block text-[11px] text-slate-500 truncate">{user.email}</span>
          </span>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Role',
      render: (user) => (
        <span
          className={`badge ${
            user.role === 'Admin'
              ? 'bg-amber-50 text-amber-700 border border-amber-200'
              : 'bg-slate-100 text-slate-700'
          }`}
        >
          {user.role}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (user) => <StatusBadge status={user.status || 'Active'} />,
    },
    {
      key: 'createdAt',
      label: 'Created',
      className: 'hidden lg:table-cell',
      cellClassName: 'hidden lg:table-cell text-slate-500',
      render: (user) => formatDate(user.createdAt),
    },
    {
      key: 'actions',
      label: 'Actions',
      className: 'text-right',
      cellClassName: 'text-right',
      render: (user) => {
        const isSelf = user.id === currentUser?.id;
        const isSuspended = user.status === 'Suspended';
        const rowLoading = rowBusy === user.id;
        return (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              className="admin-icon-btn"
              onClick={() => {
                setFormError('');
                setModal({ mode: 'edit', user });
              }}
              title={`Edit ${user.name}`}
              aria-label={`Edit ${user.name}`}
            >
              <i className="fa-solid fa-pen" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`admin-icon-btn ${isSuspended ? 'text-emerald-600' : 'text-amber-600'}`}
              onClick={() => handleStatusToggle(user)}
              disabled={isSelf || rowLoading}
              title={
                isSelf
                  ? 'You cannot suspend your own account'
                  : isSuspended
                    ? `Reactivate ${user.name}`
                    : `Suspend ${user.name}`
              }
              aria-label={isSuspended ? `Reactivate ${user.name}` : `Suspend ${user.name}`}
            >
              <i
                className={`fa-solid ${
                  rowLoading ? 'fa-circle-notch fa-spin' : isSuspended ? 'fa-user-check' : 'fa-user-slash'
                }`}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              className="admin-icon-btn text-slate-500"
              onClick={() => handleResetPassword(user)}
              disabled={rowLoading}
              title={`Reset password for ${user.name}`}
              aria-label={`Reset password for ${user.name}`}
            >
              <i className="fa-solid fa-key" aria-hidden="true" />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="page !pt-0">
      <div>
        <p className="card-title">Accounts &amp; access · sample data</p>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900">Users</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl">
          Add, edit, suspend and reset passwords. Every action is written to the audit log.
        </p>
      </div>

      <AdminDataTable
        columns={columns}
        rows={rows}
        loading={state.loading}
        error={state.error}
        onRetry={refresh}
        emptyMessage="No users match these filters."
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        searchPlaceholder="Search name or email…"
        filters={[
          {
            key: 'role',
            label: 'All roles',
            value: role,
            onChange: (value) => {
              setRole(value);
              setPage(1);
            },
            options: roles.map((option) => ({ value: option, label: option })),
          },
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
        actions={
          <button
            type="button"
            className="btn btn-primary text-xs w-full sm:w-auto"
            onClick={() => {
              setFormError('');
              setModal({ mode: 'create', user: null });
            }}
          >
            <i className="fa-solid fa-user-plus" aria-hidden="true" />
            Add user
          </button>
        }
      />

      {modal && (
        <AdminUserModal
          mode={modal.mode}
          user={modal.user}
          roles={roles}
          busy={busy}
          error={formError}
          onClose={() => setModal(null)}
          onSubmit={submitModal}
        />
      )}

      {resetResult && (
        <div className="modal-overlay" onClick={() => setResetResult(null)}>
          <div
            className="modal-content !max-w-md p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-password-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 mb-3">
              <h2 id="reset-password-title" className="font-bold text-base text-slate-900">
                Temporary password
              </h2>
              <button
                type="button"
                className="icon-btn flex-shrink-0"
                onClick={() => setResetResult(null)}
                aria-label="Close"
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs text-slate-600 mb-3">
              Give this password to <strong>{resetResult.user?.name}</strong>. It is shown once and
              is never stored in readable form.
            </p>
            <p className="font-mono text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5 break-all">
              {resetResult.temporaryPassword}
            </p>

            <div className="flex justify-end gap-2 mt-4">
              <button
                type="button"
                className="btn btn-secondary text-xs"
                onClick={() => {
                  navigator.clipboard?.writeText(resetResult.temporaryPassword).then(
                    () => onShowToast?.('Temporary password copied.', 'success'),
                    () => onShowToast?.('Could not copy. Select the password manually.', 'error')
                  );
                }}
              >
                <i className="fa-solid fa-copy" aria-hidden="true" />
                Copy
              </button>
              <button
                type="button"
                className="btn btn-primary text-xs"
                onClick={() => setResetResult(null)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
