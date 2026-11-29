import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar.jsx';
import TopBar from './components/TopBar.jsx';
import DrNevrossaChat from './components/DrNevrossaChat.jsx';
import Toast from './components/Toast.jsx';

// Modals
import SoapEncounterModal from './components/SoapEncounterModal.jsx';
import TelehealthModal from './components/TelehealthModal.jsx';
import ClaimModal from './components/ClaimModal.jsx';
import PriorAuthModal from './components/PriorAuthModal.jsx';
import LabUploadModal from './components/LabUploadModal.jsx';

// Views (Strictly Protected Healthcare Modules)
import DashboardView from './views/DashboardView.jsx';
import VitalsView from './views/VitalsView.jsx';
import LabsView from './views/LabsView.jsx';
import SymptomsView from './views/SymptomsView.jsx';
import EncountersView from './views/EncountersView.jsx';
import BillingView from './views/BillingView.jsx';
import TelehealthView from './views/TelehealthView.jsx';
import RecordsView from './views/RecordsView.jsx';
import SettingsView from './views/SettingsView.jsx';
import EvaluationView from './views/EvaluationView.jsx';
import LoginScreen from './components/auth/LoginScreen.jsx';
import SignUpScreen from './components/auth/SignUpScreen.jsx';
import AdminApp from './admin/AdminApp.jsx';

/** The admin panel is served at /admin (same bundle, same session cookie). */
const isAdminPath = () => window.location.pathname.replace(/\/+$/, '') === '/admin';

// Demo personas for the role selector / Switch Role menu. The server session
// role remains authoritative for API access; these only change the local view.
const PERSONAS = {
  Doctor: {
    role: 'Doctor',
    name: 'Dr. Demo Clinician',
    roleBadge: 'Demo Account',
    avatarInitials: 'DC',
  },
  'Billing Staff': {
    role: 'Billing Staff',
    name: 'Marcus Vance',
    roleBadge: 'RCM Admin',
    avatarInitials: 'MV',
  },
  Patient: {
    role: 'Patient',
    name: 'Alex Morgan',
    roleBadge: 'Insured Member',
    avatarInitials: 'AM',
  },
};

export default function App() {
  // The session lives in an httpOnly cookie; the client only holds the profile.
  const [currentUser, setCurrentUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState('login');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setCurrentUser(data?.user ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setAuthReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const [activePage, setActivePage] = useState('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [personaRole, setPersonaRole] = useState(null);
  const [dataState, setDataState] = useState({ loading: false, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [adminOpen, setAdminOpen] = useState(isAdminPath);

  // Keep the admin area in sync with browser back/forward navigation.
  useEffect(() => {
    const sync = () => setAdminOpen(isAdminPath());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const openAdmin = () => {
    window.history.pushState({}, '', '/admin');
    setAdminOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeAdmin = () => {
    window.history.pushState({}, '', '/');
    setAdminOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Clinical State
  const [patient, setPatient] = useState({
    name: 'Alex Morgan',
    email: 'alex.morgan@healthai.test',
    id: '#NV-2847193',
    plan: 'BlueCross BlueShield PPO',
    deductibleMet: 450,
    deductibleMax: 1500,
    oopMet: 1240,
    oopMax: 5000,
    rhr: 54,
    hrv: 48,
    readiness: 87,
    dob: '1994-06-12',
    sex: 'Female',
  });

  const [encounters, setEncounters] = useState([]);
  const [claims, setClaims] = useState([]);
  const [labs, setLabs] = useState([]);
  const [models, setModels] = useState([]);
  const [selectedModelId, setSelectedModelId] = useState('gemini-3.5-flash-lite');

  // Modals & Chat
  const [chatOpen, setChatOpen] = useState(false);
  const [chatQuery, setChatQuery] = useState('');
  const [soapModalOpen, setSoapModalOpen] = useState(false);
  const [encounterToView, setEncounterToView] = useState(null);
  const [telehealthOpen, setTelehealthOpen] = useState(false);
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [priorAuthOpen, setPriorAuthOpen] = useState(false);
  const [labUploadOpen, setLabUploadOpen] = useState(false);

  const handleLogin = async ({ email, password, remember, role }) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, remember }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        return { ok: false, error: data.error || 'Sign-in failed. Please try again.' };
      }

      setCurrentUser(data.user);
      setPersonaRole(role || null);
      setActivePage('dashboard');
      showToast(`Signed in as ${data.user.name} (${data.user.role})`, 'success');
      return { ok: true };
    } catch (_) {
      return { ok: false, error: 'Could not reach the server. Is the API running?' };
    }
  };

  const handleSignup = async ({ name, email, password, role }) => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, role }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        return { ok: false, error: data.error || 'Could not create the account.' };
      }

      setCurrentUser(data.user);
      setPersonaRole(role || null);
      setActivePage('dashboard');
      setAuthMode('login');
      showToast(`Welcome, ${data.user.name} (${data.user.role})`, 'success');
      return { ok: true };
    } catch (_) {
      return { ok: false, error: 'Could not reach the server. Is the API running?' };
    }
  };

  const handleDemoLogin = async ({ role } = {}) => {
    try {
      const res = await fetch('/api/auth/demo', { method: 'POST' });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const message = data.error || 'Demo mode is unavailable.';
        showToast(message, 'error');
        return { ok: false, error: message };
      }

      setCurrentUser(data.user);
      setPersonaRole(role || null);
      setActivePage('dashboard');
      showToast('Demo mode: sample data only. Do not enter real patient information.', 'info');
      return { ok: true };
    } catch (_) {
      return { ok: false, error: 'Could not reach the demo server.' };
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (_) {}
    if (adminOpen) {
      window.history.replaceState({}, '', '/');
      setAdminOpen(false);
    }
    setCurrentUser(null);
    setPersonaRole(null);
    setActivePage('dashboard');
    setAuthMode('login');
    showToast('Signed out.', 'info');
  };

  const handleSwitchRole = (roleId) => {
    if (!PERSONAS[roleId]) return;
    setPersonaRole(roleId);
    showToast(`Viewing as ${roleId} (demo persona)`, 'info');
  };

  const handleRetryData = () => setReloadKey((key) => key + 1);

  const displayUser = personaRole
    ? { ...currentUser, ...PERSONAS[personaRole] }
    : currentUser;

  const isAdminSession = currentUser?.role === 'Admin';

  // /admin is admin-only: anyone else is sent back to the clinical suite.
  useEffect(() => {
    if (adminOpen && currentUser && !isAdminSession) {
      window.history.replaceState({}, '', '/');
      setAdminOpen(false);
    }
  }, [adminOpen, currentUser, isAdminSession]);

  // Toasts
  const [toasts, setToasts] = useState([]);

  const showToast = (message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  };

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Load clinical data only once a session exists (every API route requires auth).
  useEffect(() => {
    if (!currentUser) return undefined;
    let cancelled = false;

    const load = async (url) => {
      const res = await fetch(url);
      if (res.status === 401) {
        if (!cancelled) setCurrentUser(null);
        throw new Error('Session expired');
      }
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return res.json();
    };

    setDataState({ loading: true, error: null });

    Promise.allSettled([
      load('/api/patient'),
      load('/api/encounters'),
      load('/api/claims'),
      load('/api/labs'),
      load('/api/models'),
    ]).then(([patientRes, encountersRes, claimsRes, labsRes, modelsRes]) => {
      if (cancelled) return;

      if (patientRes.status === 'fulfilled') setPatient(patientRes.value);
      if (encountersRes.status === 'fulfilled') setEncounters(encountersRes.value);
      if (claimsRes.status === 'fulfilled') setClaims(claimsRes.value);
      if (labsRes.status === 'fulfilled') setLabs(labsRes.value);
      if (modelsRes.status === 'fulfilled') {
        if (modelsRes.value.models) setModels(modelsRes.value.models);
        if (modelsRes.value.defaultModel) setSelectedModelId(modelsRes.value.defaultModel);
      }

      const failed = [patientRes, encountersRes, claimsRes, labsRes, modelsRes].filter(
        (r) => r.status === 'rejected'
      ).length;

      setDataState({
        loading: false,
        error: failed > 0 ? 'Some demo data could not be loaded from the server.' : null,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [currentUser, reloadKey]);

  const handleUpdatePatient = async (updates) => {
    const updated = { ...patient, ...updates };
    setPatient(updated);
    try {
      await fetch('/api/patient', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
    } catch (_) {}
  };

  const handleSaveEncounter = async (encData) => {
    let savedOk = true;
    try {
      const res = await fetch('/api/encounters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(encData),
      });
      const saved = await res.json();
      if (!res.ok) throw new Error(saved.error || 'Could not save encounter');
      setEncounters((prev) => [saved, ...prev]);
    } catch (_) {
      savedOk = false;
      const fallback = {
        id: `enc-${Date.now()}`,
        date: 'Oct 31, 2026',
        billed: 185,
        insurance: 148,
        patientPay: 37,
        status: 'Signed & Completed',
        ...encData,
      };
      setEncounters((prev) => [fallback, ...prev]);
    }
    showToast(
      savedOk
        ? 'Encounter saved to demo records (sample data only)'
        : 'Server unavailable — encounter kept in this session only.',
      savedOk ? 'success' : 'error'
    );
  };

  const handleSubmitClaim = async (claimData) => {
    let submittedOk = true;
    try {
      const res = await fetch('/api/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(claimData),
      });
      const saved = await res.json();
      if (!res.ok) throw new Error(saved.error || 'Could not submit claim');
      setClaims((prev) => [saved, ...prev]);
    } catch (_) {
      submittedOk = false;
      const fallback = {
        id: `CLM-${Math.floor(100000 + Math.random() * 900000)}`,
        date: 'Oct 31, 2026',
        insurancePaid: Math.round(claimData.billed * 0.8),
        copay: Math.round(claimData.billed * 0.2),
        status: 'Processing',
        ...claimData,
      };
      setClaims((prev) => [fallback, ...prev]);
    }
    showToast(
      submittedOk
        ? 'Claim queued in the demo clearinghouse (sample data only)'
        : 'Server unavailable — claim kept in this session only.',
      submittedOk ? 'success' : 'error'
    );
  };


  const handleResetCache = () => {
    if (window.confirm('Reload the demo and restore the sample dataset?')) {
      handleRetryData();
      showToast('Reloading demo data from the sample dataset.', 'info');
    }
  };

  const handleQuickAsk = (q) => {
    setChatQuery(q);
    setChatOpen(true);
  };

  const handleOpenChatWith = (name) => {
    setChatQuery(`Hello, I'd like to consult with ${name} regarding my clinical records.`);
    setChatOpen(true);
  };

  // Escape closes the mobile navigation drawer and the page stops scrolling behind it.
  useEffect(() => {
    if (!mobileSidebarOpen) return undefined;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileSidebarOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileSidebarOpen]);

  // Wait for the server to confirm (or reject) the existing session cookie.
  if (!authReady) {
    return (
      <div className="min-h-screen min-h-[100dvh] flex items-center justify-center bg-[#0A0E1A] text-slate-400 text-sm">
        <i className="fa-solid fa-circle-notch fa-spin mr-2 text-teal-400" />
        Checking session…
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <Toast toasts={toasts} onDismiss={dismissToast} />
        {authMode === 'signup' ? (
          <SignUpScreen onSignup={handleSignup} onShowLogin={() => setAuthMode('login')} />
        ) : (
          <LoginScreen
            onLogin={handleLogin}
            onDemoLogin={handleDemoLogin}
            onShowToast={showToast}
            onShowSignup={() => setAuthMode('signup')}
          />
        )}
      </>
    );
  }

  // The admin area is a separate screen with its own navigation. The server
  // enforces the Admin role on every /api/admin route; this only renders it.
  if (adminOpen && isAdminSession) {
    return (
      <>
        <Toast toasts={toasts} onDismiss={dismissToast} />
        <AdminApp
          currentUser={currentUser}
          onExit={closeAdmin}
          onSignOut={handleSignOut}
          onShowToast={showToast}
        />
      </>
    );
  }

  return (
    <div className={`min-h-screen bg-[#F8FAFC] app-shell ${chatOpen ? 'chat-open' : ''}`}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Toast notifications */}
      <Toast toasts={toasts} onDismiss={dismissToast} />

      {/* Sidebar Navigation */}
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        patient={patient}
        currentUser={displayUser}
        onOpenVoiceChat={() => setChatOpen(true)}
        mobileOpen={mobileSidebarOpen}
        setMobileOpen={setMobileSidebarOpen}
        isAdmin={isAdminSession}
        onOpenAdmin={openAdmin}
      />

      {/* Mobile Drawer Backdrop Overlay */}
      {mobileSidebarOpen && (
        <button
          type="button"
          tabIndex={-1}
          className="fixed inset-0 w-full h-full border-0 p-0 bg-black/60 z-30 lg:hidden backdrop-blur-[2px] transition-opacity cursor-default"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close navigation menu"
        />
      )}

      {/* Main Content Area */}
      <div className="main-content">
        {/* Demo notice sits above the sticky bar so the header menus, which open
            just below the bar, can never cover it. */}
        <div
          role="note"
          className="w-full border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-[11px] font-semibold text-amber-900"
        >
          Demo · sample data only · do not enter real patient information
        </div>

        <TopBar
          patient={patient}
          currentUser={displayUser}
          roleId={personaRole || currentUser.role}
          onSwitchRole={handleSwitchRole}
          onOpenNewEncounter={() => {
            setEncounterToView(null);
            setSoapModalOpen(true);
          }}
          onNavigate={(page) => setActivePage(page)}
          onShowToast={showToast}
          onToggleMobileSidebar={() => setMobileSidebarOpen(!mobileSidebarOpen)}
          mobileOpen={mobileSidebarOpen}
          onOpenChatWith={handleOpenChatWith}
          onSignOut={handleSignOut}
        />

        <main id="main-content" tabIndex={-1} className="flex-1">
          <div className="main-container">
            {activePage === 'dashboard' && (
              <DashboardView
                patient={patient}
                onNavigate={(page) => setActivePage(page)}
                onOpenEncounter={() => {
                  setEncounterToView(null);
                  setSoapModalOpen(true);
                }}
                onOpenChatWith={handleOpenChatWith}
                onQuickAsk={handleQuickAsk}
                onJoinTelehealth={() => setTelehealthOpen(true)}
                onShowToast={showToast}
                encounters={encounters}
                claims={claims}
              />
            )}

            {activePage === 'vitals' && (
              <VitalsView onShowToast={showToast} />
            )}

            {activePage === 'labs' && (
              <LabsView
                labs={labs}
                loading={dataState.loading}
                error={dataState.error}
                onRetry={handleRetryData}
                onOpenUploadLab={() => setLabUploadOpen(true)}
                onQuickAsk={handleQuickAsk}
              />
            )}

            {activePage === 'symptoms' && (
              <SymptomsView
                models={models}
                selectedModelId={selectedModelId}
                setSelectedModelId={setSelectedModelId}
                onBookTelehealth={() => setTelehealthOpen(true)}
                onQuickAsk={handleQuickAsk}
                onShowToast={showToast}
              />
            )}

            {activePage === 'encounters' && (
              <EncountersView
                encounters={encounters}
                loading={dataState.loading}
                error={dataState.error}
                onRetry={handleRetryData}
                onOpenNewEncounter={() => {
                  setEncounterToView(null);
                  setSoapModalOpen(true);
                }}
                onViewEncounter={(enc) => {
                  setEncounterToView(enc);
                  setSoapModalOpen(true);
                }}
              />
            )}

            {activePage === 'billing' && (
              <BillingView
                patient={patient}
                claims={claims}
                loading={dataState.loading}
                error={dataState.error}
                onRetry={handleRetryData}
                onOpenNewClaim={() => setClaimModalOpen(true)}
                onOpenPriorAuth={() => setPriorAuthOpen(true)}
                onShowToast={showToast}
              />
            )}

            {activePage === 'telehealth' && (
              <TelehealthView
                onJoinTelehealth={() => setTelehealthOpen(true)}
                onShowToast={showToast}
              />
            )}

            {activePage === 'records' && (
              <RecordsView
                onOpenUploadLab={() => setLabUploadOpen(true)}
                onShowToast={showToast}
              />
            )}

            {activePage === 'evaluation' && (
              <EvaluationView models={models} onShowToast={showToast} />
            )}

            {activePage === 'settings' && (
              <SettingsView
                patient={patient}
                onUpdatePatient={handleUpdatePatient}
                onResetCache={handleResetCache}
                onShowToast={showToast}
              />
            )}
          </div>
        </main>

        {/* Persistent Legal & Clinical Disclaimer */}
        <footer className="border-t border-slate-200 bg-white">
          <div className="main-container px-4 sm:px-6 py-4 text-[11px] sm:text-xs text-slate-500">
            <p className="flex items-start sm:items-center justify-center gap-2 text-center max-w-3xl mx-auto leading-relaxed">
              <i className="fa-solid fa-circle-info text-amber-600 mt-0.5 sm:mt-0 flex-shrink-0" aria-hidden="true" />
              <span>
                <strong>Demo · sample data only.</strong> Do not enter real patient information. Not
                a medical device or a substitute for licensed clinical judgment.
              </span>
            </p>
          </div>
        </footer>
      </div>

      {/* Floating Dr. Nevrossa AI Chat Agent */}
      <DrNevrossaChat
        isOpen={chatOpen}
        setIsOpen={setChatOpen}
        externalQuery={chatQuery}
        onShowToast={showToast}
      />

      {/* Modals */}

      <SoapEncounterModal
        isOpen={soapModalOpen}
        onClose={() => {
          setSoapModalOpen(false);
          setEncounterToView(null);
        }}
        encounterToView={encounterToView}
        onSaveEncounter={handleSaveEncounter}
        onShowToast={showToast}
      />

      <TelehealthModal
        isOpen={telehealthOpen}
        onClose={() => setTelehealthOpen(false)}
        onShowToast={showToast}
      />

      <ClaimModal
        isOpen={claimModalOpen}
        onClose={() => setClaimModalOpen(false)}
        onSubmitClaim={handleSubmitClaim}
        onShowToast={showToast}
      />

      <PriorAuthModal
        isOpen={priorAuthOpen}
        onClose={() => setPriorAuthOpen(false)}
        onShowToast={showToast}
      />

      <LabUploadModal
        isOpen={labUploadOpen}
        onClose={() => setLabUploadOpen(false)}
        onShowToast={showToast}
      />
    </div>
  );
}
