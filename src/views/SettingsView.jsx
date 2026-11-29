import React, { useState } from 'react';

export default function SettingsView({
  patient,
  onUpdatePatient,
  onResetCache,
  onShowToast,
}) {
  const [name, setName] = useState(patient?.name || 'Alex Morgan');
  const [email, setEmail] = useState(patient?.email || 'alex.morgan@healthai.test');
  const [dob, setDob] = useState(patient?.dob || '1994-06-12');
  const [sex, setSex] = useState(patient?.sex || 'Female');

  const handleSave = (e) => {
    e.preventDefault();
    onUpdatePatient({ name, email, dob, sex });
    onShowToast('Patient demographics updated successfully', 'success');
  };

  return (
    <div className="page">
      <div>
        <p className="card-title">System &amp; Demo Configuration</p>
        <h1 className="page-heading">Suite Settings</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Demographics Card */}
        <div className="card">
          <h2 className="font-bold text-slate-900 mb-4">Patient Demographics</h2>
          <form onSubmit={handleSave} className="space-y-3 text-xs">
            <div>
              <label htmlFor="patient-name" className="font-bold text-slate-700 block mb-1">
                Full Legal Name
              </label>
              <input
                id="patient-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                required
              />
            </div>

            <div>
              <label htmlFor="patient-email" className="font-bold text-slate-700 block mb-1">
                Email Address
              </label>
              <input
                id="patient-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="patient-dob" className="font-bold text-slate-700 block mb-1">
                  Date of Birth
                </label>
                <input
                  id="patient-dob"
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label htmlFor="patient-sex" className="font-bold text-slate-700 block mb-1">
                  Biological Sex
                </label>
                <select
                  id="patient-sex"
                  value={sex}
                  onChange={(e) => setSex(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <button type="submit" className="btn btn-primary text-xs mt-3">
              <i className="fa-solid fa-check" aria-hidden="true" />
              Save Patient Data
            </button>
          </form>
        </div>

        {/* Connected Wearables Card */}
        <div className="card flex flex-col justify-between">
          <div>
            <h2 className="font-bold text-slate-900 mb-4">Connected Telemetry &amp; Wearables</h2>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                <span className="font-bold text-slate-800 flex items-center gap-2">
                  <i className="fa-brands fa-apple text-slate-700 text-sm" />
                  Apple HealthKit
                </span>
                <span className="badge bg-emerald-50 text-emerald-700">
                  Syncing (1s ago)
                </span>
              </div>

              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                <span className="font-bold text-slate-800 flex items-center gap-2">
                  <i className="fa-solid fa-clock text-blue-600 text-sm" />
                  Garmin Connect
                </span>
                <span className="badge bg-emerald-50 text-emerald-700">
                  Active (Auto)
                </span>
              </div>

              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                <span className="font-bold text-slate-800 flex items-center gap-2">
                  <i className="fa-solid fa-ring text-purple-600 text-sm" />
                  Oura Ring Gen 3
                </span>
                <span className="badge bg-slate-200 text-slate-700">
                  Standby
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 text-xs">
            <span className="text-slate-600">Reload the sample dataset</span>
            <button
              type="button"
              onClick={onResetCache}
              className="btn btn-outline text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
            >
              Reload Demo Data
            </button>
          </div>
        </div>
      </div>

      {/* Clinical thresholds — not implemented yet */}
      <div className="card">
        <div className="flex items-center justify-between gap-3 mb-1">
          <h2 className="font-bold text-slate-900">Clinical Alert Thresholds</h2>
          <span className="badge badge-soon">Coming soon</span>
        </div>
        <p className="text-xs text-slate-500 mb-3">
          Reference ranges that trigger dashboard alerts. This configuration is not available in
          the demo yet.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs opacity-60">
          {['HRV RMSSD floor (ms)', 'SpO2 floor (%)', 'Resting HR ceiling (bpm)'].map((label) => (
            <div key={label}>
              <label className="font-bold text-slate-700 block mb-1" htmlFor={`threshold-${label}`}>
                {label}
              </label>
              <input
                id={`threshold-${label}`}
                type="number"
                disabled
                placeholder="—"
                className="w-full p-2 border border-slate-200 rounded-lg bg-slate-50"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
