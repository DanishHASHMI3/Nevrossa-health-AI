import React from 'react';

export default function Sidebar({
  activePage,
  setActivePage,
  patient,
  currentUser,
  onOpenVoiceChat,
  mobileOpen,
  setMobileOpen,
  isAdmin = false,
  onOpenAdmin,
  sessionRole,
}) {
  // Clinical record pages return 403 for Billing Staff and Admin on the server,
  // so they are hidden here instead of opening a page that cannot load.
  const RECORD_ROLES = ['Doctor', 'Practice Admin', 'Patient'];
  const userName = currentUser?.name || patient?.name || 'Signed-in user';
  const userRole = currentUser?.role || 'Clinician';
  const userInitials =
    currentUser?.avatarInitials ||
    userName
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  const role = sessionRole || currentUser?.role;
  const canSee = (item) => !item.roles || item.roles.includes(role);

  const navSections = [
    {
      title: 'Overview',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: 'fa-gauge-high' },
        { id: 'vitals', label: 'Vitals & Live ECG', icon: 'fa-wave-square' },
        { id: 'labs', label: 'Lab Biomarkers', icon: 'fa-flask-vial', roles: RECORD_ROLES },
      ],
    },
    {
      title: 'Clinical & RCM',
      items: [
        { id: 'symptoms', label: 'AI Symptom Triage', icon: 'fa-stethoscope' },
        { id: 'encounters', label: 'Encounters & SOAP', icon: 'fa-file-medical', roles: RECORD_ROLES },
        { id: 'billing', label: 'Insurance & Claims', icon: 'fa-file-invoice-dollar' },
        { id: 'telehealth', label: 'Telehealth Clinic', icon: 'fa-video' },
      ],
    },
    {
      title: 'Practice & Records',
      items: [
        { id: 'records', label: 'Medical Records', icon: 'fa-folder-open' },
        { id: 'settings', label: 'Suite Settings', icon: 'fa-sliders' },
      ],
    },
  ];

  // Evaluation is a clinical governance tool; the API enforces Doctor/Admin.
  if (['Doctor', 'Admin'].includes(userRole)) {
    navSections.push({
      title: 'GenAI Evaluation',
      items: [
        { id: 'evaluation', label: 'Evaluation Suite', icon: 'fa-clipboard-check' },
      ],
    });
  }

  // Only an Admin session sees the admin area entry point. For an admin it sits
  // at the very top of the sidebar, because that is their landing screen.
  if (isAdmin) {
    navSections.unshift({
      title: 'Administration',
      items: [{ id: 'admin', label: 'Admin Overview', icon: 'fa-shield-halved' }],
    });
  }

  const handleNavClick = (id) => {
    if (id === 'admin') {
      if (setMobileOpen) setMobileOpen(false);
      onOpenAdmin?.();
      return;
    }

    setActivePage(id);
    if (setMobileOpen) setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <aside
      id="primary-sidebar"
      className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}
      aria-label="Primary navigation"
    >
      {/* Brand Header */}
      <div className="sidebar-logo flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-teal-400 flex items-center justify-center shadow-md flex-shrink-0">
            <i className="fa-solid fa-heart-pulse text-white text-base" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-white font-bold text-base tracking-tight leading-tight">Nevrossa</h1>
            <p className="text-[11px] text-teal-400 font-semibold tracking-wide uppercase">
              Clinical Suite AI
            </p>
          </div>
        </div>
        <span className="badge bg-teal-400/15 text-teal-300 text-[9.5px] border border-teal-400/30 whitespace-nowrap">
          Trial workspace
        </span>
      </div>

      {/* Smooth scrollable navigation */}
      <nav className="sidebar-nav">
        {navSections
          .map((sec) => ({ ...sec, items: sec.items.filter(canSee) }))
          .filter((sec) => sec.items.length > 0)
          .map((sec) => (
          <div key={sec.title}>
            <div className="sidebar-section">{sec.title}</div>
            {sec.items.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sidebar-link ${isActive ? 'active' : ''}`}
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <i className={`fa-solid ${item.icon} w-5 text-sm`} aria-hidden="true" />
                  <span className="flex-1">{item.label}</span>
                  {item.id === 'admin' && (
                    <i className="fa-solid fa-arrow-right text-[10px] opacity-60" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
          ))}
      </nav>

      {/* Signed-in User Footer */}
      <div className="sidebar-footer">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-blue-600 to-teal-400 flex items-center justify-center font-bold text-white text-xs border border-white/20 flex-shrink-0">
            {userInitials || 'NU'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-white font-semibold leading-snug break-words">
              {userName}
            </p>
            <p className="text-[10px] text-teal-400 font-semibold leading-snug break-words mt-0.5">
              {userRole}
            </p>
            {currentUser?.practiceName && (
              <p className="text-[10px] text-slate-400 leading-snug break-words mt-0.5">
                {currentUser.practiceName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenVoiceChat}
            title="Open voice assistant"
            aria-label="Open voice assistant"
            className="icon-btn !min-w-[32px] !min-h-[32px] text-slate-400 hover:text-white hover:!bg-white/10 flex-shrink-0"
          >
            <i className="fa-solid fa-microphone text-xs" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
