import React, { useState, useEffect, useRef } from 'react';
import { Chart, registerables } from 'chart.js';
import EcgMonitor from '../components/EcgMonitor.jsx';
import { downloadTextFile } from '../lib/download.js';

Chart.register(...registerables);

export default function VitalsView({ onShowToast }) {
  const [dayWindow, setDayWindow] = useState(30);
  const chartRef = useRef(null);
  const chartInstanceRef = useRef(null);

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
      note: 'Nevrossa demo export — sample data only. Not a clinical document.',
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

      {/* 4 Core Vitals Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
