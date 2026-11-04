import React, { useState, useEffect, useRef } from 'react';

export default function TopBar({
  patient,
  currentUser,
  onOpenNewEncounter,
  onNavigate,
  onShowToast,
  onToggleMobileSidebar,
  onOpenChatWith,
  onSignOut,
  onSwitchRole,
}) {
  const [searchVal, setSearchVal] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);

  const [activeDropdown, setActiveDropdown] = useState(null); // 'notif' | 'msg' | 'profile' | null
  const [hasUnreadNotifs, setHasUnreadNotifs] = useState(true);

  const searchRef = useRef(null);
  const dropdownRef = useRef(null);

  const catalog = [
    { label: 'Clinical Intelligence Dashboard', page: 'dashboard', category: 'Overview' },
    { label: 'Resting Heart Rate & ECG Monitor', page: 'vitals', category: 'Telemetry' },
    { label: 'Lab Biomarkers & Fasting Panels', page: 'labs', category: 'Blood Work' },
    { label: 'Differential Symptom Triage (AI)', page: 'symptoms', category: 'Clinical AI' },
    { label: 'SOAP Encounter Notes (ICD-10 / CPT)', page: 'encounters', category: 'EHR' },
    { label: 'Insurance Copay & Deductible Tool', page: 'billing', category: 'Billing' },
    { label: 'Telehealth Room (Dr. Sarah Chen)', page: 'telehealth', category: 'Virtual Care' },
    { label: 'Medical Records & Audit Logs', page: 'records', category: 'EHR' },
    { label: 'Suite Settings & Security', page: 'settings', category: 'Administration' },
  ];

  const handleSearchChange = (val) => {
    setSearchVal(val);
    const q = val.trim().toLowerCase();
    if (!q) {
      setSearchResults([]);
      setSearchOpen(false);
      return;
    }
    const matched = catalog.filter(
      (c) => c.label.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)
    );
    setSearchResults(matched);
    setSearchOpen(true);
  };

  const handleSelectSearchResult = (page) => {
    onNavigate(page);
    setSearchVal('');
    setSearchOpen(false);
  };

  const toggleDropdown = (id) => {
    setActiveDropdown((prev) => (prev === id ? null : id));
  };

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target) &&
        !e.target.closest('.dropdown-trigger')
      ) {
        setActiveDropdown(null);
      }
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const clearNotifications = () => {
    setHasUnreadNotifs(false);
    onShowToast('All notifications marked as read', 'success');
  };

  return (
    <header className="top-bar">
      {/* Mobile Toggle & Search */}
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleMobileSidebar}
          className="lg:hidden w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-700"
          title="Toggle Navigation Menu"
        >
          <i className="fa-solid fa-bars text-base" />
        </button>

        <div className="search-box relative" ref={searchRef}>
          <i className="fa-solid fa-magnifying-glass text-slate-400 text-sm" />
          <input
            type="text"
            placeholder="Global search: symptoms, codes, tests, workouts..."
            value={searchVal}
            onChange={(e) => handleSearchChange(e.target.value)}
            onFocus={() => searchVal && setSearchOpen(true)}
          />

          {searchOpen && (
            <div className="absolute top-12 left-0 w-80 sm:w-96 max-w-[calc(100vw-32px)] bg-white border border-slate-200 rounded-xl shadow-xl z-50 max-h-80 overflow-y-auto">
              {searchResults.length === 0 ? (
                <div className="p-3 text-xs text-slate-400 text-center">
                  No clinical records found for "{searchVal}"
                </div>
              ) : (
                searchResults.map((m, idx) => (
                  <div
                    key={idx}
                    onClick={() => handleSelectSearchResult(m.page)}
                    className="p-2.5 hover:bg-slate-50 cursor-pointer border-b border-slate-100 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-800">{m.label}</p>
                      <span className="text-[10px] text-blue-600 font-semibold">{m.category}</span>
                    </div>
                    <i className="fa-solid fa-arrow-right text-[10px] text-slate-300" />
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Action Controls & Dropdowns */}
      <div className="flex items-center gap-2" ref={dropdownRef}>
        {/* Status Pill */}
        <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-full text-emerald-800 text-xs font-semibold mr-1">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          Neural Engine: 18ms Latency
        </div>

        {/* Quick Action: Instant SOAP */}
        <button
          onClick={onOpenNewEncounter}
          className="btn btn-primary text-xs !py-2"
        >
          <i className="fa-solid fa-plus mr-1" />
          New SOAP Encounter
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            className="dropdown-trigger relative w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600"
            onClick={() => toggleDropdown('notif')}
          >
            <i className="fa-regular fa-bell" />
            {hasUnreadNotifs && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full" />
            )}
          </button>

          {activeDropdown === 'notif' && (
            <div className="dropdown-menu">
              <div className="p-3 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h4 className="text-xs font-bold uppercase text-slate-600 tracking-wider">
                  Clinical Alerts (3)
                </h4>
                <button
                  onClick={clearNotifications}
                  className="text-xs text-blue-600 font-semibold hover:underline"
                >
                  Mark all read
                </button>
              </div>
              <div className="p-1 text-sm divide-y divide-slate-100">
                <div
                  className="p-2.5 hover:bg-slate-50 cursor-pointer"
                  onClick={() => {
                    onNavigate('vitals');
                    setActiveDropdown(null);
                  }}
                >
                  <p className="font-semibold text-xs text-amber-700">
                    <i className="fa-solid fa-triangle-exclamation mr-1" /> Autonomic HRV Dip
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    7-day RMSSD average dropped below 50ms baseline.
                  </p>
                  <span className="text-[10px] text-slate-400">12 min ago</span>
                </div>
                <div
                  className="p-2.5 hover:bg-slate-50 cursor-pointer"
                  onClick={() => {
                    onNavigate('labs');
                    setActiveDropdown(null);
                  }}
                >
                  <p className="font-semibold text-xs text-emerald-700">
                    <i className="fa-solid fa-vial mr-1" /> Fasting Lipids In-Range
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Quest Diagnostics result indexed & analyzed by Dr. Nevrossa.
                  </p>
                  <span className="text-[10px] text-slate-400">2 hours ago</span>
                </div>
                <div
                  className="p-2.5 hover:bg-slate-50 cursor-pointer"
                  onClick={() => {
                    onNavigate('billing');
                    setActiveDropdown(null);
                  }}
                >
                  <p className="font-semibold text-xs text-blue-700">
                    <i className="fa-solid fa-receipt mr-1" /> Claim #CLM-284719 Approved
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Insurance settled $148.00 with Cleveland Clinic.
                  </p>
                  <span className="text-[10px] text-slate-400">Yesterday</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Messages */}
        <div className="relative">
          <button
            className="dropdown-trigger relative w-9 h-9 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-600"
            onClick={() => toggleDropdown('msg')}
          >
            <i className="fa-regular fa-envelope" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-blue-500 rounded-full" />
          </button>

          {activeDropdown === 'msg' && (
            <div className="dropdown-menu">
              <div className="p-3 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h4 className="text-xs font-bold uppercase text-slate-600 tracking-wider">
                  Doctor Inbox
                </h4>
                <button
                  onClick={() => {
                    onOpenChatWith('Dr. Sarah Chen');
                    setActiveDropdown(null);
                  }}
                  className="text-xs text-blue-600 font-semibold hover:underline"
                >
                  + New message
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                <div
                  className="p-3 hover:bg-slate-50 cursor-pointer flex gap-3"
                  onClick={() => {
                    onOpenChatWith('Dr. Sarah Chen');
                    setActiveDropdown(null);
                  }}
                >
                  <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center flex-shrink-0">
                    SC
                  </div>
                  <div>
                    <div className="flex justify-between items-center">
                      <p className="font-bold text-slate-800">Dr. Sarah Chen, MD</p>
                      <span className="text-[10px] text-slate-400">10:45 AM</span>
                    </div>
                    <p className="text-slate-600 mt-0.5 truncate">
                      I reviewed your Zone 2 cardiac baseline. Continue protocol.
                    </p>
                  </div>
                </div>
                <div
                  className="p-3 hover:bg-slate-50 cursor-pointer flex gap-3"
                  onClick={() => {
                    onOpenChatWith('Coach Mike');
                    setActiveDropdown(null);
                  }}
                >
                  <div className="w-8 h-8 rounded-full bg-orange-100 text-orange-700 font-bold flex items-center justify-center flex-shrink-0">
                    MT
                  </div>
                  <div>
                    <div className="flex justify-between items-center">
                      <p className="font-bold text-slate-800">Coach Mike Thompson</p>
                      <span className="text-[10px] text-slate-400">Yesterday</span>
                    </div>
                    <p className="text-slate-600 mt-0.5 truncate">
                      Cadence 174 looks balanced. Watch knee extension on descent.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* User Menu Trigger & Dropdown */}
        <div className="relative">
          <button
            className="dropdown-trigger flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-xl hover:bg-slate-100/90 active:bg-slate-200/70 border border-transparent hover:border-slate-200 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500"
            onClick={() => toggleDropdown('profile')}
            aria-label="User Profile and Role Menu"
            aria-expanded={activeDropdown === 'profile'}
          >
            {/* Avatar with status indicator */}
            <div className="relative flex-shrink-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 via-teal-600 to-teal-400 text-white font-bold text-xs flex items-center justify-center shadow-sm">
                {currentUser?.avatarInitials ||
                  (patient?.name
                    ? patient.name
                        .split(' ')
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join('')
                    : 'SC')}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
            </div>

            {/* Name & Role Badge (hidden on extra small screens, visible sm+) */}
            <div className="hidden sm:flex flex-col text-left leading-tight">
              <span className="text-xs font-bold text-slate-800 truncate max-w-[130px]">
                {currentUser?.name || patient?.name || 'Dr. Sarah Chen, MD'}
              </span>
              <span className="text-[10px] font-semibold text-teal-600 tracking-wide flex items-center gap-1">
                <span>{currentUser?.role || 'Doctor'}</span>
                <span className="text-slate-300">·</span>
                <span className="text-slate-400 font-normal">{currentUser?.roleBadge || 'Attending'}</span>
              </span>
            </div>

            {/* Animated Chevron */}
            <i
              className={`fa-solid fa-chevron-down text-[10px] text-slate-400 transition-transform duration-200 ${
                activeDropdown === 'profile' ? 'rotate-180 text-teal-600' : ''
              }`}
            />
          </button>

          {activeDropdown === 'profile' && (
            <div className="dropdown-menu right-0 w-72 sm:w-80 max-w-[calc(100vw-24px)] shadow-2xl border border-slate-200 rounded-2xl overflow-hidden bg-white z-50">
              {/* Profile Card Header */}
              <div className="p-4 bg-gradient-to-br from-[#0A1628] to-[#1E293B] text-white">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 to-teal-400 text-white font-bold text-sm flex items-center justify-center shadow-lg shadow-teal-500/25 flex-shrink-0">
                    {currentUser?.avatarInitials ||
                      (patient?.name
                        ? patient.name
                            .split(' ')
                            .map((n) => n[0])
                            .slice(0, 2)
                            .join('')
                        : 'SC')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-sm text-white truncate leading-tight">
                      {currentUser?.name || patient?.name || 'Dr. Sarah Chen, MD'}
                    </p>
                    <p className="text-[11px] text-slate-300 truncate mt-0.5">
                      {currentUser?.email || 'sarah.chen@nevrossa.health'}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-400/20 text-teal-300 border border-teal-400/30">
                        <i className="fa-solid fa-user-doctor text-[9px]" />
                        {currentUser?.role || 'Doctor'}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        Active · HIPAA 2FA
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Navigation & Action Links */}
              <div className="p-2 text-xs">
                {/* Settings Link */}
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('settings');
                    setActiveDropdown(null);
                  }}
                  className="w-full p-2.5 hover:bg-slate-50 rounded-xl cursor-pointer flex items-center justify-between text-slate-700 transition group text-left"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 group-hover:bg-teal-50 group-hover:text-teal-600 transition">
                      <i className="fa-solid fa-sliders text-xs" />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-800 text-xs">Settings</p>
                      <p className="text-[10px] text-slate-400">Clinical preferences &amp; terminal defaults</p>
                    </div>
                  </div>
                  <i className="fa-solid fa-chevron-right text-[10px] text-slate-300 group-hover:text-slate-500 transition" />
                </button>

                {/* Audit & Records Link */}
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('records');
                    setActiveDropdown(null);
                  }}
                  className="w-full p-2.5 hover:bg-slate-50 rounded-xl cursor-pointer flex items-center justify-between text-slate-700 transition group text-left"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 group-hover:bg-blue-50 group-hover:text-blue-600 transition">
                      <i className="fa-solid fa-shield-halved text-xs" />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-800 text-xs">Audit &amp; Records</p>
                      <p className="text-[10px] text-slate-400">HIPAA access history &amp; telemetry</p>
                    </div>
                  </div>
                  <i className="fa-solid fa-chevron-right text-[10px] text-slate-300 group-hover:text-slate-500 transition" />
                </button>

                {/* Switch Role Submenu */}
                <div className="mt-2 pt-2 border-t border-slate-100">
                  <div className="px-2.5 py-1 flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Switch Role
                    </span>
                    <span className="text-[9px] font-mono text-slate-400">Instant Toggle</span>
                  </div>
                  <div className="space-y-1 mt-1">
                    {[
                      {
                        id: 'Doctor',
                        name: 'Dr. Sarah Chen, MD',
                        role: 'Doctor',
                        badge: 'Attending Clinician',
                        icon: 'fa-user-doctor',
                      },
                      {
                        id: 'Billing Staff',
                        name: 'Marcus Vance',
                        role: 'Billing Staff',
                        badge: 'Revenue Cycle Officer',
                        icon: 'fa-file-invoice-dollar',
                      },
                      {
                        id: 'Patient',
                        name: 'Alex Morgan',
                        role: 'Patient',
                        badge: 'Insured Member',
                        icon: 'fa-hospital-user',
                      },
                    ].map((r) => {
                      const isActive = (currentUser?.role || 'Doctor') === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            onSwitchRole?.(r.id);
                            setActiveDropdown(null);
                          }}
                          className={`w-full p-2 rounded-xl text-left flex items-center justify-between transition cursor-pointer ${
                            isActive
                              ? 'bg-teal-50 border border-teal-200/80 text-teal-900 font-semibold shadow-xs'
                              : 'hover:bg-slate-50 text-slate-700 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <i
                              className={`fa-solid ${r.icon} text-xs w-4 flex-shrink-0 ${
                                isActive ? 'text-teal-600' : 'text-slate-400'
                              }`}
                            />
                            <div className="truncate">
                              <p className="text-xs leading-tight font-semibold truncate">{r.role}</p>
                              <p className="text-[10px] text-slate-400 truncate">{r.name}</p>
                            </div>
                          </div>
                          {isActive && (
                            <i className="fa-solid fa-circle-check text-xs text-teal-600 flex-shrink-0 ml-2" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sign Out Action */}
                <div className="mt-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDropdown(null);
                      onSignOut?.();
                    }}
                    className="w-full p-2.5 hover:bg-rose-50 rounded-xl cursor-pointer flex items-center gap-2.5 text-rose-600 font-semibold transition group text-left"
                  >
                    <div className="w-7 h-7 rounded-lg bg-rose-50 group-hover:bg-rose-100 flex items-center justify-center text-rose-600 transition flex-shrink-0">
                      <i className="fa-solid fa-arrow-right-from-bracket text-xs" />
                    </div>
                    <div>
                      <p className="text-xs leading-tight font-semibold">Sign Out</p>
                      <p className="text-[10px] text-rose-400 font-normal">Lock clinical session &amp; return to login</p>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
