import React, { useRef, useEffect, useState } from 'react';

export default function EcgMonitor({ onExportReport, onShowToast }) {
  const canvasRef = useRef(null);
  const [isRunning, setIsRunning] = useState(true);
  const [liveHR, setLiveHR] = useState(54);

  const animationIdRef = useRef(null);
  const pointsRef = useRef([]);
  const xRef = useRef(0);
  const frameCountRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const resizeCanvas = () => {
      canvas.width = canvas.parentElement.clientWidth || 800;
      canvas.height = 180;
      pointsRef.current = new Array(canvas.width).fill(canvas.height / 2);
      xRef.current = 0;
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const draw = () => {
      if (!isRunning) return;

      const width = canvas.width;
      const height = canvas.height;

      for (let step = 0; step < 2; step++) {
        frameCountRef.current++;
        const cycle = frameCountRef.current % 90;
        let y = height / 2;

        // P-Q-R-S-T wave model
        if (cycle >= 15 && cycle <= 23) {
          y -= Math.sin(((cycle - 15) / 8) * Math.PI) * 12; // P wave
        } else if (cycle === 32) {
          y += 8; // Q dip
        } else if (cycle >= 33 && cycle <= 36) {
          y -= 65; // R peak spike
        } else if (cycle === 37) {
          y += 18; // S dip
        } else if (cycle >= 46 && cycle <= 58) {
          y -= Math.sin(((cycle - 46) / 12) * Math.PI) * 18; // T wave
        }

        pointsRef.current[xRef.current] = y + (Math.random() * 2 - 1);
        xRef.current = (xRef.current + 1) % width;
      }

      // Clear with medical dark CRT green-black
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, width, height);

      // Grid
      ctx.strokeStyle = '#0f291e';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = 0; gx < width; gx += 20) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
      }
      for (let gy = 0; gy < height; gy += 20) {
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
      }
      ctx.stroke();

      // Trace line with phosphorescent green glow
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2.2;
      ctx.shadowBlur = 8;
      ctx.shadowColor = '#10B981';
      ctx.beginPath();
      for (let i = 0; i < width; i++) {
        if (i === 0) ctx.moveTo(i, pointsRef.current[i]);
        else ctx.lineTo(i, pointsRef.current[i]);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Wipe bar (lead erase cursor)
      ctx.fillStyle = '#020617';
      ctx.fillRect(xRef.current, 0, 14, height);

      animationIdRef.current = requestAnimationFrame(draw);
    };

    if (isRunning) {
      animationIdRef.current = requestAnimationFrame(draw);
    }

    // Occasional subtle heart rate jitter (53-56 bpm)
    const hrInterval = setInterval(() => {
      setLiveHR(53 + Math.floor(Math.random() * 3));
    }, 3000);

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      if (animationIdRef.current) cancelAnimationFrame(animationIdRef.current);
      clearInterval(hrInterval);
    };
  }, [isRunning]);

  const toggleStream = () => {
    setIsRunning(!isRunning);
    onShowToast(isRunning ? 'ECG stream paused' : 'ECG stream resumed', 'info');
  };

  return (
    <div className="card mb-6 !bg-slate-950 !border-slate-800 text-emerald-400 p-5 shadow-2xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-3 border-b border-slate-800 mb-3 text-xs font-mono gap-3">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5 text-emerald-400 font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
            LEAD II · SIMULATED TELEMETRY
          </span>
          <span className="text-slate-400">25 mm/s · 10 mm/mV</span>
          <span className="text-slate-400">Filter: 0.05 - 150 Hz</span>
        </div>

        <div className="flex items-center gap-5 flex-wrap">
          <span>
            QRS: <strong className="text-white">88ms</strong>
          </span>
          <span>
            QTc: <strong className="text-white">412ms</strong>
          </span>
          <span>
            PR: <strong className="text-white">152ms</strong>
          </span>
          <span className="flex items-baseline gap-1">
            Live HR:
            <strong className="text-2xl text-emerald-300 font-extrabold ml-1">
              {liveHR}
            </strong>
            <small className="text-slate-400">BPM</small>
          </span>

          <button
            type="button"
            onClick={toggleStream}
            aria-pressed={!isRunning}
            className="btn btn-secondary text-xs !bg-slate-800 !text-slate-200 hover:!bg-slate-700 !py-1 !px-2.5"
          >
            <i
              className={`fa-solid ${isRunning ? 'fa-pause' : 'fa-play'} mr-1`}
              aria-hidden="true"
            />
            {isRunning ? 'Pause' : 'Resume'}
          </button>
        </div>
      </div>

      <div className="relative w-full overflow-hidden rounded bg-black/60">
        <canvas
          ref={canvasRef}
          className="w-full h-44 block"
          role="img"
          aria-label="Simulated Lead II ECG waveform with live heart rate"
        />
      </div>
    </div>
  );
}
