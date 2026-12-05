import React, { useState } from 'react';
import AdminSidebar, { ADMIN_PAGES } from './AdminSidebar.jsx';
import AdminOverview from './AdminOverview.jsx';
import AdminUsers from './AdminUsers.jsx';
import AdminClaims from './AdminClaims.jsx';
import AdminAppointments from './AdminAppointments.jsx';
import AdminAuditLog from './AdminAuditLog.jsx';
import AdminSettings from './AdminSettings.jsx';

/**
 * Separate admin area reached at /admin. It has its own navigation and never
 * renders alongside the clinical suite views.
 */
export default function AdminApp({ currentUser, onExit, onSignOut, onShowToast }) {
  const [page, setPage] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [noticeDismissed, setNoticeDismissed] = useState(false);

  const activePage = ADMIN_PAGES.find((item) => item.id === page) || ADMIN_PAGES[0];

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <a href="#admin-content" className="skip-link">
        Skip to admin content
      </a>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 lg:hidden backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close admin menu"
        />
      )}

      <AdminSidebar
        page={page}
        onSelect={setPage}
        currentUser={currentUser}
        onExit={onExit}
        mobileOpen={mobileMenuOpen}
        setMobileOpen={setMobileMenuOpen}
      />

      <div className="main-content">
        <header className="top-bar">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="lg:hidden w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-700 flex-shrink-0"
              aria-label="Toggle admin menu"
              aria-expanded={mobileMenuOpen}
            >
              <i className="fa-solid fa-bars text-base" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-amber-600 font-bold">
                Admin panel
              </p>
              <h1 className="text-sm sm:text-base font-black text-slate-900 truncate leading-tight">
                {activePage.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              className="btn btn-outline text-xs whitespace-nowrap !hidden sm:!inline-flex"
              onClick={onExit}
            >
              <i className="fa-solid fa-arrow-left text-[10px]" aria-hidden="true" />
              Back to suite
            </button>

            <span className="hidden md:flex flex-col items-end leading-tight min-w-0">
              <span className="text-xs font-bold text-slate-800 truncate max-w-[160px]">
                {currentUser?.name}
              </span>
              <span className="text-[10px] text-slate-500 whitespace-nowrap">
                {currentUser?.role || 'Admin'} · Trial account
              </span>
            </span>

            <button
              type="button"
              className="icon-btn"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
            >
              <i className="fa-solid fa-arrow-right-from-bracket" aria-hidden="true" />
            </button>
          </div>
        </header>

        <main id="admin-content" tabIndex={-1} className="flex-1">
          <div className="main-container">
            {page === 'overview' && <AdminOverview onNavigate={setPage} />}
            {page === 'users' && (
              <AdminUsers currentUser={currentUser} onShowToast={onShowToast} />
            )}
            {page === 'claims' && <AdminClaims />}
            {page === 'appointments' && <AdminAppointments />}
            {page === 'audit' && <AdminAuditLog />}
            {page === 'settings' && <AdminSettings onShowToast={onShowToast} />}
          </div>
        </main>

        {!noticeDismissed && (
          <div role="note" className="trial-notice">
            <i className="fa-solid fa-circle-info" aria-hidden="true" />
            <span>Sample data only. Every admin action is written to the audit log.</span>
            <button
              type="button"
              onClick={() => setNoticeDismissed(true)}
              className="trial-notice__close"
              aria-label="Dismiss sample-data notice"
            >
              <i className="fa-solid fa-xmark" aria-hidden="true" />
            </button>
          </div>
        )}

        <footer className="border-t border-slate-200 bg-white">
          <div className="main-container px-4 sm:px-6 py-4 text-[11px] text-slate-500 text-center">
            <strong>Sample data only.</strong> Admin access is enforced by the server; the audit
            log records identifiers only, never patient data.
          </div>
        </footer>
      </div>
    </div>
  );
}
