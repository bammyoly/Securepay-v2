import React, { useState, useEffect, useRef } from "react";
import { ethers } from "ethers";
import { api } from "../utils/api";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

// ---------------------------------------------------------------------------
// Particle canvas background
// ---------------------------------------------------------------------------
const ParticleField = () => {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let raf;
    const resize = () => { canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight; };
    resize();
    window.addEventListener("resize", resize);
    const particles = Array.from({ length: 55 }, () => ({
      x: Math.random() * canvas.width, y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3,
      r: Math.random() * 1.5 + 0.3, alpha: Math.random() * 0.35 + 0.08,
    }));
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = canvas.width;  if (p.x > canvas.width)  p.x = 0;
        if (p.y < 0) p.y = canvas.height; if (p.y > canvas.height) p.y = 0;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(99,102,241,${p.alpha})`; ctx.fill();
      });
      for (let i = 0; i < particles.length; i++)
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x, dy = particles[i].y - particles[j].y;
          const d  = Math.sqrt(dx * dx + dy * dy);
          if (d < 100) { ctx.beginPath(); ctx.moveTo(particles[i].x, particles[i].y); ctx.lineTo(particles[j].x, particles[j].y); ctx.strokeStyle = `rgba(99,102,241,${0.07 * (1 - d / 100)})`; ctx.lineWidth = 0.5; ctx.stroke(); }
        }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);
  return <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none"/>;
};

// ---------------------------------------------------------------------------
// Step indicator
// ---------------------------------------------------------------------------
const Steps = ({ current, labels }) => (
  <div className="flex items-center justify-center gap-1.5 mb-8">
    {labels.map((label, i) => {
      const done   = i < current;
      const active = i === current;
      return (
        <React.Fragment key={i}>
          <div className="flex flex-col items-center gap-1">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black border-2 transition-all duration-500 ${
              done   ? "bg-indigo-500 border-indigo-500 text-white" :
              active ? "bg-transparent border-indigo-400 text-indigo-400 shadow-[0_0_12px_rgba(99,102,241,0.4)]" :
                       "bg-transparent border-slate-700 text-slate-600"
            }`}>
              {done ? <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"/></svg> : i + 1}
            </div>
            <span className={`text-[9px] font-black uppercase tracking-widest whitespace-nowrap transition-colors ${active ? "text-indigo-400" : done ? "text-slate-500" : "text-slate-700"}`}>
              {label}
            </span>
          </div>
          {i < labels.length - 1 && <div className={`w-8 h-px mb-4 transition-all duration-500 ${done ? "bg-indigo-500" : "bg-slate-800"}`}/>}
        </React.Fragment>
      );
    })}
  </div>
);

// ---------------------------------------------------------------------------
// Reusable field
// ---------------------------------------------------------------------------
const Field = ({ label, children, hint }) => (
  <div>
    <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">{label}</label>
    {children}
    {hint && <p className="text-[10px] text-slate-600 mt-1">{hint}</p>}
  </div>
);

const Input = ({ ...props }) => (
  <input {...props}
    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white
      placeholder:text-slate-600 outline-none focus:border-indigo-500 transition-colors"/>
);

// ---------------------------------------------------------------------------
// STEP 0 — Connect wallet
// ---------------------------------------------------------------------------
const StepConnect = ({ onConnected, loading, error }) => (
  <div className="flex flex-col items-center text-center">
    <div className="relative mb-8">
      <div className="w-20 h-20 rounded-3xl bg-indigo-600/10 border border-indigo-500/20
        flex items-center justify-center shadow-[0_0_40px_rgba(99,102,241,0.15)]">
        <svg className="w-9 h-9 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
        </svg>
      </div>
      <div className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-[#07090f] flex items-center justify-center">
        <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"/>
        </svg>
      </div>
    </div>
    <h1 className="text-2xl font-black tracking-tight text-white mb-2">Welcome to SecurePay</h1>
    <p className="text-slate-500 text-sm leading-relaxed max-w-xs mb-8">
      FHE-encrypted payroll on Arbitrum Sepolia.<br/>Connect your wallet to get started.
    </p>
    <button onClick={onConnected} disabled={loading}
      className={`group relative w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all overflow-hidden ${
        loading ? "bg-slate-800 text-slate-600 cursor-wait" : "bg-indigo-600 hover:bg-indigo-500 text-white"
      }`}>
      <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent translate-x-[-200%] group-hover:translate-x-[200%] transition-transform duration-700"/>
      {loading
        ? <span className="flex items-center justify-center gap-2"><svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>Connecting…</span>
        : "Connect Wallet"}
    </button>
    {error && <p className="mt-4 text-xs text-red-400 font-bold bg-red-950/30 border border-red-900/40 rounded-xl px-4 py-2.5 w-full">{error}</p>}
    <p className="mt-5 text-[10px] text-slate-700 font-bold">MetaMask · WalletConnect · Coinbase Wallet</p>
  </div>
);

// ---------------------------------------------------------------------------
// STEP 1 — Sign to verify
// ---------------------------------------------------------------------------
const StepSign = ({ address, onSigned, loading, error }) => (
  <div className="flex flex-col items-center text-center">
    <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20
      flex items-center justify-center mb-6 shadow-[0_0_30px_rgba(245,158,11,0.1)]">
      <svg className="w-8 h-8 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"
          d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/>
      </svg>
    </div>
    <h2 className="text-xl font-black text-white mb-1">Verify Ownership</h2>
    <p className="text-slate-500 text-sm mb-6">Sign a message to prove you own this wallet. No gas required.</p>
    <div className="w-full mb-6 px-4 py-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-3">
      <div className="w-8 h-8 rounded-lg bg-indigo-950 flex items-center justify-center flex-shrink-0">
        <div className="w-3 h-3 rounded-full bg-indigo-400"/>
      </div>
      <div className="flex-1 text-left min-w-0">
        <p className="text-[10px] text-slate-600 font-black uppercase tracking-widest">Connected</p>
        <p className="text-xs font-mono text-white truncate">{address}</p>
      </div>
    </div>
    <button onClick={onSigned} disabled={loading}
      className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all ${
        loading ? "bg-slate-800 text-slate-600 cursor-wait" : "bg-amber-500 hover:bg-amber-400 text-black"
      }`}>
      {loading
        ? <span className="flex items-center justify-center gap-2"><svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>Waiting…</span>
        : "Sign Message"}
    </button>
    {error && <p className="mt-4 text-xs text-red-400 font-bold">{error}</p>}
  </div>
);

// ---------------------------------------------------------------------------
// STEP 2 — Profile (name + email)
// ---------------------------------------------------------------------------
const StepProfile = ({ address, onNext, loading, error: extErr }) => {
  const [name,  setName]  = useState("");
  const [email, setEmail] = useState("");
  const [err,   setErr]   = useState("");

  const submit = () => {
    if (!name.trim())                          { setErr("Full name is required"); return; }
    if (!email.trim() || !/\S+@\S+\.\S+/.test(email)) { setErr("Valid email required"); return; }
    setErr(""); onNext({ name: name.trim(), email: email.trim() });
  };

  return (
    <div>
      <div className="w-14 h-14 rounded-2xl bg-indigo-600/10 border border-indigo-500/20
        flex items-center justify-center mb-5 mx-auto shadow-[0_0_25px_rgba(99,102,241,0.1)]">
        <svg className="w-7 h-7 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"
            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/>
        </svg>
      </div>
      <h2 className="text-xl font-black text-white mb-1 text-center">Your Profile</h2>
      <p className="text-slate-500 text-sm mb-6 text-center">This links your identity to your wallet.</p>
      <div className="space-y-4">
        <Field label="Full Name">
          <Input value={name} onChange={e => setName(e.target.value)} placeholder="Ada Okafor" onKeyDown={e => e.key === "Enter" && submit()}/>
        </Field>
        <Field label="Email Address">
          <Input value={email} onChange={e => setEmail(e.target.value)} type="email" placeholder="ada@company.io" onKeyDown={e => e.key === "Enter" && submit()}/>
        </Field>
        <div className="px-4 py-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0"/>
          <div className="min-w-0">
            <p className="text-[9px] text-slate-600 font-black uppercase tracking-widest">Wallet linked</p>
            <p className="text-xs font-mono text-slate-400 truncate">{address?.slice(0,10)}…{address?.slice(-6)}</p>
          </div>
        </div>
      </div>
      {(err || extErr) && <p className="mt-3 text-xs text-red-400 font-bold">{err || extErr}</p>}
      <button onClick={submit} disabled={loading}
        className={`mt-6 w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all ${
          loading ? "bg-slate-800 text-slate-600 cursor-wait" : "bg-indigo-600 hover:bg-indigo-500 text-white"
        }`}>
        {loading ? "Saving…" : "Continue →"}
      </button>
    </div>
  );
};

// ---------------------------------------------------------------------------
// STEP 3 — Role selection
// ---------------------------------------------------------------------------
const StepRole = ({ onSelect, loading, error }) => {
  const [role, setRole] = useState(null);

  const roles = [
    {
      id: "employer",
      label: "Employer",
      desc: "Manage your team, run encrypted payroll, and schedule salary payments from your vault.",
      icon: <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>,
      ring: "ring-indigo-500", accent: "bg-indigo-600/10 border-indigo-500/30 text-indigo-400",
      dot: "bg-indigo-500",
    },
    {
      id: "employee",
      label: "Employee",
      desc: "View your encrypted salary, track received payments, and withdraw funds to your wallet.",
      icon: <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>,
      ring: "ring-emerald-500", accent: "bg-emerald-600/10 border-emerald-500/30 text-emerald-400",
      dot: "bg-emerald-500",
    },
  ];

  return (
    <div>
      <h2 className="text-xl font-black text-white mb-1 text-center">Your Role</h2>
      <p className="text-slate-500 text-sm mb-6 text-center">How will you use SecurePay?</p>
      <div className="space-y-3">
        {roles.map(r => (
          <button key={r.id} onClick={() => setRole(r.id)}
            className={`w-full flex items-start gap-4 p-5 rounded-2xl border-2 text-left transition-all duration-200 ${
              role === r.id
                ? `${r.accent} ring-2 ${r.ring} ring-offset-2 ring-offset-[#07090f]`
                : "bg-slate-900/60 border-slate-800 hover:border-slate-700"
            }`}>
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${
              role === r.id ? r.accent : "bg-slate-800 text-slate-500"
            }`}>
              {r.icon}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-black text-white text-sm mb-1">{r.label}</p>
              <p className="text-xs text-slate-500 leading-relaxed">{r.desc}</p>
            </div>
            <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-all ${
              role === r.id ? `border-transparent ${r.dot}` : "border-slate-600"
            }`}>
              {role === r.id && <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"/></svg>}
            </div>
          </button>
        ))}
      </div>
      {error && <p className="mt-4 text-xs text-red-400 font-bold">{error}</p>}
      <button onClick={() => role && onSelect(role)} disabled={!role || loading}
        className={`mt-6 w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all ${
          role && !loading ? "bg-indigo-600 hover:bg-indigo-500 text-white" : "bg-slate-800 text-slate-600 cursor-not-allowed"
        }`}>
        {loading
          ? <span className="flex items-center justify-center gap-2"><svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>Setting up…</span>
          : "Continue →"}
      </button>
    </div>
  );
};

// ---------------------------------------------------------------------------
// STEP 4 — Company setup (employer only)
// ---------------------------------------------------------------------------
const INDUSTRIES = [
  "Technology", "Finance & Banking", "Healthcare", "Education",
  "Retail & E-commerce", "Manufacturing", "Media & Entertainment",
  "Consulting", "Non-profit", "Other",
];

const COMPANY_SIZES = [
  { value: "1-10",    label: "1–10",    sub: "Startup / Solo" },
  { value: "11-50",   label: "11–50",   sub: "Small team" },
  { value: "51-200",  label: "51–200",  sub: "Growing company" },
  { value: "201+",    label: "201+",    sub: "Enterprise" },
];

const StepCompany = ({ name, onNext, loading, error: extErr }) => {
  const [company, setCompany] = useState("");
  const [industry, setIndustry] = useState("");
  const [size, setSize]       = useState("");
  const [err, setErr]         = useState("");

  const submit = () => {
    if (!company.trim()) { setErr("Company name is required"); return; }
    if (!industry)       { setErr("Select your industry"); return; }
    if (!size)           { setErr("Select company size"); return; }
    setErr(""); onNext({ company_name: company.trim(), industry, company_size: size });
  };

  return (
    <div>
      <div className="w-14 h-14 rounded-2xl bg-violet-600/10 border border-violet-500/20
        flex items-center justify-center mb-5 mx-auto shadow-[0_0_25px_rgba(139,92,246,0.1)]">
        <svg className="w-7 h-7 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5"
            d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/>
        </svg>
      </div>
      <h2 className="text-xl font-black text-white mb-1 text-center">Your Company</h2>
      <p className="text-slate-500 text-sm mb-6 text-center">Tell us about the organisation you're running payroll for.</p>

      <div className="space-y-4">
        <Field label="Company Name">
          <Input value={company} onChange={e => setCompany(e.target.value)}
            placeholder={`${name}'s Company`} onKeyDown={e => e.key === "Enter" && submit()}/>
        </Field>

        <Field label="Industry">
          <select value={industry} onChange={e => setIndustry(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-indigo-500 transition-colors">
            <option value="">Select industry…</option>
            {INDUSTRIES.map(i => <option key={i} value={i}>{i}</option>)}
          </select>
        </Field>

        <Field label="Company Size">
          <div className="grid grid-cols-4 gap-2">
            {COMPANY_SIZES.map(s => (
              <button key={s.value} onClick={() => setSize(s.value)} type="button"
                className={`flex flex-col items-center py-3 px-2 rounded-xl border-2 text-center transition-all ${
                  size === s.value
                    ? "bg-indigo-600/10 border-indigo-500/40 text-indigo-300"
                    : "bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-600"
                }`}>
                <span className="text-sm font-black">{s.label}</span>
                <span className="text-[9px] text-slate-500 mt-0.5 leading-tight">{s.sub}</span>
              </button>
            ))}
          </div>
        </Field>
      </div>

      {(err || extErr) && <p className="mt-3 text-xs text-red-400 font-bold">{err || extErr}</p>}
      <button onClick={submit} disabled={loading}
        className={`mt-6 w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all ${
          loading ? "bg-slate-800 text-slate-600 cursor-wait" : "bg-indigo-600 hover:bg-indigo-500 text-white"
        }`}>
        {loading
          ? <span className="flex items-center justify-center gap-2"><svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>Creating account…</span>
          : "Complete Setup →"}
      </button>
    </div>
  );
};

// ---------------------------------------------------------------------------
// STEP DONE — animated success
// ---------------------------------------------------------------------------
const StepDone = ({ user, onEnter }) => {
  useEffect(() => { const t = setTimeout(onEnter, 2200); return () => clearTimeout(t); }, [onEnter]);
  const isEmployer = user?.role === "employer";
  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative mb-8">
        <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
          <circle cx="48" cy="48" r="40" fill="none" stroke="#1e1b4b" strokeWidth="4"/>
          <circle cx="48" cy="48" r="40" fill="none" stroke="#6366f1" strokeWidth="4"
            strokeDasharray="251" strokeDashoffset="0" strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 1.5s ease" }}/>
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg ${
            isEmployer ? "bg-indigo-600 shadow-indigo-600/40" : "bg-emerald-600 shadow-emerald-600/40"
          }`}>
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7"/>
            </svg>
          </div>
        </div>
      </div>
      <h2 className="text-2xl font-black text-white mb-2">Welcome, {user?.name?.split(" ")[0]}!</h2>
      <p className="text-slate-500 text-sm mb-3">Your account is ready.</p>
      <div className={`flex items-center gap-2 px-4 py-2 rounded-xl border mb-6 ${
        isEmployer
          ? "bg-indigo-950/50 border-indigo-900/40 text-indigo-400"
          : "bg-emerald-950/50 border-emerald-900/40 text-emerald-400"
      }`}>
        <div className={`w-2 h-2 rounded-full ${isEmployer ? "bg-indigo-400" : "bg-emerald-400"}`}/>
        <span className="text-xs font-black uppercase tracking-widest">
          {isEmployer ? "Employer" : "Employee"}
        </span>
        {isEmployer && user?.company_name && (
          <span className="text-xs text-slate-400">· {user.company_name}</span>
        )}
      </div>
      <p className="text-xs text-slate-600 animate-pulse">Redirecting to dashboard…</p>
    </div>
  );
};

// ---------------------------------------------------------------------------
// JWT helper
// ---------------------------------------------------------------------------
const JWT_SECRET_CLIENT = null; // tokens verified server-side only
function buildMessage(nonce) {
  return `Welcome to ConfidentialPayroll\n\nSign this message to verify your wallet.\n\nNonce: ${nonce}\nThis request does not trigger a blockchain transaction.`;
}

// ---------------------------------------------------------------------------
// Main LoginFlow
// ---------------------------------------------------------------------------
const LoginFlow = ({ onAuthenticated }) => {
  // Steps: 0=connect 1=sign 2=profile 3=role 4=company(employer only) 5=done
  const [step,      setStep]      = useState(0);
  const [address,   setAddress]   = useState(null);
  const [nonce,     setNonce]     = useState(null);
  const [signature, setSignature] = useState(null);
  const [profile,   setProfile]   = useState(null);  // { name, email }
  const [role,      setRole]      = useState(null);
  const [user,      setUser]      = useState(null);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState("");

  const clearErr = () => setError("");

  // Step labels vary by role (company step only for employers)
  const isNewEmployer = role === "employer";
  const stepLabels = isNewEmployer
    ? ["Verify", "Profile", "Role", "Company"]
    : ["Verify", "Profile", "Role"];

  // Existing user — only steps 0+1 needed
  const [existingUser, setExistingUser] = useState(null);

  // ------------------------------------------------------------------
  // Step 0: Connect wallet
  // ------------------------------------------------------------------
  const handleConnect = async () => {
    clearErr(); setLoading(true);
    try {
      if (!window.ethereum) throw new Error("MetaMask not found. Please install it.");
      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send("eth_requestAccounts", []);
      const signer = await provider.getSigner();
      const addr   = await signer.getAddress();
      setAddress(addr);
      const n = crypto.randomUUID();
      setNonce(n);
      // Check if user already exists
      const res = await api.auth.check(addr);
      if (res.exists) setExistingUser(res.user);
      setStep(1);
    } catch (err) { setError(err.message || "Connection failed"); }
    finally { setLoading(false); }
  };

  // ------------------------------------------------------------------
  // Step 1: Sign
  // ------------------------------------------------------------------
  const handleSign = async () => {
    clearErr(); setLoading(true);
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer   = await provider.getSigner();
      const message  = buildMessage(nonce);
      const sig      = await signer.signMessage(message);
      setSignature(sig);

      if (existingUser) {
        // Existing user — log in directly
        const result = await api.auth.login({ address, signature: sig, message });
        persist(result);
        setUser(result.user);
        setStep(5); // jump to done
      } else {
        setStep(2); // new user → profile
      }
    } catch (err) {
      if (err.code === 4001) setError("Signature rejected. Please sign to continue.");
      else setError(err.message || "Signing failed");
    } finally { setLoading(false); }
  };

  // ------------------------------------------------------------------
  // Step 2: Profile
  // ------------------------------------------------------------------
  const handleProfile = (profileData) => {
    setProfile(profileData);
    setStep(3);
  };

  // ------------------------------------------------------------------
  // Step 3: Role → if employee register now, if employer go to step 4
  // ------------------------------------------------------------------
  const handleRole = async (selectedRole) => {
    setRole(selectedRole);
    clearErr();
    if (selectedRole === "employee") {
      // Register employee immediately
      setLoading(true);
      try {
        const message = buildMessage(nonce);
        const result  = await api.auth.register({
          address, signature, nonce,
          name:  profile.name,
          email: profile.email,
          role:  "employee",
        });
        persist(result);
        setUser(result.user);
        setStep(5);
      } catch (err) { setError(err.message); }
      finally { setLoading(false); }
    } else {
      setStep(4); // employer → company step
    }
  };

  // ------------------------------------------------------------------
  // Step 4: Company (employer only)
  // ------------------------------------------------------------------
  const handleCompany = async (companyData) => {
    clearErr(); setLoading(true);
    try {
      const result = await api.auth.register({
        address, signature, nonce,
        name:         profile.name,
        email:        profile.email,
        role:         "employer",
        company_name: companyData.company_name,
        industry:     companyData.industry,
        company_size: companyData.company_size,
      });
      persist({ ...result, user: { ...result.user, company_name: companyData.company_name } });
      setUser({ ...result.user, company_name: companyData.company_name });
      setStep(5);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  // ------------------------------------------------------------------
  // Persist session to localStorage
  // ------------------------------------------------------------------
  const persist = (result) => {
    localStorage.setItem("cp_token",   result.token);
    localStorage.setItem("cp_address", address);
    localStorage.setItem("cp_user",    JSON.stringify(result.user));
  };

  // ------------------------------------------------------------------
  // Done → enter dashboard
  // ------------------------------------------------------------------
  const handleEnter = () => {
    window.dispatchEvent(new Event("cp:auth"));
    onAuthenticated?.(user);
  };

  // Current step index for the indicator (steps 1-4 map to indicator 0-3)
  const indicatorStep = Math.max(0, step - 1);

  return (
    <>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Syne:wght@700;800;900&display=swap');`}</style>

      <div className="min-h-screen bg-[#07090f] flex items-center justify-center p-4 relative overflow-hidden">
        <ParticleField/>
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-600/4 rounded-full blur-3xl pointer-events-none"/>
        <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-violet-600/4 rounded-full blur-3xl pointer-events-none"/>
        <div className="absolute inset-0 pointer-events-none"
          style={{ backgroundImage: "linear-gradient(rgba(99,102,241,0.025) 1px,transparent 1px),linear-gradient(90deg,rgba(99,102,241,0.025) 1px,transparent 1px)", backgroundSize: "40px 40px" }}/>

        <div className="relative w-full max-w-md z-10">
          <div className="bg-[#0b0f1a]/90 backdrop-blur-xl border border-slate-800/80 rounded-3xl p-8 shadow-2xl"
            style={{ boxShadow: "0 0 0 1px rgba(99,102,241,0.04), 0 25px 50px rgba(0,0,0,0.6)" }}>

            {/* Brand bar */}
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-indigo-600 flex items-center justify-center">
                  <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5"
                      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
                  </svg>
                </div>
                <span className="text-xs font-black text-slate-400 uppercase tracking-widest">SecurePay</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-950/50 border border-emerald-900/40">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"/>
                <span className="text-[9px] font-black text-emerald-400 uppercase tracking-widest">Arbitrum Sepolia</span>
              </div>
            </div>

            {/* Step indicator (hidden on step 0 and 5) */}
            {step > 0 && step < 5 && !existingUser && (
              <Steps current={indicatorStep} labels={stepLabels}/>
            )}
            {step > 0 && step < 5 && existingUser && (
              <div className="flex items-center justify-center mb-6">
                <div className="px-4 py-2 rounded-xl bg-indigo-950/50 border border-indigo-900/40">
                  <p className="text-xs font-black text-indigo-300">Welcome back, {existingUser.name?.split(" ")[0]}</p>
                </div>
              </div>
            )}

            {/* Step content */}
            <div>
              {step === 0 && <StepConnect  onConnected={handleConnect}         loading={loading} error={error}/>}
              {step === 1 && <StepSign     address={address} onSigned={handleSign} loading={loading} error={error}/>}
              {step === 2 && <StepProfile  address={address} onNext={handleProfile} loading={loading} error={error}/>}
              {step === 3 && <StepRole     onSelect={handleRole}               loading={loading} error={error}/>}
              {step === 4 && <StepCompany  name={profile?.name} onNext={handleCompany} loading={loading} error={error}/>}
              {step === 5 && <StepDone     user={user ?? existingUser}         onEnter={handleEnter}/>}
            </div>
          </div>
          <p className="text-center text-[10px] text-slate-700 font-bold mt-4 uppercase tracking-widest">
            Powered by Fhenix FHE · Arbitrum
          </p>
        </div>
      </div>
    </>
  );
};

export default LoginFlow;