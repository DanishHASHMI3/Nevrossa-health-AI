import React from 'react';

export default function TelehealthView({ onJoinTelehealth, onShowToast }) {
  const specialists = [
    {
      name: 'Dr. Sarah Chen, MD',
      role: 'Sports & Orthopedic Med',
      initials: 'SC',
      color: 'bg-blue-100 text-blue-700',
      avail: 'Available Tomorrow',
    },
    {
      name: 'Dr. Michael Roberts, MD',
      role: 'Cardiology & Exercise Phys',
      initials: 'MR',
      color: 'bg-teal-100 text-teal-700',
      avail: 'Available Today',
    },
    {
      name: 'Mark Thompson, DPT',
      role: 'Physical Therapy & Biomech',
      initials: 'MT',
      color: 'bg-purple-100 text-purple-700',
      avail: 'Available Thursday',
    },
    {
      name: 'Elena Woods, MS, RD',
      role: 'Sports Dietetics & Fueling',
      initials: 'EW',
      color: 'bg-orange-100 text-orange-700',
      avail: 'Available Today',
    },
  ];

  const handleBook = (name) => {
    onShowToast(`Booking request recorded for ${name} (sample data only)`, 'success');
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <p className="card-title">Virtual Examination · Sample Data Only</p>
          <h1 className="page-heading">
            Telehealth Consultations
          </h1>
        </div>
        <button
          type="button"
          onClick={() => handleBook('Dr. Sarah Chen, MD')}
          className="btn btn-primary text-xs"
        >
          <i className="fa-solid fa-calendar-plus mr-1.5" />
          Book Next Visit
        </button>
      </div>

      {/* Active Call Preview Card */}
      <div className="card p-6 bg-gradient-to-r from-blue-700 to-indigo-800 text-white rounded-2xl flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl">
        <div>
          <span className="badge bg-white/20 text-white text-[10px] uppercase font-bold tracking-wider mb-2">
            Upcoming Consultation
          </span>
          <h2 className="text-2xl font-black">Dr. Sarah Chen, MD · Sports Medicine</h2>
          <p className="text-xs text-blue-100 mt-1 max-w-xl">
            Reviewing 30-day HRV recovery, patellar stability test, and marathon taper fueling.
          </p>
          <p className="text-sm font-bold text-teal-300 mt-3 flex items-center gap-1.5">
            <i className="fa-regular fa-clock" /> Tuesday, Nov 3, 2026 at 2:30 PM EST
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
          <button
            type="button"
            onClick={onJoinTelehealth}
            className="btn !bg-white !text-blue-700 hover:!bg-blue-50 text-xs !py-3 !px-5 font-bold shadow-lg"
          >
            <i className="fa-solid fa-video mr-1.5" />
            Join Virtual Room Now
          </button>
          <button
            type="button"
            disabled
            title="Rescheduling is not available in this trial workspace"
            className="btn btn-outline !text-white !border-white/40 hover:!bg-white/10 text-xs"
          >
            Reschedule
            <span className="badge badge-soon text-[9px] ml-1">Coming soon</span>
          </button>
        </div>
      </div>

      {/* Specialists Grid */}
      <div>
        <h3 className="font-bold text-slate-900 mb-4 uppercase tracking-wider text-xs">
          Clinical Specialists on Call
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {specialists.map((s, idx) => (
            <div key={idx} className="card hover:border-blue-400 p-4 flex flex-col justify-between">
              <div>
                <div
                  className={`w-10 h-10 rounded-full ${s.color} font-bold flex items-center justify-center mb-2`}
                >
                  {s.initials}
                </div>
                <p className="font-bold text-slate-900 text-sm">{s.name}</p>
                <p className="text-xs text-slate-500">{s.role}</p>
                <span className="badge bg-emerald-50 text-emerald-700 text-[10px] mt-2">
                  {s.avail}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleBook(s.name)}
                className="btn btn-secondary w-full text-xs mt-4"
              >
                Book Visit
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
