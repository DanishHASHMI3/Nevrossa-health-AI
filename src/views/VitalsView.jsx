import React, { useState, useEffect, useRef } from 'react';
import { Chart, registerables } from 'chart.js';
import EcgMonitor from '../components/EcgMonitor.jsx';
import { downloadTextFile } from '../lib/download.js';
import { readChatLanguage } from '../lib/chatLanguage.js';

Chart.register(...registerables);

/** Languages the AI vitals summary can reply in (matches the server). */
const SUMMARY_LANGUAGES = ['en', 'ur', 'pa', 'de'];

/**
 * The numbers rendered on the page. The AI summary is sent exactly these values,
 * so the tile and the summary can never disagree.
 */
const LATEST_READINGS = {
  heartRate: 54,
  hrv: 48,
  spo2: 98,
  respiratoryRate: 14,
  temperature: 36.7,
};

/** Last five minutes of simulated heart rate (one point every 10 seconds). */
const HR_TREND_5_MIN = [
  52, 53, 55, 54, 53, 52, 54, 56, 55, 54, 53, 52, 51, 53, 55,
  56, 55, 54, 55, 53, 52, 54, 55, 54, 52, 51, 53, 54, 54, 53,
];

/** Threshold alerts currently shown on the page. */
const ACTIVE_ALERTS = [
  'HRV RMSSD 48 ms is below the 55-65 ms autonomic baseline (suppressed).',
];

export default function VitalsView({ onShowToast }) {
  const [dayWindow, setDayWindow] = useState(30);
  const chartRef = useRef(null);
  const chartInstanceRef = useRef(null);

  const [aiSummary, setAiSummary] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);
  const aiRequestRef = useRef(null);

  // Abort an in-flight summary when the page unmounts.
  useEffect(() => () => aiRequestRef.current?.abort(), []);

  /**
   * Language follows the chat reply-language dropdown, which is persisted by the
   * chat panel. Hindi and auto-detect are not supported by this endpoint, so they
   * fall back to English.
   */
  const summaryLanguage = () => {
    const stored = readChatLanguage();
    return SUMMARY_LANGUAGES.includes(stored) ? stored : 'en';
  };

  const handleAiSummary = async () => {
    if (aiLoading) return;

    aiRequestRef.current?.abort();
    const controller = new AbortController();
    aiRequestRef.current = controller;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30_000);

    setAiLoading(true);
    setAiError(null);

    try {
      const res = await fetch('/api/ai/vitals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          readings: LATEST_READINGS,
          heartRateTrend: HR_TREND_5_MIN,
          alerts: ACTIVE_ALERTS,
          language: summaryLanguage(),
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('Your session has expired. Sign in again to generate a summary.');
        }
        if (res.status === 403) {
          throw new Error('Your role does not have access to the AI vitals summary.');
        }
        if (res.status === 429) {
          throw new Error(
            data.error || 'You have reached the AI summary limit. Please wait a few minutes.'
          );
        }
        throw new Error(
          data.error || 'The AI vitals summary could not be generated. Please try again.'
        );
      }

      setAiSummary(data);
    } catch (err) {
      if (err.name === 'AbortError') {
        setAiError(
          timedOut
            ? 'The AI summary took too long and was stopped. Please try again.'
            : 'The AI summary request was cancelled.'
        );
      } else {
        setAiError(err.message || 'The AI vitals summary could not be generated.');
      }
    } finally {
      clearTimeout(timeoutId);
      setAiLoading(false);
    }
  };

  const fullData = [
    58, 60, 62, 59, 57, 61, 63, 60, 55, 54, 58, 60, 57, 55, 58, 59, 57, 53, 50,
    54, 58, 59, 55, 53, 56, 58, 54, 51, 48, 48,
  ];

  useEffect(() => {
    if (!chartRef.current) return;

    const slice = fullData.slice(30 - dayWindow);
    const labels = slice.map((_, idx) => `D-${dayWindow - idx}`);

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    const ctx = chartRef.current.getContext('2d');
    chartInstanceRef.current = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'HRV RMSSD (ms)',
            data: slice,
            borderColor: '#0066CC',
            backgroundColor: 'rgba(0, 102, 204, 0.08)',
            fill: true,
            tension: 0.3,
            borderWidth: 2.5,
            pointRadius: 3,
            pointBackgroundColor: '#0066CC',
          },
          {
            label: 'Autonomic Baseline (55 ms)',
            data: new Array(slice.length).fill(55),
            borderColor: '#94A3B8',
            borderDash: [5, 5],
            pointRadius: 0,
            borderWidth: 1.5,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top',
            labels: { boxWidth: 12, font: { size: 11, family: 'Inter' } },
          },
        },
        scales: {
          y: {
            min: 40,
            max: 70,
            grid: { color: '#F1F5F9' },
            ticks: { font: { size: 11, family: 'Inter' } },
          },
          x: {
            grid: { display: false },
            ticks: { font: { size: 10, family: 'Inter' } },
          },
        },
      },
    });

    return () => {
      if (chartInstanceRef.current) chartInstanceRef.current.destroy();
    };
  }, [dayWindow]);

  const handleExportTelemetry = () => {
    const slice = fullData.slice(30 - dayWindow);
    const report = {
      generatedAt: new Date().toISOString(),
      note: 'Nevrossa trial export — sample data only. Not a clinical document.',
      windowDays: dayWindow,
      metric: 'HRV RMSSD (ms)',
      baseline: 55,
      series: slice.map((value, index) => ({
        day: `D-${dayWindow - index}`,
        hrvRmssd: value,
      })),
    };

    downloadTextFile(
      `nevrossa-telemetry-${dayWindow}d.json`,
      JSON.stringify(report, null, 2),
      'application/json;charset=utf-8'
    );
    onShowToast('Telemetry exported as a JSON file (sample data).', 'success');
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="card-title">Simulated Autonomic Telemetry · Sample Data</p>
          <h1 className="page-heading">Continuous Vitals &amp; Lead II ECG</h1>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={handleExportTelemetry} className="btn btn-primary text-xs">
            <i className="fa-solid fa-download" aria-hidden="true" />
            Export Telemetry (JSON)
          </button>
        </div>
      </div>

      {/* Live Oscilloscope Monitor */}
      <EcgMonitor onShowToast={onShowToast} />

      {/* AI vitals summary — button sits beside the chart, result below it */}
      <div className="flex justify-end mb-3">
        <button
          type="button"
          onClick={handleAiSummary}
          disabled={aiLoading}
          className="btn btn-primary text-xs disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <i
            className={`fa-solid ${aiLoading ? 'fa-circle-notch fa-spin' : 'fa-wand-magic-sparkles'} mr-1`}
            aria-hidden="true"
          />
          {aiLoading ? 'Summarising vitals…' : 'AI vitals summary'}
        </button>
      </div>

      {aiError && (
        <div className="card mb-6 !border-red-200 !bg-red-50" role="alert">
          <p className="font-bold text-sm text-red-700">AI vitals summary failed</p>
          <p className="text-xs text-red-700 mt-1">{aiError}</p>
          <button
            type="button"
            onClick={handleAiSummary}
            className="btn btn-outline text-xs !py-1 !px-3 mt-3"
          >
            Try again
          </button>
        </div>
      )}

      {aiSummary && (
        <div
          className={`card mb-6 ${aiSummary.urgent ? '!border-red-300 !bg-red-50' : ''}`}
          dir={aiSummary.language === 'ur' ? 'rtl' : 'ltr'}
        >
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <div>
              <p className="card-title">
                {aiSummary.urgent ? 'Urgent reading detected' : 'AI vitals summary'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                AI summary of simulated data. Not medical advice.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAiSummary}
              disabled={aiLoading}
              className="btn btn-outline text-xs !py-1 !px-3 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <i className="fa-solid fa-rotate mr-1" aria-hidden="true" />
              {aiLoading ? 'Regenerating…' : 'Regenerate'}
            </button>
          </div>

          <p
            className={`text-sm leading-relaxed ${
              aiSummary.urgent ? 'text-red-800 font-semibold' : 'text-slate-700'
            }`}
          >
            {aiSummary.summary}
          </p>

          {Array.isArray(aiSummary.notableReadings) && aiSummary.notableReadings.length > 0 && (
            <ul className="mt-3 space-y-1 list-disc pl-5 text-xs text-slate-600">
              {aiSummary.notableReadings.map((line, index) => (
                <li key={`${index}-${line}`}>{line}</li>
              ))}
            </ul>
          )}

          <div className="mt-3 grid gap-2 sm:grid-cols-2 text-xs">
            <p>
              <span className="font-semibold text-slate-800">What to watch: </span>
              <span className="text-slate-600">{aiSummary.whatToWatch}</span>
            </p>
            <p>
              <span className="font-semibold text-slate-800">Safety note: </span>
              <span className="text-slate-600">{aiSummary.safetyNote}</span>
            </p>
          </div>
        </div>
      )}

      {/* Core Vitals Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="card">
          <p className="card-title">Resting Heart Rate</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-3xl font-black text-slate-900">
              54 <small className="text-xs font-normal text-slate-400">bpm</small>
            </span>
            <span className="badge bg-emerald-50 text-emerald-700">Optimal</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Sleep minimum: 47 bpm at 03:40 AM
          </p>
        </div>

        <div className="card">
          <p className="card-title">HRV RMSSD</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-3xl font-black text-amber-600">
              48 <small className="text-xs font-normal text-slate-400">ms</small>
            </span>
            <span className="badge bg-amber-50 text-amber-700">Suppressed</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Baseline mean: 55-65 ms
          </p>
        </div>

        <div className="card">
          <p className="card-title">Blood Pressure</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-3xl font-black text-slate-900">
              118/76 <small className="text-xs font-normal text-slate-400">mmHg</small>
            </span>
            <span className="badge bg-emerald-50 text-emerald-700">Normotensive</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            MAP: 90 mmHg (Ideal organ perfusion)
          </p>
        </div>

        <div className="card">
          <p className="card-title">Pulse Oximetry (SpO₂)</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-3xl font-black text-slate-900">
              98 <small className="text-xs font-normal text-slate-400">%</small>
            </span>
            <span className="badge bg-emerald-50 text-emerald-700">Optimal</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            No nocturnal desaturations recorded
          </p>
        </div>

        <div className="card">
          <p className="card-title">Respiratory Rate</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-3xl font-black text-slate-900">
              14 <small className="text-xs font-normal text-slate-400">breaths/min</small>
            </span>
            <span className="badge bg-emerald-50 text-emerald-700">Normal</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Steady through the current monitoring window
          </p>
        </div>

        <div className="card">
          <p className="card-title">Temperature</p>
          <div className="flex items-baseline justify-between mt-1">
            <span className="text-3xl font-black text-slate-900">
              36.7 <small className="text-xs font-normal text-slate-400">°C</small>
            </span>
            <span className="badge bg-emerald-50 text-emerald-700">Afebrile</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            No fever recorded in this session
          </p>
        </div>
      </div>

      {/* 30-Day Longitudinal Chart */}
      <div className="card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-bold text-slate-900">
              Autonomic Trend: HRV (RMSSD) vs Mean Baseline
            </h2>
            <p className="text-xs text-slate-500">
              Track longitudinal balance between sympathetic arousal and vagal reactivation.
            </p>
          </div>
          <div className="flex gap-2">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDayWindow(d)}
                className={`btn ${
                  dayWindow === d ? 'btn-primary' : 'btn-outline'
                } text-xs !py-1 !px-3`}
              >
                {d}D
              </button>
            ))}
          </div>
        </div>

        <div className="h-64 relative">
          <canvas
            ref={chartRef}
            role="img"
            aria-label={`30-day HRV trend over the last ${dayWindow} days compared with the 55 ms baseline`}
          />
        </div>
      </div>
    </div>
  );
}
