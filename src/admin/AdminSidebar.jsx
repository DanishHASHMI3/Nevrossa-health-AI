import React from 'react';

export const ADMIN_PAGES = [
  { id: 'overview', label: 'Overview', icon: 'fa-gauge-high', section: 'Admin' },
  { id: 'users', label: 'Users', icon: 'fa-users', section: 'Admin' },
  { id: 'claims', label: 'Claims', icon: 'fa-file-invoice-dollar', section: 'Operations' },
  { id: 'appointments', label: 'Appointments', icon: 'fa-calendar-check', section: 'Operations' },
  { id: 'audit', label: 'Audit log', icon: 'fa-clipboard-list', section: 'Compliance' },
  { id: 'settings', label: 'Settings', icon: 'fa-sliders', section: 'Compliance' },
];

export default function AdminSidebar({
  page,
  onSelect,
  currentUser,
  onExit,
  mobileOpen,
  setMobileOpen,
}) {
  const name = currentUser?.name || 'Admin';
  const initials =
    currentUser?.avatarInitials ||
    name
      .split(' ')
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();

  const sections = [];
  for (const item of ADMIN_PAGES) {
    let group = sections.find((section) => section.title === item.section);
    if (!group) {
      group = { title: item.section, items: [] };
      sections.push(group);
    }
    group.items.push(item);
  }

  const handleSelect = (id) => {
    onSelect(id);
    if (setMobileOpen) setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <aside
      className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}
      aria-label="Admin navigation"
    >
      <div className="sidebar-logo flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-teal-400 flex items-center justify-center shadow-md flex-shrink-0">
            <i className="fa-solid fa-shield-halved text-white text-base" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-white font-bold text-base tracking-tight leading-tight">
              Nevrossa
            </h1>
            <p className="text-[11px] text-amber-300 font-semibold tracking-wide uppercase">
              Admin Panel
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="icon-btn lg:!hidden !min-w-[32px] !min-h-[32px] text-slate-400 hover:text-white hover:!bg-white/10 flex-shrink-0"
          aria-label="Close admin menu"
        >
          <i className="fa-solid fa-xmark text-sm" aria-hidden="true" />
        </button>
      </div>

      <nav className="sidebar-nav">
        {sections.map((section) => (
          <div key={section.title}>
            <div className="sidebar-section">{section.title}</div>
            {section.items.map((item) => {
              const isActive = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sidebar-link ${isActive ? 'active' : ''}`}
                  onClick={() => handleSelect(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <i className={`fa-solid ${item.icon} w-5 text-sm`} aria-hidden="true" />
                  <span className="flex-1">{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}

        <div className="sidebar-section">Session</div>
        <button type="button" className="sidebar-link" onClick={onExit}>
          <i className="fa-solid fa-arrow-left w-5 text-sm" aria-hidden="true" />
          <span className="flex-1">Back to clinical suite</span>
        </button>
      </nav>

      <div className="sidebar-footer">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-amber-500 to-teal-400 flex items-center justify-center font-bold text-white text-xs border border-white/20 flex-shrink-0">
            {initials || 'AD'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-white font-semibold leading-snug break-words">{name}</p>
            <p className="text-[10px] text-amber-300 font-semibold leading-snug break-words mt-0.5">
              {currentUser?.role || 'Admin'}
            </p>
            <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-teal-400/15 text-teal-300 border border-teal-400/30 text-[9px] font-semibold leading-none">
              Trial workspace
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
