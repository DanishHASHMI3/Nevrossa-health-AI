import React from 'react';

export default function Sidebar({
  activePage,
  setActivePage,
  patient,
  onOpenVoiceChat,
  mobileOpen,
  setMobileOpen,
}) {
  const navSections = [
    {
      title: 'Overview',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: 'fa-gauge-high' },
        { id: 'vitals', label: 'Vitals & Live ECG', icon: 'fa-wave-square' },
        { id: 'labs', label: 'Lab Biomarkers', icon: 'fa-flask-vial' },
      ],
    },
    {
      title: 'Clinical & RCM',
      items: [
        { id: 'symptoms', label: 'AI Symptom Triage', icon: 'fa-stethoscope' },
        { id: 'encounters', label: 'Encounters & SOAP', icon: 'fa-file-medical' },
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

  const handleNavClick = (id) => {
    setActivePage(id);
    if (setMobileOpen) setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
      {/* Brand Header */}
      <div className="sidebar-logo flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-teal-400 flex items-center justify-center shadow-md flex-shrink-0">
            <i className="fa-solid fa-heart-pulse text-white text-base" />
          </div>
          <div>
            <h1 className="text-white font-bold text-base tracking-tight leading-tight">Nevrossa</h1>
            <p className="text-[11px] text-teal-400 font-semibold tracking-wide uppercase">
              Clinical Suite AI
            </p>
          </div>
        </div>
        <span className="badge bg-teal-900/60 text-teal-300 text-[10px] border border-teal-500/30">
          v4.8 Ultra
        </span>
      </div>

      {/* Smooth scrollable navigation */}
      <div className="sidebar-nav">
        {navSections.map((sec, idx) => (
          <div key={idx}>
            <div className="sidebar-section">{sec.title}</div>
            {sec.items.map((item) => {
              const isActive = activePage === item.id;
              return (
                <div
                  key={item.id}
                  className={`sidebar-link ${isActive ? 'active' : ''}`}
                  onClick={() => handleNavClick(item.id)}
                >
                  <i className={`fa-solid ${item.icon} w-5 text-sm ${item.isSpecial ? 'text-amber-400' : ''}`} />
                  <span className="flex-1">{item.label}</span>
                  {item.isSpecial && (
                    <span className="badge bg-amber-400/20 text-amber-300 text-[9px] border border-amber-400/40">
                      100/100
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Patient Footer */}
      <div className="sidebar-footer">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-blue-600 to-teal-400 flex items-center justify-center font-bold text-white text-xs border border-white/20 flex-shrink-0">
            {patient?.name
              ? patient.name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
              : 'AM'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-white font-semibold truncate leading-tight">
              {patient?.name || 'Alex Morgan'}
            </p>
            <p className="text-[10px] text-teal-400 font-mono truncate">
              {patient?.id || '#NV-2847193'} · PPO ACTIVE
            </p>
          </div>
          <button
            onClick={onOpenVoiceChat}
            title="Quick Voice Mic"
            className="text-slate-400 hover:text-white p-1 flex-shrink-0"
          >
            <i className="fa-solid fa-microphone text-xs" />
          </button>
        </div>
      </div>
    </aside>
  );
}
