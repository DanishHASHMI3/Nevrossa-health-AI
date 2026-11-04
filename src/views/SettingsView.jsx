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
    <div className="p-7 space-y-6">
      <div className="mb-4">
        <p className="card-title">System & HIPAA Configuration</p>
        <h1 className="text-2xl font-black text-slate-900">Suite Settings</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Demographics Card */}
        <div className="card">
          <h3 className="font-bold text-slate-900 mb-3">Patient Demographics</h3>
          <form onSubmit={handleSave} className="space-y-3 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Full Legal Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                required
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Biological Sex
                </label>
                <select
                  value={sex}
                  onChange={(e) => setSex(e.target.value)}
                  className="w-full p-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <button type="submit" className="btn btn-primary text-xs mt-3">
              <i className="fa-solid fa-check mr-1.5" />
              Save Patient Data
            </button>
          </form>
        </div>

        {/* Connected Wearables Card */}
        <div className="card flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-slate-900 mb-3">
              Connected Telemetry & Wearables
            </h3>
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

          <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between items-center text-xs">
            <span className="text-slate-600">Reset Local Storage Cache</span>
            <button
              onClick={onResetCache}
              className="btn btn-outline text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
            >
              Reset All Data
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
