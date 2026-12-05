import React, { useEffect, useState } from 'react';
import DataState from '../components/DataState.jsx';
import { adminApi } from '../lib/adminApi.js';
import { formatDateTime } from './adminUi.jsx';

const TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'UTC',
];

const TOGGLES = [
  {
    key: 'requireMfaForAdmins',
    label: 'Require MFA for admins',
    hint: 'Prompt for a second factor on every admin sign-in.',
  },
  {
    key: 'emailAlerts',
    label: 'Email alerts',
    hint: 'Send denied-claim and failed sign-in alerts to the support address.',
  },
  {
    key: 'maintenanceMode',
    label: 'Maintenance mode',
    hint: 'Show a maintenance notice to clinical users. Admins stay signed in.',
  },
];

export default function AdminSettings({ onShowToast }) {
  const [state, setState] = useState({ loading: true, error: null });
  const [values, setValues] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ loading: true, error: null });

    adminApi
      .getSettings()
      .then((data) => {
        if (cancelled) return;
        setValues(data.values);
        setUpdatedAt(data.updatedAt);
        setState({ loading: false, error: null });
      })
      .catch((err) => {
        if (!cancelled) setState({ loading: false, error: err.message });
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const set = (key, value) => setValues((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const saved = await adminApi.updateSettings({
        clinicName: values.clinicName,
        supportEmail: values.supportEmail,
        timezone: values.timezone,
        sessionTimeoutMinutes: Number(values.sessionTimeoutMinutes),
        requireMfaForAdmins: Boolean(values.requireMfaForAdmins),
        emailAlerts: Boolean(values.emailAlerts),
        alertDigest: values.alertDigest,
        maintenanceMode: Boolean(values.maintenanceMode),
      });
      setValues(saved.values);
      setUpdatedAt(saved.updatedAt);
      onShowToast?.('Admin settings saved.', 'success');
    } catch (err) {
      onShowToast?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page !pt-0">
      <div>
        <p className="card-title">Platform configuration · sample data</p>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900">Settings</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl">
          Admin-level defaults for the trial workspace. Changes are audited.
        </p>
      </div>

      <DataState
        loading={state.loading}
        error={state.error}
        onRetry={() => setReloadKey((key) => key + 1)}
        loadingMessage="Loading settings…"
      >
        {values && (
          <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="card">
              <h3 className="font-bold text-slate-900 mb-3">Workspace</h3>
              <div className="space-y-3 text-xs">
                <div>
                  <label htmlFor="admin-clinic-name" className="font-bold text-slate-700 block mb-1">
                    Clinic name
                  </label>
                  <input
                    id="admin-clinic-name"
                    type="text"
                    value={values.clinicName}
                    onChange={(event) => set('clinicName', event.target.value)}
                    className="admin-input"
                    maxLength={120}
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="admin-support-email"
                    className="font-bold text-slate-700 block mb-1"
                  >
                    Support email
                  </label>
                  <input
                    id="admin-support-email"
                    type="email"
                    value={values.supportEmail}
                    onChange={(event) => set('supportEmail', event.target.value)}
                    className="admin-input"
                    required
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="admin-timezone"
                      className="font-bold text-slate-700 block mb-1"
                    >
                      Timezone
                    </label>
                    <select
                      id="admin-timezone"
                      value={values.timezone}
                      onChange={(event) => set('timezone', event.target.value)}
                      className="admin-input"
                    >
                      {[...new Set([values.timezone, ...TIMEZONES])].map((zone) => (
                        <option key={zone} value={zone}>
                          {zone}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="admin-session" className="font-bold text-slate-700 block mb-1">
                      Session timeout (min)
                    </label>
                    <input
                      id="admin-session"
                      type="number"
                      min={15}
                      max={1440}
                      value={values.sessionTimeoutMinutes}
                      onChange={(event) => set('sessionTimeoutMinutes', event.target.value)}
                      className="admin-input"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="card">
              <h3 className="font-bold text-slate-900 mb-3">Security &amp; notifications</h3>
              <div className="space-y-3 text-xs">
                {TOGGLES.map((toggle) => (
                  <label
                    key={toggle.key}
                    htmlFor={`admin-toggle-${toggle.key}`}
                    className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg cursor-pointer"
                  >
                    <input
                      id={`admin-toggle-${toggle.key}`}
                      type="checkbox"
                      checked={Boolean(values[toggle.key])}
                      onChange={(event) => set(toggle.key, event.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-teal-600 flex-shrink-0"
                    />
                    <span>
                      <span className="block font-bold text-slate-800">{toggle.label}</span>
                      <span className="block text-[11px] text-slate-500">{toggle.hint}</span>
                    </span>
                  </label>
                ))}

                <div>
                  <label htmlFor="admin-digest" className="font-bold text-slate-700 block mb-1">
                    Alert digest
                  </label>
                  <select
                    id="admin-digest"
                    value={values.alertDigest}
                    onChange={(event) => set('alertDigest', event.target.value)}
                    className="admin-input"
                  >
                    <option value="hourly">Hourly</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mt-4 pt-4 border-t border-slate-100">
                <span className="text-[11px] text-slate-400">
                  {updatedAt ? `Last saved ${formatDateTime(updatedAt)}` : 'Not saved yet'}
                </span>
                <button type="submit" className="btn btn-primary text-xs" disabled={saving}>
                  {saving ? (
                    <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />
                  ) : (
                    <i className="fa-solid fa-check" aria-hidden="true" />
                  )}
                  Save settings
                </button>
              </div>
            </div>
          </form>
        )}
      </DataState>
    </div>
  );
}
