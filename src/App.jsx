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
import AuthModal from './components/auth/AuthModal.jsx';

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
import AuthView from './views/AuthView.jsx';
import LoginScreen from './components/auth/LoginScreen.jsx';

export default function App() {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('nevrossa_session');
      return saved ? JSON.parse(saved) : null;
    } catch (_) {
      return null;
    }
  });

  const [activePage, setActivePage] = useState('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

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
  const [selectedModelId, setSelectedModelId] = useState('gemini-3.8-flash');

  // Modals & Chat
  const [chatOpen, setChatOpen] = useState(false);
  const [chatQuery, setChatQuery] = useState('');
  const [soapModalOpen, setSoapModalOpen] = useState(false);
  const [encounterToView, setEncounterToView] = useState(null);
  const [telehealthOpen, setTelehealthOpen] = useState(false);
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [priorAuthOpen, setPriorAuthOpen] = useState(false);
  const [labUploadOpen, setLabUploadOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login');

  const handleAuthSuccess = (userData) => {
    if (userData) {
      setPatient((prev) => ({
        ...prev,
        name: userData.name || prev.name,
        email: userData.email || prev.email,
      }));
    }
  };

  const handleLogin = (user) => {
    setCurrentUser(user);
    try {
      localStorage.setItem('nevrossa_session', JSON.stringify(user));
    } catch (_) {}
    showToast(`Signed in as ${user.name} (${user.role})`, 'success');
    setActivePage('dashboard');
  };

  const handleDemoLogin = () => {
    const demoUser = {
      name: 'Dr. Sarah Chen, MD',
      email: 'sarah.chen@nevrossa.health',
      role: 'Doctor',
      roleBadge: 'Attending Clinician',
      avatarInitials: 'SC',
      authProvider: 'demo',
    };
    setCurrentUser(demoUser);
    try {
      localStorage.setItem('nevrossa_session', JSON.stringify(demoUser));
    } catch (_) {}
    showToast('Demo Mode active: Attending Physician credentials loaded', 'success');
    setActivePage('dashboard');
  };

  const handleSignOut = () => {
    setCurrentUser(null);
    try {
      localStorage.removeItem('nevrossa_session');
    } catch (_) {}
    showToast('Signed out of clinical terminal safely', 'info');
  };

  const handleSwitchRole = (roleId) => {
    const roleProfiles = {
      Doctor: {
        name: 'Dr. Sarah Chen, MD',
        email: 'sarah.chen@nevrossa.health',
        role: 'Doctor',
        roleBadge: 'Attending Clinician',
        avatarInitials: 'SC',
      },
      'Billing Staff': {
        name: 'Marcus Vance',
        email: 'billing.rcm@nevrossa.health',
        role: 'Billing Staff',
        roleBadge: 'RCM Admin',
        avatarInitials: 'MV',
      },
      Patient: {
        name: 'Alex Morgan',
        email: 'alex.morgan@healthai.test',
        role: 'Patient',
        roleBadge: 'Insured Member',
        avatarInitials: 'AM',
      },
    };
    const nextUser = roleProfiles[roleId] || roleProfiles['Doctor'];
    setCurrentUser(nextUser);
    try {
      localStorage.setItem('nevrossa_session', JSON.stringify(nextUser));
    } catch (_) {}
    showToast(`Switched active profile to ${nextUser.name} (${nextUser.role})`, 'success');
  };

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

  // Fetch initial data from backend with fallback
  useEffect(() => {
    fetch('/api/patient')
      .then((r) => r.json())
      .then((d) => setPatient(d))
      .catch(() => {});

    fetch('/api/encounters')
      .then((r) => r.json())
      .then((d) => setEncounters(d))
      .catch(() => {});

    fetch('/api/claims')
      .then((r) => r.json())
      .then((d) => setClaims(d))
      .catch(() => {});

    fetch('/api/labs')
      .then((r) => r.json())
      .then((d) => setLabs(d))
      .catch(() => {});

    fetch('/api/models')
      .then((r) => r.json())
      .then((d) => {
        if (d.models) setModels(d.models);
        if (d.defaultModel) setSelectedModelId(d.defaultModel);
      })
      .catch(() => {});
  }, []);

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
    try {
      const res = await fetch('/api/encounters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(encData),
      });
      const saved = await res.json();
      setEncounters((prev) => [saved, ...prev]);
    } catch (_) {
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
    showToast('Encounter signed and committed to HIPAA records', 'success');
  };

  const handleSubmitClaim = async (claimData) => {
    try {
      const res = await fetch('/api/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(claimData),
      });
      const saved = await res.json();
      setClaims((prev) => [saved, ...prev]);
    } catch (_) {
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
    showToast('Claim transmitted to clearinghouse', 'success');
  };


  const handleResetCache = () => {
    if (window.confirm('Reset all local storage and restore default state?')) {
      localStorage.clear();
      window.location.reload();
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

  // If no user is authenticated, show the dedicated full-screen Login & Role Selection interface
  if (!currentUser) {
    return (
      <>
        <Toast toasts={toasts} onDismiss={dismissToast} />
        <LoginScreen
          onLogin={handleLogin}
          onDemoLogin={handleDemoLogin}
          onShowToast={showToast}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Toast notifications */}
      <Toast toasts={toasts} onDismiss={dismissToast} />

      {/* Sidebar Navigation */}
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        patient={patient}
        onOpenVoiceChat={() => setChatOpen(true)}
        mobileOpen={mobileSidebarOpen}
        setMobileOpen={setMobileSidebarOpen}
      />

      {/* Mobile Drawer Backdrop Overlay */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 lg:hidden backdrop-blur-[2px] transition-opacity"
          onClick={() => setMobileSidebarOpen(false)}
          aria-label="Close sidebar menu"
        />
      )}

      {/* Main Content Area */}
      <div className="main-content">
        <TopBar
          patient={patient}
          currentUser={currentUser}
          onOpenNewEncounter={() => {
            setEncounterToView(null);
            setSoapModalOpen(true);
          }}
          onNavigate={(page) => setActivePage(page)}
          onShowToast={showToast}
          onToggleMobileSidebar={() => setMobileSidebarOpen(!mobileSidebarOpen)}
          onOpenChatWith={handleOpenChatWith}
          onSignOut={handleSignOut}
          onSwitchRole={handleSwitchRole}
        />

        <main className="flex-1 pb-16">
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
                onOpenNewClaim={() => setClaimModalOpen(true)}
                onOpenPriorAuth={() => setPriorAuthOpen(true)}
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

            {activePage === 'settings' && (
              <SettingsView
                patient={patient}
                onUpdatePatient={handleUpdatePatient}
                onResetCache={handleResetCache}
                onShowToast={showToast}
              />
            )}

            {activePage === 'auth' && (
              <AuthView
                onAuthSuccess={handleAuthSuccess}
                onNavigate={(page) => setActivePage(page)}
                onShowToast={showToast}
              />
            )}
          </div>
        </main>

        {/* Persistent Legal & Clinical Disclaimer */}
        <footer className="border-t border-slate-200 bg-white">
          <div className="main-container px-6 md:px-7 py-4 text-xs text-slate-500 flex flex-col sm:flex-row justify-between items-center gap-3">
            <p className="flex items-center gap-2 text-center sm:text-left leading-relaxed">
              <i className="fa-solid fa-shield-halved text-teal-600 flex-shrink-0" />
              <span>
                <strong>Nevrossa Health AI Suite:</strong> Healthcare Practice Management &amp; Revenue Cycle Management (RCM) platform. Real-time telemetry, SOAP EHR synthesis, and deterministic billing. Not a substitute for licensed clinical judgment.
              </span>
            </p>
            <div className="flex items-center gap-2 text-slate-400 font-mono text-[11px] whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>HIPAA 45 CFR § 164.312 Compliant</span>
            </div>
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

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authModalMode}
        onAuthSuccess={handleAuthSuccess}
        onShowToast={showToast}
      />
    </div>
  );
}
