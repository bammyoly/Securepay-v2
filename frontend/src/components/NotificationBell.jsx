import React, { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import { api } from "../utils/api";

// ---------------------------------------------------------------------------
// NotificationBell — shows unread invoices + due schedules
// Drop this anywhere in your Dashboard header row
// ---------------------------------------------------------------------------
const NotificationBell = () => {
  const [open,       setOpen]       = useState(false);
  const [invoices,   setInvoices]   = useState([]);
  const [schedules,  setSchedules]  = useState([]);
  const [loading,    setLoading]    = useState(false);
  const ref = useRef(null);

  const cpUser     = (() => { try { return JSON.parse(localStorage.getItem("cp_user") || "null"); } catch { return null; } })();
  const isEmployer = cpUser?.role === "employer";

  const today = new Date().toISOString().split("T")[0];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [scheds, invs] = await Promise.all([
        api.schedules.list().catch(() => []),
        isEmployer ? api.invoices.received().catch(() => []) : Promise.resolve([]),
      ]);
      setSchedules(scheds.filter(s => s.status === "active" && s.next_run_date <= today));
      setInvoices(invs.filter(i => i.status === "pending"));
    } catch {}
    finally { setLoading(false); }
  }, [isEmployer, today]);

  // Load on mount and every 60s
  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const total = invoices.length + schedules.length;

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—";
  const fmtAmt  = (n) => typeof n === "number" ? `$${n.toLocaleString()}` : "";

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(o => !o)}
        className={`relative p-2.5 rounded-xl border transition-all ${
          open
            ? "bg-indigo-950/60 border-indigo-700/50 text-indigo-300"
            : "bg-[#0d1117] border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"
        }`}>
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8"
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/>
        </svg>
        {total > 0 && (
          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-black flex items-center justify-center">
            {total > 9 ? "9+" : total}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 z-50 bg-[#0d1117] border border-slate-800 rounded-2xl shadow-2xl shadow-black/60 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
            <p className="text-sm font-black text-white">Notifications</p>
            {total > 0 && (
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{total} new</span>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/50">
            {loading && (
              <div className="px-5 py-6 text-center">
                <svg className="w-5 h-5 animate-spin text-slate-600 mx-auto" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                </svg>
              </div>
            )}

            {!loading && total === 0 && (
              <div className="px-5 py-8 text-center">
                <div className="w-10 h-10 rounded-xl bg-slate-800/60 flex items-center justify-center mx-auto mb-3">
                  <svg className="w-5 h-5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M5 13l4 4L19 7"/>
                  </svg>
                </div>
                <p className="text-slate-500 text-sm font-bold">All caught up</p>
                <p className="text-slate-600 text-xs mt-0.5">No pending items</p>
              </div>
            )}

            {/* Pending invoices */}
            {invoices.map(inv => (
              <Link key={inv._id} to="/invoices" onClick={() => setOpen(false)}
                className="flex items-start gap-3 px-5 py-4 hover:bg-slate-800/40 transition-colors">
                <div className="w-8 h-8 rounded-xl bg-amber-950/60 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8"
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white truncate">{inv.title}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Invoice from <span className="text-amber-400">{inv.from_name}</span>
                    {" · "}{fmtAmt(inv.amount_usd)}
                  </p>
                  <p className="text-[10px] text-slate-600">{fmtDate(inv.created_at)}</p>
                </div>
                <span className="text-[9px] font-black px-2 py-1 rounded-lg bg-amber-950/60 text-amber-400 border border-amber-800/40 flex-shrink-0">
                  Pending
                </span>
              </Link>
            ))}

            {/* Due schedules */}
            {schedules.map(s => (
              <Link key={s._id} to="/payments" onClick={() => setOpen(false)}
                className="flex items-start gap-3 px-5 py-4 hover:bg-slate-800/40 transition-colors">
                <div className="w-8 h-8 rounded-xl bg-indigo-950/60 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <svg className="w-4 h-4 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8"
                      d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white truncate">{s.name}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Payroll due <span className="text-indigo-400">{fmtDate(s.next_run_date)}</span>
                    {" · "}{s.employees?.length ?? 0} employees
                  </p>
                </div>
                <span className="text-[9px] font-black px-2 py-1 rounded-lg bg-indigo-950/60 text-indigo-400 border border-indigo-800/40 flex-shrink-0">
                  Due
                </span>
              </Link>
            ))}
          </div>

          <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between">
            <Link to="/invoices" onClick={() => setOpen(false)}
              className="text-xs font-black text-indigo-400 hover:text-indigo-300 transition-colors">
              View all invoices →
            </Link>
            <button onClick={() => setOpen(false)}
              className="text-xs text-slate-600 hover:text-white font-bold transition-colors">
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;