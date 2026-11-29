import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

// ============================================================================
// CLINICAL COHORT REGISTRY DATA (Synthetic Demo Records)
// ============================================================================
const SYNTHETIC_COHORT = [
  {
    id: '#NV-2847193',
    name: 'Alex Morgan',
    age: 32,
    sex: 'Female',
    status: 'Observation',
    statusBadge: 'bg-amber-100 text-amber-800 border-amber-200',
    condition: 'Iliotibial Band Friction / Clinical Observation',
    plan: 'BlueCross BlueShield PPO',
    rhr: 54,
    hrv: 48,
    bp: '118/76',
    spo2: 98.4,
    temp: 98.4,
    rr: 14,
    lastActive: '4 min ago',
    physician: 'Dr. Sarah Chen, MD',
  },
  {
    id: '#NV-2847194',
    name: 'Marcus Vance',
    age: 45,
    sex: 'Male',
    status: 'Stable',
    statusBadge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    condition: 'Post-Op Physical Rehabilitation (Week 14)',
    plan: 'Aetna Choice POS II',
    rhr: 62,
    hrv: 61,
    bp: '122/80',
    spo2: 99.0,
    temp: 98.6,
    rr: 15,
    lastActive: '18 min ago',
    physician: 'Dr. Sarah Chen, MD',
  },
  {
    id: '#NV-2847195',
    name: 'Elena Rostova',
    age: 28,
    sex: 'Female',
    status: 'Review Needed',
    statusBadge: 'bg-rose-100 text-rose-800 border-rose-200',
    condition: 'Exercise-Induced Bronchospasm',
    plan: 'UnitedHealthcare Choice Plus',
    rhr: 71,
    hrv: 39,
    bp: '128/84',
    spo2: 95.8,
    temp: 98.9,
    rr: 19,
    lastActive: '32 min ago',
    physician: 'Dr. James Wilson, DO',
  },
  {
    id: '#NV-2847196',
    name: 'David Kim',
    age: 39,
    sex: 'Male',
    status: 'Stable',
    statusBadge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    condition: 'Hypertension Stage 1 Monitoring',
    plan: 'Cigna Open Access Plus',
    rhr: 58,
    hrv: 56,
    bp: '116/74',
    spo2: 98.8,
    temp: 98.3,
    rr: 13,
    lastActive: '1 hour ago',
    physician: 'Dr. Sarah Chen, MD',
  },
  {
    id: '#NV-2847197',
    name: 'Priya Patel',
    age: 51,
    sex: 'Female',
    status: 'Observation',
    statusBadge: 'bg-amber-100 text-amber-800 border-amber-200',
    condition: 'Microcytic Anemia & Iron Deficiency',
    plan: 'Kaiser Permanente HMO',
    rhr: 66,
    hrv: 44,
    bp: '124/82',
    spo2: 97.2,
    temp: 98.5,
    rr: 16,
    lastActive: '2 hours ago',
    physician: 'Dr. James Wilson, DO',
  },
  {
    id: '#NV-2847198',
    name: 'Jordan Lee',
    age: 34,
    sex: 'Non-binary',
    status: 'Stable',
    statusBadge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    condition: 'Patellofemoral Tracking Rehabilitation',
    plan: 'BlueCross BlueShield PPO',
    rhr: 56,
    hrv: 59,
    bp: '114/72',
    spo2: 99.2,
    temp: 98.2,
    rr: 14,
    lastActive: '3 hours ago',
    physician: 'Dr. Sarah Chen, MD',
  },
];

const INITIAL_ALERTS = [
  {
    id: 'ALT-1091',
    severity: 'moderate',
    severityLabel: 'Moderate Advisory',
    severityClass: 'bg-amber-100 text-amber-800 border-amber-300',
    rule: 'AHA Physiological Baseline Deviation (> 10% below 30-day baseline)',
    title: 'Autonomic Tone Suppression Observed',
    description:
      '7-day rolling HRV (RMSSD) is 48ms against 55ms baseline (-12.7%). Ambulatory monitoring and telemetry review recommended for cardiac autonomic regulation.',
    timestamp: 'Today · 06:30 AM',
    patientRef: 'Alex Morgan (#NV-2847193)',
    reviewed: false,
    reviewedBy: null,
    reviewedAt: null,
    actionModule: 'vitals',
    actionLabel: 'Inspect Telemetry',
  },
  {
    id: 'ALT-1092',
    severity: 'low',
    severityLabel: 'Low / Routine',
    severityClass: 'bg-blue-100 text-blue-800 border-blue-300',
    rule: 'Endocrine Society Reference Range (30 - 100 ng/mL)',
    title: 'Serum 25-OH Vitamin D Borderline',
    description:
      'Recent venous panel indicates 32 ng/mL (near lower baseline threshold). Recommended daily clinical supplementation of 2,000 IU D3 with dietary fats.',
    timestamp: 'Oct 30, 2026 · 02:15 PM',
    patientRef: 'Alex Morgan (#NV-2847193)',
    reviewed: false,
    reviewedBy: null,
    reviewedAt: null,
    actionModule: 'labs',
    actionLabel: 'Review Lab Sheet',
  },
  {
    id: 'ALT-1093',
    severity: 'high',
    severityLabel: 'High Review',
    severityClass: 'bg-rose-100 text-rose-800 border-rose-300',
    rule: 'Prior Authorization Requirement Threshold (Commercial PPO)',
    title: 'Prior Authorization Required for CPT 99214',
    description:
      'Specialist consultation billing requires pre-certification documentation under BlueCross PPO policy #BCBS-992. Expedited clinical review requested.',
    timestamp: 'Oct 29, 2026 · 04:45 PM',
    patientRef: 'Alex Morgan (#NV-2847193)',
    reviewed: true,
    reviewedBy: 'Dr. Sarah Chen, MD',
    reviewedAt: 'Oct 29, 2026 · 05:10 PM',
    actionModule: 'billing',
    actionLabel: 'Review Claims & Prior Auth',
  },
];

const INITIAL_ACTIVITIES = [
  {
    id: 'act-1',
    type: 'encounter',
    icon: 'fa-file-medical',
    iconBg: 'bg-blue-50 text-blue-600',
    title: 'SOAP Encounter Signed & Locked',
    provider: 'Dr. Sarah Chen, MD',
    detail: 'Office Visit · CPT 99214 · ICD-10 M76.31 (Iliotibial Band Syndrome)',
    timestamp: 'Oct 15, 2026 · 04:30 PM',
    destination: 'encounters',
  },
  {
    id: 'act-2',
    type: 'lab',
    icon: 'fa-flask-vial',
    iconBg: 'bg-emerald-50 text-emerald-600',
    title: 'Comprehensive Metabolic Panel Certified',
    provider: 'LabCorp Diagnostic Services',
    detail: 'HbA1c: 5.2% · Fasting Glucose: 86 mg/dL · Ferritin: 89 ng/mL',
    timestamp: 'Oct 15, 2026 · 02:15 PM',
    destination: 'labs',
  },
  {
    id: 'act-3',
    type: 'claim',
    icon: 'fa-file-invoice-dollar',
    iconBg: 'bg-purple-50 text-purple-600',
    title: 'Commercial Insurance Claim Processed',
    provider: 'BlueCross BlueShield Clearinghouse',
    detail: 'Claim #CLM-284719 Approved · Patient Copay $37.00 · Billed $185.00',
    timestamp: 'Oct 15, 2026 · 11:45 AM',
    destination: 'billing',
  },
  {
    id: 'act-4',
    type: 'telemetry',
    icon: 'fa-wave-square',
    iconBg: 'bg-teal-50 text-teal-600',
    title: 'Continuous Lead II Telemetry Synced',
    provider: 'Nevrossa Holter Sensor #NV-ECG-882',
    detail: '14,400 cardiac cycles logged · Resting HR 54 bpm · No arrhythmia',
    timestamp: 'Today · 08:00 AM',
    destination: 'vitals',
  },
  {
    id: 'act-5',
    type: 'telehealth',
    icon: 'fa-video',
    iconBg: 'bg-rose-50 text-rose-600',
    title: 'Telehealth Clinical Check-In Completed',
    provider: 'Dr. Sarah Chen, MD',
    detail: 'Virtual consultation · 25 min · Vitals review and treatment plan confirmed',
    timestamp: 'Oct 14, 2026 · 03:30 PM',
    destination: 'telehealth',
  },
];

// Time-series dataset for Analytics Chart
const ANALYTICS_DATASETS = {
  '24h': {
    labels: ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00', '21:00', 'Now'],
    hrv: [54, 52, 49, 48, 47, 48, 49, 50, 48],
    hr: [51, 49, 53, 58, 64, 60, 56, 53, 54],
    bpSys: [116, 114, 118, 122, 124, 120, 119, 117, 118],
    bpDia: [74, 72, 76, 79, 80, 78, 77, 75, 76],
    spo2: [98.6, 98.8, 98.4, 98.2, 98.5, 98.3, 98.6, 98.5, 98.4],
  },
  '7d': {
    labels: ['D-7', 'D-6', 'D-5', 'D-4', 'D-3', 'D-2', 'Yesterday', 'Today'],
    hrv: [56, 54, 52, 53, 50, 49, 48, 48],
    hr: [53, 54, 55, 54, 56, 55, 54, 54],
    bpSys: [117, 118, 119, 120, 118, 119, 118, 118],
    bpDia: [75, 76, 77, 78, 76, 77, 76, 76],
    spo2: [98.5, 98.4, 98.6, 98.2, 98.3, 98.5, 98.4, 98.4],
  },
  '30d': {
    labels: ['W1-Mon', 'W1-Thu', 'W2-Mon', 'W2-Thu', 'W3-Mon', 'W3-Thu', 'W4-Mon', 'W4-Thu', 'Current'],
    hrv: [60, 58, 59, 57, 55, 53, 51, 49, 48],
    hr: [52, 53, 53, 54, 55, 55, 55, 54, 54],
    bpSys: [116, 117, 118, 119, 120, 119, 118, 118, 118],
    bpDia: [74, 75, 76, 77, 77, 76, 76, 76, 76],
    spo2: [98.6, 98.5, 98.4, 98.3, 98.4, 98.5, 98.4, 98.4, 98.4],
  },
  '90d': {
    labels: ['Month -3', 'M-3 Mid', 'Month -2', 'M-2 Mid', 'Month -1', 'M-1 Mid', 'Current Wk'],
    hrv: [63, 61, 59, 58, 55, 52, 48],
    hr: [51, 52, 53, 54, 54, 55, 54],
    bpSys: [115, 116, 117, 118, 119, 118, 118],
    bpDia: [73, 74, 75, 76, 77, 76, 76],
    spo2: [98.8, 98.7, 98.5, 98.4, 98.4, 98.4, 98.4],
  },
};

export default function DashboardView({
  patient,
  onNavigate,
  onOpenEncounter,
  onOpenChatWith,
  onQuickAsk,
  onJoinTelehealth,
  onShowToast,
  encounters = [],
  claims = [],
}) {
  const [selectedCohortPatient, setSelectedCohortPatient] = useState(SYNTHETIC_COHORT[0]);
  const [cohortSearch, setCohortSearch] = useState('');
  const [cohortFilter, setCohortFilter] = useState('all'); // 'all' | 'observation' | 'stable' | 'review'
  const [chartMetric, setChartMetric] = useState('hrv'); // 'hrv' | 'hr' | 'bp' | 'spo2'
  const [dateRange, setDateRange] = useState('7d'); // '24h' | '7d' | '30d' | '90d'
  const [alerts, setAlerts] = useState(INITIAL_ALERTS);
  const [alertFilter, setAlertFilter] = useState('all'); // 'all' | 'unreviewed' | 'reviewed'
  const [isRefreshing, setIsRefreshing] = useState(false);

  const chartCanvasRef = useRef(null);
  const chartInstanceRef = useRef(null);

  // Active patient data merging current patient state with selected cohort
  const currentSubject = useMemo(() => {
    return {
      ...selectedCohortPatient,
      name: patient?.name || selectedCohortPatient.name,
      id: patient?.id || selectedCohortPatient.id,
      rhr: patient?.rhr || selectedCohortPatient.rhr,
      hrv: patient?.hrv || selectedCohortPatient.hrv,
      plan: patient?.plan || selectedCohortPatient.plan,
    };
  }, [patient, selectedCohortPatient]);

  // Filtered Cohort List
  const filteredCohort = useMemo(() => {
    return SYNTHETIC_COHORT.filter((p) => {
      const matchSearch =
        p.name.toLowerCase().includes(cohortSearch.toLowerCase()) ||
        p.id.toLowerCase().includes(cohortSearch.toLowerCase()) ||
        p.condition.toLowerCase().includes(cohortSearch.toLowerCase());

      if (!matchSearch) return false;

      if (cohortFilter === 'observation') return p.status === 'Observation';
      if (cohortFilter === 'stable') return p.status === 'Stable';
      if (cohortFilter === 'review') return p.status === 'Review Needed';
      return true;
    });
  }, [cohortSearch, cohortFilter]);

  // Cohort statistics
  const cohortStats = useMemo(() => {
    const total = 1428;
    const active = 342;
    const observation = SYNTHETIC_COHORT.filter((p) => p.status === 'Observation').length + 16;
    const reviewNeeded = SYNTHETIC_COHORT.filter((p) => p.status === 'Review Needed').length + 3;
    return { total, active, observation, reviewNeeded };
  }, []);

  // Filtered Alerts
  const filteredAlerts = useMemo(() => {
    if (alertFilter === 'unreviewed') return alerts.filter((a) => !a.reviewed);
    if (alertFilter === 'reviewed') return alerts.filter((a) => a.reviewed);
    return alerts;
  }, [alerts, alertFilter]);

  const unreviewedCount = useMemo(() => {
    return alerts.filter((a) => !a.reviewed).length;
  }, [alerts]);

  // Acknowledge Alert Handler
  const handleAcknowledgeAlert = (alertId) => {
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === alertId
          ? {
              ...a,
              reviewed: true,
              reviewedBy: 'Dr. Sarah Chen, MD (Clinical Staff)',
              reviewedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            }
          : a
      )
    );
    onShowToast?.('Alert acknowledged and committed to clinical audit log.', 'success');
  };

  // Sync / Refresh telemetry
  const handleManualRefresh = () => {
    setIsRefreshing(true);
    onShowToast?.('Synchronizing telemetry stream from clinical monitoring bus...', 'info');
    setTimeout(() => {
      setIsRefreshing(false);
      onShowToast?.('Telemetry synchronized. Real-time baselines up to date.', 'success');
    }, 700);
  };

  // Render Interactive Chart.js Canvas
  useEffect(() => {
    if (!chartCanvasRef.current) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
      chartInstanceRef.current = null;
    }

    const seriesData = ANALYTICS_DATASETS[dateRange] || ANALYTICS_DATASETS['7d'];
    const ctx = chartCanvasRef.current.getContext('2d');

    let datasets = [];
    let yAxisConfig = { min: 30, max: 80 };

    if (chartMetric === 'hrv') {
      datasets = [
        {
          label: 'HRV RMSSD (ms)',
          data: seriesData.hrv,
          borderColor: '#00A3A3',
          backgroundColor: 'rgba(0, 163, 163, 0.12)',
          fill: true,
          tension: 0.35,
          borderWidth: 2.5,
          pointRadius: 4,
          pointBackgroundColor: '#00A3A3',
        },
        {
          label: 'Autonomic Baseline (55 ms)',
          data: new Array(seriesData.hrv.length).fill(55),
          borderColor: '#94A3B8',
          borderDash: [5, 5],
          pointRadius: 0,
          borderWidth: 1.5,
          fill: false,
        },
      ];
      yAxisConfig = { min: 35, max: 70 };
    } else if (chartMetric === 'hr') {
      datasets = [
        {
          label: 'Resting Heart Rate (BPM)',
          data: seriesData.hr,
          borderColor: '#0066CC',
          backgroundColor: 'rgba(0, 102, 204, 0.1)',
          fill: true,
          tension: 0.35,
          borderWidth: 2.5,
          pointRadius: 4,
          pointBackgroundColor: '#0066CC',
        },
        {
          label: 'AHA Target Band (< 60 BPM)',
          data: new Array(seriesData.hr.length).fill(60),
          borderColor: '#EF4444',
          borderDash: [4, 4],
          pointRadius: 0,
          borderWidth: 1.5,
          fill: false,
        },
      ];
      yAxisConfig = { min: 40, max: 75 };
    } else if (chartMetric === 'bp') {
      datasets = [
        {
          label: 'Systolic BP (mmHg)',
          data: seriesData.bpSys,
          borderColor: '#8B5CF6',
          backgroundColor: 'rgba(139, 92, 246, 0.08)',
          fill: true,
          tension: 0.35,
          borderWidth: 2,
          pointRadius: 3,
          pointBackgroundColor: '#8B5CF6',
        },
        {
          label: 'Diastolic BP (mmHg)',
          data: seriesData.bpDia,
          borderColor: '#3B82F6',
          backgroundColor: 'rgba(59, 130, 246, 0.08)',
          fill: true,
          tension: 0.35,
          borderWidth: 2,
          pointRadius: 3,
          pointBackgroundColor: '#3B82F6',
        },
        {
          label: 'Normal Cutoff (120/80)',
          data: new Array(seriesData.bpSys.length).fill(120),
          borderColor: '#D97706',
          borderDash: [4, 4],
          pointRadius: 0,
          borderWidth: 1.5,
          fill: false,
        },
      ];
      yAxisConfig = { min: 60, max: 135 };
    } else if (chartMetric === 'spo2') {
      datasets = [
        {
          label: 'Oxygen Saturation (%)',
          data: seriesData.spo2,
          borderColor: '#059669',
          backgroundColor: 'rgba(5, 150, 105, 0.1)',
          fill: true,
          tension: 0.25,
          borderWidth: 2.5,
          pointRadius: 4,
          pointBackgroundColor: '#059669',
        },
        {
          label: 'Clinical Cutoff (95%)',
          data: new Array(seriesData.spo2.length).fill(95.0),
          borderColor: '#EF4444',
          borderDash: [4, 4],
          pointRadius: 0,
          borderWidth: 1.5,
          fill: false,
        },
      ];
      yAxisConfig = { min: 92, max: 100 };
    }

    chartInstanceRef.current = new Chart(ctx, {
      type: 'line',
      data: {
        labels: seriesData.labels,
        datasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            position: 'top',
            labels: {
              boxWidth: 12,
              font: { size: 11, family: 'Inter' },
              color: '#475569',
            },
          },
          tooltip: {
            backgroundColor: '#0A1628',
            titleFont: { family: 'Inter', size: 12, weight: 'bold' },
            bodyFont: { family: 'JetBrains Mono', size: 11 },
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales: {
          y: {
            min: yAxisConfig.min,
            max: yAxisConfig.max,
            grid: { color: '#F1F5F9' },
            ticks: {
              font: { size: 11, family: 'JetBrains Mono' },
              color: '#64748B',
            },
          },
          x: {
            grid: { display: false },
            ticks: {
              font: { size: 10.5, family: 'Inter' },
              color: '#64748B',
            },
          },
        },
      },
    });

    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
        chartInstanceRef.current = null;
      }
    };
  }, [chartMetric, dateRange]);

  // Statistical summary computed from current chart window
  const chartStats = useMemo(() => {
    const series = ANALYTICS_DATASETS[dateRange] || ANALYTICS_DATASETS['7d'];
    const activeValues =
      chartMetric === 'hrv'
        ? series.hrv
        : chartMetric === 'hr'
        ? series.hr
        : chartMetric === 'bp'
        ? series.bpSys
        : series.spo2;

    const mean = (activeValues.reduce((a, b) => a + b, 0) / activeValues.length).toFixed(1);
    const max = Math.max(...activeValues).toFixed(1);
    const min = Math.min(...activeValues).toFixed(1);
    const stdDev = Math.sqrt(
      activeValues.map((x) => Math.pow(x - Number(mean), 2)).reduce((a, b) => a + b, 0) /
        activeValues.length
    ).toFixed(2);

    return { mean, max, min, stdDev };
  }, [chartMetric, dateRange]);

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-[1680px] mx-auto">
      {/* ====================================================================
          TOP CLINICAL HEADER & SYNCHRONIZATION BAR
          ==================================================================== */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="badge bg-teal-50 text-teal-800 border border-teal-200 font-mono text-[10px] tracking-wider uppercase font-semibold">
              Clinical Intelligence &amp; RCM Dashboard
            </span>
            <span className="badge bg-blue-50 text-blue-700 border border-blue-200 font-mono text-[10px]">
              EHR &amp; Telemetry Node 04
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight font-serif">
            Executive Clinical Overview &amp; Practice Telemetry
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time biometric synthesis, patient cohort surveillance, and deterministic billing verification.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="btn btn-outline text-xs !py-2 !px-3.5 hover:bg-slate-50 flex items-center gap-2"
            title="Poll fresh physiological sensors"
          >
            <i className={`fa-solid fa-arrows-rotate text-teal-600 ${isRefreshing ? 'fa-spin' : ''}`} />
            <span>{isRefreshing ? 'Polling Sensors...' : 'Sync Telemetry'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('encounters')}
            className="btn btn-secondary text-xs !py-2 !px-3.5"
          >
            <i className="fa-solid fa-notes-medical text-blue-600 mr-1.5" />
            Encounter Records ({encounters.length})
          </button>
        </div>
      </div>

      {/* ====================================================================
          SECTION 4.A: PATIENT COHORT OVERVIEW & ACTIVE SUBJECT SELECTOR
          ==================================================================== */}
      <section className="space-y-4">
        {/* Cohort Metric Counters */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="card !p-4 border-l-4 border-l-blue-600 bg-white">
            <p className="card-title text-slate-500">Total Enrolled Cohort</p>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-2xl font-black text-slate-900 font-mono">{cohortStats.total}</span>
              <span className="text-[11px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded-full">
                Registry Active
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Practice patient roster</p>
          </div>

          <div className="card !p-4 border-l-4 border-l-teal-600 bg-white">
            <p className="card-title text-slate-500">Active Monitored Today</p>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-2xl font-black text-teal-700 font-mono">{cohortStats.active}</span>
              <span className="text-[11px] text-teal-700 font-bold bg-teal-50 px-2 py-0.5 rounded-full">
                Telemetry On
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Streaming continuous vitals</p>
          </div>

          <div className="card !p-4 border-l-4 border-l-amber-500 bg-white">
            <p className="card-title text-slate-500">Under Observation</p>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-2xl font-black text-amber-700 font-mono">{cohortStats.observation}</span>
              <span className="text-[11px] text-amber-800 font-bold bg-amber-50 px-2 py-0.5 rounded-full">
                Protocol Active
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Clinical observation queue</p>
          </div>

          <div className="card !p-4 border-l-4 border-l-rose-500 bg-white">
            <p className="card-title text-slate-500">Clinical Review Needed</p>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-2xl font-black text-rose-700 font-mono">{cohortStats.reviewNeeded}</span>
              <span className="text-[11px] text-rose-800 font-bold bg-rose-50 px-2 py-0.5 rounded-full">
                Action Req.
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Threshold alerts pending</p>
          </div>
        </div>

        {/* Patient Cohort Selector Card */}
        <div className="card bg-white border border-slate-200">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <i className="fa-solid fa-hospital-user text-teal-600 text-sm" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                Patient Registry &amp; Active Clinical Context
              </h2>
            </div>
            {/* Search Input */}
            <div className="relative w-full md:w-72">
              <i className="fa-solid fa-magnifying-glass absolute left-3 top-2.5 text-slate-400 text-xs" />
              <input
                type="text"
                aria-label="Search the patient registry"
                placeholder="Search name, ID, diagnosis..."
                value={cohortSearch}
                onChange={(e) => setCohortSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-teal-500 transition"
              />
              {cohortSearch && (
                <button
                  type="button"
                  aria-label="Clear patient search"
                  onClick={() => setCohortSearch('')}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs"
                >
                  <i className="fa-solid fa-xmark" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Status Tabs */}
          <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2 mb-4 text-xs overflow-x-auto">
            <span className="text-slate-400 font-semibold mr-1">Filter:</span>
            {[
              { id: 'all', label: `All Cohort (${SYNTHETIC_COHORT.length})` },
              { id: 'observation', label: 'Under Observation' },
              { id: 'stable', label: 'Stable' },
              { id: 'review', label: 'Review Needed' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={cohortFilter === tab.id}
                onClick={() => setCohortFilter(tab.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition ${
                  cohortFilter === tab.id
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Cohort Chips List */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-44 overflow-y-auto pr-1">
            {filteredCohort.length === 0 ? (
              <div className="col-span-full py-4 text-center text-xs text-slate-400">
                No patients match "{cohortSearch}". <button type="button" onClick={() => { setCohortSearch(''); setCohortFilter('all'); }} className="text-teal-600 font-bold hover:underline">Reset Filters</button>
              </div>
            ) : (
              filteredCohort.map((p) => {
                const isSelected = currentSubject.id === p.id;
                return (
                  <div
                    key={p.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`Set active patient to ${p.name}`}
                    onClick={() => {
                      setSelectedCohortPatient(p);
                      onShowToast?.(`Active patient switched to ${p.name}`, 'info');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedCohortPatient(p);
                        onShowToast?.(`Active patient switched to ${p.name}`, 'info');
                      }
                    }}
                    className={`p-4 rounded-xl border text-xs cursor-pointer transition flex items-center justify-between ${
                      isSelected
                        ? 'border-teal-500 bg-teal-50/50 ring-1 ring-teal-500/30'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 truncate">{p.name}</span>
                        <span className={`text-[9px] px-1.5 py-0.2 rounded-full border font-semibold ${p.statusBadge}`}>
                          {p.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">{p.condition}</p>
                      <p className="font-mono text-[10px] text-slate-400">{p.id} · {p.age}y {p.sex}</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <span className="text-xs font-bold text-slate-700 font-mono">{p.rhr} BPM</span>
                      <p className="text-[10px] text-teal-600 font-mono">HRV {p.hrv}ms</p>
                      {isSelected && (
                        <span className="badge bg-teal-600 text-white text-[9px] !py-0.5 mt-1">Active</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 4.B: COMPREHENSIVE HEALTH METRICS (6 Summary Cards)
          ==================================================================== */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <i className="fa-solid fa-wave-square text-teal-600 text-sm" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
              Real-Time Physiological Telemetry (Summary Baseline)
            </h2>
          </div>
          <span className="text-[11px] text-slate-500 font-mono">
            Lead II Streaming · Continuous Ambulatory Monitor
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {/* 1. Heart Rate */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Open vitals and telemetry"
            className="card cursor-pointer hover:border-blue-400 hover:shadow-md transition bg-white"
            onClick={() => onNavigate('vitals')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNavigate('vitals');
              }
            }}
          >
            <div className="flex justify-between items-start mb-1.5">
              <p className="card-title text-slate-500">Resting Heart Rate</p>
              <span className="badge bg-emerald-50 text-emerald-700 font-mono text-[9.5px]">
                OPTIMAL
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl lg:text-3xl font-extrabold text-slate-900 font-mono tracking-tight">
                {currentSubject.rhr}
              </span>
              <span className="text-[11px] text-slate-500">BPM</span>
            </div>
            <div className="mt-2 text-[11px] flex items-center gap-1 text-emerald-600 font-semibold">
              <i className="fa-solid fa-arrow-trend-down text-[10px]" /> -3 bpm vs 30-day baseline
            </div>
            <div className="mt-1 pt-1 border-t border-slate-100 flex justify-between text-[10px] text-slate-400 font-mono">
              <span>Lead II Stream</span>
              <span>Live · 08:00 AM</span>
            </div>
          </div>

          {/* 2. Blood Pressure */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Open vitals and telemetry"
            className="card cursor-pointer hover:border-blue-400 hover:shadow-md transition bg-white"
            onClick={() => onNavigate('vitals')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNavigate('vitals');
              }
            }}
          >
            <div className="flex justify-between items-start mb-1.5">
              <p className="card-title text-slate-500">Blood Pressure</p>
              <span className="badge bg-emerald-50 text-emerald-700 font-mono text-[9.5px]">
                AHA NORMAL
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl lg:text-3xl font-extrabold text-slate-900 font-mono tracking-tight">
                {currentSubject.bp}
              </span>
              <span className="text-[11px] text-slate-500">mmHg</span>
            </div>
            <div className="mt-2 text-[11px] flex items-center gap-1 text-emerald-600 font-semibold">
              <i className="fa-solid fa-check text-[10px]" /> -4/-2 mmHg stable
            </div>
            <div className="mt-1 pt-1 border-t border-slate-100 flex justify-between text-[10px] text-slate-400 font-mono">
              <span>Cuff In-Clinic</span>
              <span>Today · 06:45 AM</span>
            </div>
          </div>

          {/* 3. Oxygen Saturation */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Open vitals and telemetry"
            className="card cursor-pointer hover:border-blue-400 hover:shadow-md transition bg-white"
            onClick={() => onNavigate('vitals')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNavigate('vitals');
              }
            }}
          >
            <div className="flex justify-between items-start mb-1.5">
              <p className="card-title text-slate-500">Oxygen Saturation</p>
              <span className="badge bg-emerald-50 text-emerald-700 font-mono text-[9.5px]">
                NORMOXIC
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl lg:text-3xl font-extrabold text-slate-900 font-mono tracking-tight">
                {currentSubject.spo2}
              </span>
              <span className="text-[11px] text-slate-500">% SpO2</span>
            </div>
            <div className="mt-2 text-[11px] flex items-center gap-1 text-emerald-600 font-semibold">
              <i className="fa-solid fa-arrow-trend-up text-[10px]" /> +0.3% overnight
            </div>
            <div className="mt-1 pt-1 border-t border-slate-100 flex justify-between text-[10px] text-slate-400 font-mono">
              <span>Pulse Oximetry</span>
              <span>Continuous</span>
            </div>
          </div>

          {/* 4. Body Temperature */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Open vitals and telemetry"
            className="card cursor-pointer hover:border-blue-400 hover:shadow-md transition bg-white"
            onClick={() => onNavigate('vitals')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNavigate('vitals');
              }
            }}
          >
            <div className="flex justify-between items-start mb-1.5">
              <p className="card-title text-slate-500">Body Temperature</p>
              <span className="badge bg-blue-50 text-blue-700 font-mono text-[9.5px]">
                AFEBRILE
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl lg:text-3xl font-extrabold text-slate-900 font-mono tracking-tight">
                {currentSubject.temp}
              </span>
              <span className="text-[11px] text-slate-500">°F</span>
            </div>
            <div className="mt-2 text-[11px] flex items-center gap-1 text-slate-500 font-semibold">
              <span>(36.9 °C)</span> · Stable normal
            </div>
            <div className="mt-1 pt-1 border-t border-slate-100 flex justify-between text-[10px] text-slate-400 font-mono">
              <span>Tympanic</span>
              <span>Today · 07:15 AM</span>
            </div>
          </div>

          {/* 5. Respiratory Rate */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Open vitals and telemetry"
            className="card cursor-pointer hover:border-blue-400 hover:shadow-md transition bg-white"
            onClick={() => onNavigate('vitals')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNavigate('vitals');
              }
            }}
          >
            <div className="flex justify-between items-start mb-1.5">
              <p className="card-title text-slate-500">Respiratory Rate</p>
              <span className="badge bg-emerald-50 text-emerald-700 font-mono text-[9.5px]">
                EUPNEIC
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl lg:text-3xl font-extrabold text-slate-900 font-mono tracking-tight">
                {currentSubject.rr}
              </span>
              <span className="text-[11px] text-slate-500">breaths/min</span>
            </div>
            <div className="mt-2 text-[11px] flex items-center gap-1 text-slate-500 font-semibold">
              <span>Ref: 12-20 bpm</span>
            </div>
            <div className="mt-1 pt-1 border-t border-slate-100 flex justify-between text-[10px] text-slate-400 font-mono">
              <span>Acoustic Sensor</span>
              <span>Baseline</span>
            </div>
          </div>

          {/* 6. HRV RMSSD */}
          <div
            role="button"
            tabIndex={0}
            aria-label="Open vitals and telemetry"
            className="card cursor-pointer hover:border-blue-400 hover:shadow-md transition bg-white"
            onClick={() => onNavigate('vitals')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onNavigate('vitals');
              }
            }}
          >
            <div className="flex justify-between items-start mb-1.5">
              <p className="card-title text-slate-500">HRV (RMSSD)</p>
              <span className="badge bg-amber-50 text-amber-700 font-mono text-[9.5px]">
                SUPPRESSED
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl lg:text-3xl font-extrabold text-amber-600 font-mono tracking-tight">
                {currentSubject.hrv}
              </span>
              <span className="text-[11px] text-slate-500">ms</span>
            </div>
            <div className="mt-2 text-[11px] flex items-center gap-1 text-amber-700 font-semibold">
              <i className="fa-solid fa-triangle-exclamation text-[10px]" /> -7 ms vs 55 baseline
            </div>
            <div className="mt-1 pt-1 border-t border-slate-100 flex justify-between text-[10px] text-slate-400 font-mono">
              <span>7-Day Rolling</span>
              <span>Autonomic Deficit</span>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 4.C: INTERACTIVE HEALTH ANALYTICS (Charts & Filtering)
          ==================================================================== */}
      <section className="card bg-white border border-slate-200 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <i className="fa-solid fa-chart-line text-teal-600 text-sm" />
              <h2 className="text-base font-bold text-slate-900">
                Interactive Health Analytics &amp; Time-Series Trends
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Telemetry trend monitoring with clinical reference bounds and date-window aggregation.
            </p>
          </div>

          {/* Metric Switcher & Date Range Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Metric Dropdown */}
            <select
              aria-label="Chart metric"
              value={chartMetric}
              onChange={(e) => setChartMetric(e.target.value)}
              className="text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-slate-50 text-slate-800 font-semibold focus:outline-none focus:border-teal-500"
            >
              <option value="hrv">HRV Autonomic Tone (RMSSD ms)</option>
              <option value="hr">Resting Heart Rate (BPM)</option>
              <option value="bp">Blood Pressure (Systolic / Diastolic)</option>
              <option value="spo2">Oxygen Saturation (SpO2 %)</option>
            </select>

            {/* Date Range Tabs */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-semibold">
              {[
                { id: '24h', label: '24H' },
                { id: '7d', label: '7D' },
                { id: '30d', label: '30D' },
                { id: '90d', label: '90D' },
              ].map((range) => (
                <button
                  key={range.id}
                  type="button"
                  aria-pressed={dateRange === range.id}
                  onClick={() => setDateRange(range.id)}
                  className={`px-2.5 py-1 rounded-md transition ${
                    dateRange === range.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {range.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Analytics Statistics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/70 p-3 rounded-xl border border-slate-100 text-xs font-mono">
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-sans font-bold">Window Mean:</span>
            <p className="text-sm font-bold text-slate-800 mt-0.5">{chartStats.mean}</p>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-sans font-bold">Peak / Max:</span>
            <p className="text-sm font-bold text-emerald-700 mt-0.5">{chartStats.max}</p>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-sans font-bold">Nadir / Min:</span>
            <p className="text-sm font-bold text-amber-700 mt-0.5">{chartStats.min}</p>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] uppercase font-sans font-bold">Std Deviation (σ):</span>
            <p className="text-sm font-bold text-slate-700 mt-0.5">±{chartStats.stdDev}</p>
          </div>
        </div>

        {/* Chart Canvas */}
        <div className="relative h-72 w-full">
          <canvas ref={chartCanvasRef} />
        </div>

        {/* Dataset Provenance Disclaimer */}
        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100 font-mono">
          <span className="flex items-center gap-1.5">
            <i className="fa-solid fa-circle-check text-emerald-500" />
            Ambulatory Physiological Stream (Sampling: 1 Hz Continuous)
          </span>
          <span>Window: {dateRange.toUpperCase()} · Subject: {currentSubject.name}</span>
        </div>
      </section>

      {/* ====================================================================
          SECTION 4.D & 4.E: CLINICAL ALERTS & RECENT ACTIVITY FEED (2 Cols)
          ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 4.D: Dedicated Clinical Alerts Section */}
        <section className="card bg-white border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <i className="fa-solid fa-triangle-exclamation text-amber-500 text-sm" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                  Clinical Alerts &amp; Rule Thresholds
                </h3>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                {unreviewedCount > 0 && (
                  <span className="badge bg-rose-100 text-rose-700 font-bold text-[10px]">
                    {unreviewedCount} Action Required
                  </span>
                )}
                {/* Filter Tabs */}
                {['all', 'unreviewed', 'reviewed'].map((af) => (
                  <button
                    key={af}
                    type="button"
                    aria-pressed={alertFilter === af}
                    onClick={() => setAlertFilter(af)}
                    className={`px-2 py-0.5 text-[11px] rounded-md font-semibold capitalize ${
                      alertFilter === af
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    {af}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {filteredAlerts.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  <i className="fa-solid fa-shield-heart text-2xl text-emerald-500 mb-2 block" />
                  No alerts in this category. All clinical thresholds within acceptable reference limits.
                </div>
              ) : (
                filteredAlerts.map((alt) => (
                  <div
                    key={alt.id}
                    className={`p-3.5 rounded-xl border transition ${
                      alt.reviewed
                        ? 'border-slate-200 bg-slate-50/70'
                        : alt.severity === 'high'
                        ? 'border-rose-200 bg-rose-50/40'
                        : 'border-amber-200 bg-amber-50/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <span className={`badge text-[9.5px] font-bold border ${alt.severityClass}`}>
                          {alt.severityLabel}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">{alt.id}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">{alt.timestamp}</span>
                    </div>

                    <h4 className="text-xs font-bold text-slate-900 mt-1">{alt.title}</h4>
                    <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{alt.description}</p>
                    <p className="text-[10px] text-slate-400 font-mono mt-1">Rule: {alt.rule}</p>

                    <div className="mt-2.5 pt-2 border-t border-slate-200/60 flex items-center justify-between text-xs">
                      <div className="text-[11px] text-slate-500">
                        {alt.reviewed ? (
                          <span className="text-emerald-700 font-semibold flex items-center gap-1">
                            <i className="fa-solid fa-check-double text-[10px]" />
                            Reviewed by {alt.reviewedBy} ({alt.reviewedAt})
                          </span>
                        ) : (
                          <span className="text-amber-700 font-semibold flex items-center gap-1">
                            <i className="fa-solid fa-clock text-[10px]" />
                            Pending Staff Review
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button type="button"
                          onClick={() => onNavigate(alt.actionModule)}
                          className="text-[11px] text-blue-700 font-bold hover:underline"
                        >
                          {alt.actionLabel} &rarr;
                        </button>
                        {!alt.reviewed && (
                          <button type="button"
                            onClick={() => handleAcknowledgeAlert(alt.id)}
                            className="btn btn-outline !py-0.5 !px-2 text-[10px] font-bold !bg-white hover:border-emerald-500 hover:text-emerald-700"
                          >
                            Acknowledge
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>Deterministic Reference: ACC/AHA &amp; Endocrine Society</span>
            <button type="button"
              onClick={() => onNavigate('settings')}
              className="text-teal-700 font-bold hover:underline"
            >
              Configure Thresholds
            </button>
          </div>
        </section>

        {/* 4.E: Recent Activity Chronological Feed */}
        <section className="card bg-white border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <i className="fa-solid fa-clock-rotate-left text-teal-600 text-sm" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">
                  Chronological Clinical Activity Feed
                </h3>
              </div>
              <button type="button"
                onClick={() => onNavigate('records')}
                className="text-xs text-blue-600 font-semibold hover:underline"
              >
                View Full Records &rarr;
              </button>
            </div>

            <div className="space-y-3">
              {INITIAL_ACTIVITIES.map((act) => (
                <div
                  key={act.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Open ${act.title}`}
                  onClick={() => onNavigate(act.destination)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onNavigate(act.destination);
                    }
                  }}
                  className="p-3 rounded-xl border border-slate-100 hover:border-slate-300 hover:bg-slate-50 transition cursor-pointer flex items-start gap-3"
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs flex-shrink-0 mt-0.5 ${act.iconBg}`}>
                    <i className={`fa-solid ${act.icon}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-slate-900 truncate">{act.title}</p>
                      <span className="text-[10px] text-slate-400 font-mono whitespace-nowrap ml-2">
                        {act.timestamp}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 truncate mt-0.5">{act.detail}</p>
                    <p className="text-[10px] text-teal-600 font-medium mt-0.5">{act.provider}</p>
                  </div>
                  <i className="fa-solid fa-chevron-right text-slate-300 text-xs self-center" />
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>Demo audit trail · sample data only</span>
            <span className="text-amber-600 font-semibold">Sample ledger</span>
          </div>
        </section>
      </div>

      {/* ====================================================================
          SECTION 4.F: QUICK CLINICAL SHORTCUTS & ACTIONS
          ==================================================================== */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <i className="fa-solid fa-bolt text-teal-600 text-sm" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
              Quick Clinical Actions &amp; Navigation
            </h2>
          </div>
          <span className="text-xs text-slate-400">Direct shortcuts to suite modules</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <button type="button"
            onClick={() => onQuickAsk('Run differential symptom check')}
            className="p-4 bg-white border border-slate-200 rounded-xl hover:border-blue-500 text-left transition flex items-center gap-3 shadow-xs hover:shadow-sm"
          >
            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-lg flex-shrink-0">
              <i className="fa-solid fa-comment-medical" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">Fast AI Doctor</p>
              <p className="text-[11px] text-slate-500">Voice &amp; auto-detection triage</p>
            </div>
          </button>

          <button type="button"
            onClick={onOpenEncounter}
            className="p-4 bg-white border border-slate-200 rounded-xl hover:border-teal-500 text-left transition flex items-center gap-3 shadow-xs hover:shadow-sm"
          >
            <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center font-bold text-lg flex-shrink-0">
              <i className="fa-solid fa-notes-medical" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">SOAP Generator</p>
              <p className="text-[11px] text-slate-500">AI ICD-10 &amp; CPT coding</p>
            </div>
          </button>

          <button type="button"
            onClick={() => onNavigate('billing')}
            className="p-4 bg-white border border-slate-200 rounded-xl hover:border-emerald-500 text-left transition flex items-center gap-3 shadow-xs hover:shadow-sm"
          >
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-lg flex-shrink-0">
              <i className="fa-solid fa-calculator" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">Cost Estimator</p>
              <p className="text-[11px] text-slate-500">Copay &amp; Deductible tool</p>
            </div>
          </button>

          <button type="button"
            onClick={onJoinTelehealth}
            className="p-4 bg-white border border-slate-200 rounded-xl hover:border-rose-500 text-left transition flex items-center gap-3 shadow-xs hover:shadow-sm"
          >
            <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center font-bold text-lg flex-shrink-0">
              <i className="fa-solid fa-video" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900">Virtual Clinic</p>
              <p className="text-[11px] text-slate-500">Connect with Dr. Sarah Chen</p>
            </div>
          </button>
        </div>
      </section>
    </div>
  );
}
