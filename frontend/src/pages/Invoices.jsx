import React, { useState, useEffect, useCallback, useRef } from "react";
import { ethers } from "ethers";
import { api } from "../utils/api";
import { useChainGuard } from "../hooks/useChainGuard";
import { initializeCofhejs, encryptValue, getEncryptable, isCofheReady } from "../utils/Cofhe";
import { getWriteSigner, getReadProvider } from "../utils/providers";
import VaultData from "../contracts/Vault.json";

const ARBISCAN = "https://sepolia.arbiscan.io";

const getGasOvr = async () => {
  const provider = getReadProvider(421614);
  const feeData  = await provider.getFeeData();
  const base     = feeData.gasPrice ?? feeData.maxFeePerGas ?? 20000000n;
  return { maxFeePerGas: base * 130n / 100n, maxPriorityFeePerGas: 1500000n };
};

const fmtDate = (d) => d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
const fmtAmt  = (n) => typeof n === "number" ? `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—";

// ---------------------------------------------------------------------------
// Status badge
// ---------------------------------------------------------------------------
const STATUS = {
  pending:  { label: "Pending",  cls: "bg-amber-950/60 text-amber-400 border-amber-800/50" },
  accepted: { label: "Accepted", cls: "bg-indigo-950/60 text-indigo-400 border-indigo-800/50" },
  paid:     { label: "Paid",     cls: "bg-emerald-950/60 text-emerald-400 border-emerald-800/50" },
  rejected: { label: "Rejected", cls: "bg-red-950/60 text-red-400 border-red-800/50" },
};

const StatusBadge = ({ status }) => {
  const s = STATUS[status] ?? STATUS.pending;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border ${s.cls}`}>
      {status === "pending" && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"/>}
      {s.label}
    </span>
  );
};

// ---------------------------------------------------------------------------
// Rejection reasons dropdown
// ---------------------------------------------------------------------------
const REJECT_REASONS = [
  "Duplicate invoice",
  "Amount is incorrect",
  "Work not completed",
  "Outside agreed scope",
  "Missing supporting details",
  "Not authorised",
  "Other",
];

// ---------------------------------------------------------------------------
// Create invoice modal
// ---------------------------------------------------------------------------
// Replace the entire CreateModal component in Invoices.jsx with this:

const CreateModal = ({ onClose, onSaved }) => {
  const [step,        setStep]        = useState(1); // 1 = select company, 2 = invoice details
  const [query,       setQuery]       = useState("");
  const [results,     setResults]     = useState([]);
  const [employer,    setEmployer]    = useState(null);
  const [searching,   setSearching]   = useState(false);
  const [title,       setTitle]       = useState("");
  const [description, setDescription] = useState("");
  const [amount,      setAmount]      = useState("");
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState("");
  const debounce      = useRef(null);

  const search = (q) => {
    setQuery(q);
    clearTimeout(debounce.current);
    if (q.length < 2) { setResults([]); return; }
    debounce.current = setTimeout(async () => {
      setSearching(true);
      try { setResults(await api.invoices.searchEmployers(q)); }
      catch {}
      finally { setSearching(false); }
    }, 350);
  };

  const selectEmployer = (e) => {
    setEmployer(e);
    setResults([]);
  };

  const handleSubmit = async () => {
    if (!title.trim())                    { setError("Title is required"); return; }
    if (!amount || parseFloat(amount) <= 0) { setError("Valid amount required"); return; }
    setError(""); setLoading(true);
    try {
      await api.invoices.create({
        to_employer_id: employer._id,
        title:          title.trim(),
        description:    description.trim(),
        amount_usd:     parseFloat(amount),
      });
      onSaved(); onClose();
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-[#0d1117] border border-slate-800 rounded-3xl shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-7 pt-6 pb-5 border-b border-slate-800">
          <div>
            <h2 className="text-base font-black text-white">
              {step === 1 ? "Select Company" : "Invoice Details"}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Step {step} of 2 · {step === 1 ? "Search for the employer to bill" : `Billing ${employer?.company_name}`}
            </p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-all">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>

        {/* Step indicator */}
        <div className="flex px-7 pt-4 gap-2">
          {[1, 2].map(n => (
            <div key={n} className={`flex-1 h-1 rounded-full transition-all duration-300 ${n <= step ? "bg-indigo-500" : "bg-slate-800"}`}/>
          ))}
        </div>

        {/* ── Step 1: Company search ── */}
        {step === 1 && (
          <div className="px-7 py-6 space-y-4">
            <div className="relative">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">Search Company Name</label>
              <div className="relative">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                </svg>
                <input value={query} onChange={e => search(e.target.value)}
                  placeholder="e.g. Acme Corp, Tech Solutions…"
                  autoFocus
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-10 py-3 text-sm text-white placeholder:text-slate-600 outline-none focus:border-indigo-500 transition-colors"/>
                {searching && (
                  <svg className="absolute right-3 top-3.5 w-4 h-4 animate-spin text-slate-500" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                  </svg>
                )}
              </div>

              {/* Results dropdown */}
              {results.length > 0 && (
                <div className="mt-1 bg-slate-900 border border-slate-700 rounded-xl overflow-hidden shadow-xl">
                  {results.map(r => (
                    <button key={r._id} onClick={() => selectEmployer(r)}
                      className={`w-full flex items-center gap-3 px-4 py-3.5 hover:bg-slate-800 transition-colors text-left border-b border-slate-800/60 last:border-0 ${
                        employer?._id === r._id ? "bg-indigo-950/40" : ""
                      }`}>
                      <div className="w-9 h-9 rounded-xl bg-indigo-950 flex items-center justify-center text-indigo-300 font-black text-sm flex-shrink-0">
                        {r.company_name.charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-white truncate">{r.company_name}</p>
                        {r.industry && <p className="text-[10px] text-slate-500">{r.industry}</p>}
                      </div>
                      {employer?._id === r._id && (
                        <svg className="w-4 h-4 text-indigo-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7"/>
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {query.length >= 2 && !searching && results.length === 0 && (
                <p className="mt-2 text-xs text-slate-500 text-center py-4">No companies found for "{query}"</p>
              )}
            </div>

            {/* Selected company confirmation */}
            {employer && (
              <div className="flex items-center gap-3 px-4 py-3.5 rounded-xl bg-indigo-950/40 border border-indigo-800/40">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-black text-sm flex-shrink-0">
                  {employer.company_name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-black text-white">{employer.company_name}</p>
                  {employer.industry && <p className="text-[10px] text-indigo-400">{employer.industry}</p>}
                </div>
                <button onClick={() => { setEmployer(null); setQuery(""); }}
                  className="text-slate-500 hover:text-white transition-colors flex-shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            )}

            <div className="pt-2">
              <button onClick={() => { setError(""); setStep(2); }} disabled={!employer}
                className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all ${
                  employer ? "bg-indigo-600 hover:bg-indigo-500 text-white" : "bg-slate-800 text-slate-600 cursor-not-allowed"
                }`}>
                Continue →
              </button>
            </div>
          </div>
        )}

        {/* ── Step 2: Invoice details ── */}
        {step === 2 && (
          <>
            <div className="px-7 py-6 space-y-4 max-h-[60vh] overflow-y-auto">
              {/* Selected company chip */}
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800">
                <div className="w-6 h-6 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-black text-[10px] flex-shrink-0">
                  {employer?.company_name.charAt(0).toUpperCase()}
                </div>
                <p className="text-xs font-bold text-slate-300 flex-1 truncate">{employer?.company_name}</p>
                <button onClick={() => setStep(1)} className="text-[10px] font-black text-indigo-400 hover:text-indigo-300 transition-colors">
                  Change
                </button>
              </div>

              {/* Title */}
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">Invoice Title</label>
                <input value={title} onChange={e => setTitle(e.target.value)}
                  placeholder="e.g. Web Development — April 2026"
                  autoFocus
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none focus:border-indigo-500 transition-colors"/>
              </div>

              {/* Amount */}
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">Amount (USD)</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-sm">$</span>
                  <input value={amount} onChange={e => setAmount(e.target.value)}
                    type="number" min="0" placeholder="0.00"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-8 pr-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none focus:border-indigo-500 transition-colors"/>
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                  Description <span className="text-slate-700 normal-case font-normal">(optional)</span>
                </label>
                <textarea value={description} onChange={e => setDescription(e.target.value)} rows={3}
                  placeholder="Describe the work completed or services rendered…"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none focus:border-indigo-500 transition-colors resize-none"/>
              </div>

              {error && <p className="text-xs text-red-400 font-bold">{error}</p>}
            </div>

            <div className="px-7 pb-6 pt-4 border-t border-slate-800 flex gap-3">
              <button onClick={() => { setError(""); setStep(1); }}
                className="px-5 py-4 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-black text-sm transition-all">
                ← Back
              </button>
              <button onClick={handleSubmit} disabled={loading}
                className={`flex-1 py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all ${
                  loading ? "bg-slate-800 text-slate-600 cursor-wait" : "bg-indigo-600 hover:bg-indigo-500 text-white"
                }`}>
                {loading
                  ? <span className="flex items-center justify-center gap-2"><svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>Submitting…</span>
                  : "Submit Invoice"}
              </button>
            </div>
          </>
        )}

      </div>
    </div>
  );
};

const ReceiptModal = ({ invoice, txHash, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
    <div className="w-full max-w-sm bg-[#0d1117] border border-slate-800 rounded-3xl shadow-2xl overflow-hidden">
      <div className="px-7 pt-8 pb-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-emerald-950/60 border border-emerald-800/40 flex items-center justify-center mx-auto mb-5">
          <svg className="w-7 h-7 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7"/>
          </svg>
        </div>
        <p className="text-lg font-black text-white mb-1">Payment Receipt</p>
        <p className="text-xs text-slate-500 mb-6">Invoice paid successfully</p>

        <div className="text-left space-y-3 mb-6">
          {[
            ["Invoice",   invoice.title],
            ["From",      invoice.from_name],
            ["Amount",    fmtAmt(invoice.amount_usd)],
            ["Date",      fmtDate(new Date())],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between py-2 border-b border-slate-800/60 last:border-0">
              <span className="text-xs text-slate-500 font-bold">{k}</span>
              <span className="text-sm font-black text-white">{v}</span>
            </div>
          ))}
          {txHash && (
            <div className="flex items-center justify-between py-2">
              <span className="text-xs text-slate-500 font-bold">Tx Hash</span>
              <a href={`${ARBISCAN}/tx/${txHash}`} target="_blank" rel="noreferrer"
                className="text-xs text-indigo-400 hover:text-indigo-300 font-mono transition-colors">
                {txHash.slice(0, 8)}…{txHash.slice(-6)}
              </a>
            </div>
          )}
        </div>

        <button onClick={onClose}
          className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-black text-sm transition-all">
          Close
        </button>
      </div>
    </div>
  </div>
);

// ---------------------------------------------------------------------------
// Reject modal
// ---------------------------------------------------------------------------
const RejectModal = ({ invoice, onClose, onRejected }) => {
  const [reason,  setReason]  = useState("");
  const [custom,  setCustom]  = useState("");
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState("");

  const handleReject = async () => {
    const finalReason = reason === "Other" ? custom.trim() : reason;
    if (!finalReason) { setError("Please select or enter a reason"); return; }
    setLoading(true);
    try {
      await api.invoices.reject(invoice._id, finalReason);
      onRejected(); onClose();
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm bg-[#0d1117] border border-slate-800 rounded-3xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-7 pt-6 pb-5 border-b border-slate-800">
          <div>
            <h2 className="text-base font-black text-white">Reject Invoice</h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[200px]">{invoice.title}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-all">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
        <div className="px-7 py-5 space-y-3">
          <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">Reason for rejection</label>
          {REJECT_REASONS.map(r => (
            <button key={r} onClick={() => setReason(r)}
              className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-bold transition-all ${
                reason === r
                  ? "bg-red-950/40 border-red-800/50 text-red-400"
                  : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-white"
              }`}>
              {r}
            </button>
          ))}
          {reason === "Other" && (
            <textarea value={custom} onChange={e => setCustom(e.target.value)} rows={2}
              placeholder="Describe the reason…"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none focus:border-red-500 transition-colors resize-none mt-2"/>
          )}
          {error && <p className="text-xs text-red-400 font-bold">{error}</p>}
        </div>
        <div className="px-7 pb-6 pt-2 border-t border-slate-800">
          <button onClick={handleReject} disabled={loading || !reason}
            className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all ${
              !reason || loading ? "bg-slate-800 text-slate-600 cursor-not-allowed" : "bg-red-600 hover:bg-red-500 text-white"
            }`}>
            {loading ? "Rejecting…" : "Confirm Rejection"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Invoice card — used in both Sent and Received tabs
// ---------------------------------------------------------------------------
const InvoiceCard = ({ invoice, isEmployer, onAccept, onReject, onPay, payingId }) => {
  const [expanded,  setExpanded]  = useState(false);
  const [dismissed, setDismissed] = useState(false); // pay later hides the CTA
  const isPending  = invoice.status === "pending";
  const isAccepted = invoice.status === "accepted";
  const isPaying   = payingId === invoice._id;

  return (
    <div className={`bg-[#0d1117] border rounded-2xl overflow-hidden transition-all ${
      isPending && isEmployer ? "border-amber-800/30" : "border-slate-800"
    }`}>
      {/* Main row */}
      <button onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center gap-4 px-6 py-5 text-left hover:bg-slate-800/20 transition-colors">
        {/* Icon */}
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
          invoice.status === "paid"     ? "bg-emerald-950/60" :
          invoice.status === "rejected" ? "bg-red-950/60"     :
          invoice.status === "accepted" ? "bg-indigo-950/60"  : "bg-amber-950/60"
        }`}>
          <svg className={`w-5 h-5 ${
            invoice.status === "paid"     ? "text-emerald-400" :
            invoice.status === "rejected" ? "text-red-400"     :
            invoice.status === "accepted" ? "text-indigo-400"  : "text-amber-400"
          }`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8"
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
          </svg>
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-black text-white truncate">{invoice.title}</p>
          <p className="text-[10px] text-slate-500 mt-0.5">
            {isEmployer ? `From: ${invoice.from_name}` : `To: ${invoice.to_company_name}`}
            {" · "}{fmtDate(invoice.created_at)}
          </p>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          <div className="text-right">
            <p className="text-sm font-black text-white tabular-nums">{fmtAmt(invoice.amount_usd)}</p>
          </div>
          <StatusBadge status={invoice.status}/>
          <svg className={`w-4 h-4 text-slate-600 transition-transform ${expanded ? "rotate-180" : ""}`}
            fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"/>
          </svg>
        </div>
      </button>

      {/* Expanded detail */}
      {expanded && (
        <div className="px-6 pb-5 border-t border-slate-800/60 pt-4 space-y-4">
          {invoice.description && (
            <div className="px-4 py-3 rounded-xl bg-slate-900/60 border border-slate-800">
              <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-1">Description</p>
              <p className="text-sm text-slate-300 leading-relaxed">{invoice.description}</p>
            </div>
          )}

          {/* Rejection reason */}
          {invoice.status === "rejected" && invoice.rejection_reason && (
            <div className="px-4 py-3 rounded-xl bg-red-950/20 border border-red-800/30">
              <p className="text-[10px] text-red-400 font-black uppercase tracking-widest mb-1">Rejection Reason</p>
              <p className="text-sm text-red-300">{invoice.rejection_reason}</p>
            </div>
          )}

          {/* Payment tx */}
          {invoice.status === "paid" && invoice.tx_hash && (
            <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-950/20 border border-emerald-800/30">
              <svg className="w-4 h-4 text-emerald-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"/>
              </svg>
              <p className="text-xs text-emerald-400 font-bold">Paid {fmtDate(invoice.paid_at)}</p>
              <a href={`${ARBISCAN}/tx/${invoice.tx_hash}`} target="_blank" rel="noreferrer"
                className="ml-auto text-xs text-indigo-400 hover:text-indigo-300 font-mono transition-colors">
                {invoice.tx_hash.slice(0, 8)}…{invoice.tx_hash.slice(-6)} ↗
              </a>
            </div>
          )}

          {/* Employer actions */}
          {isEmployer && isPending && (
            <div className="flex items-center gap-2 pt-1">
              <button onClick={() => onAccept(invoice)}
                className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black uppercase tracking-widest transition-all">
                Accept
              </button>
              <button onClick={() => onReject(invoice)}
                className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-red-950/50 text-slate-400 hover:text-red-400 text-xs font-black uppercase tracking-widest transition-all border border-slate-700 hover:border-red-800/50">
                Reject
              </button>
            </div>
          )}

          {isEmployer && isAccepted && !dismissed && (
            <div className="space-y-2 pt-1">
              {/* Accepted banner */}
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-950/40 border border-indigo-800/30">
                <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse flex-shrink-0"/>
                <p className="text-xs text-indigo-300 font-bold flex-1">Invoice accepted — ready for payment</p>
                <span className="text-[10px] text-indigo-400/60 font-black uppercase tracking-widest">
                  {fmtAmt(invoice.amount_usd)}
                </span>
              </div>
              {/* Action row */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onPay(invoice)}
                  disabled={isPaying}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                    isPaying
                      ? "bg-emerald-900/50 border border-emerald-800/40 text-emerald-400/50 cursor-not-allowed"
                      : "bg-emerald-600 hover:bg-emerald-500 text-white"
                  }`}>
                  {isPaying ? (
                    <>
                      <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                      </svg>
                      Processing…
                    </>
                  ) : (
                    <>
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
                      </svg>
                      Pay Now from Vault
                    </>
                  )}
                </button>
                <button
                  onClick={() => setDismissed(true)}
                  disabled={isPaying}
                  className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs font-black uppercase tracking-widest transition-all border border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed">
                  Pay Later
                </button>
              </div>
            </div>
          )}

          {/* Dismissed — show a quiet reminder */}
          {isEmployer && isAccepted && dismissed && (
            <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900/60 border border-slate-800">
              <p className="text-xs text-slate-500 font-bold">Payment deferred</p>
              <button onClick={() => setDismissed(false)}
                className="text-[10px] font-black text-indigo-400 hover:text-indigo-300 transition-colors uppercase tracking-widest">
                Pay Now
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Main Invoices page
// ---------------------------------------------------------------------------
const Invoices = () => {
  const [tab,         setTab]         = useState("sent");
  const [sent,        setSent]        = useState([]);
  const [received,    setReceived]    = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [showCreate,  setShowCreate]  = useState(false);
  const [rejectInv,   setRejectInv]   = useState(null);
  const [receipt,     setReceipt]     = useState(null); // { invoice, txHash }
  const [payingId,    setPayingId]    = useState(null);
  const [payError,    setPayError]    = useState("");

  const { onArb } = useChainGuard();

  const cpUser     = (() => { try { return JSON.parse(localStorage.getItem("cp_user") || "null"); } catch { return null; } })();
  const isEmployer = cpUser?.role === "employer";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, r] = await Promise.all([
        api.invoices.sent(),
        isEmployer ? api.invoices.received() : Promise.resolve([]),
      ]);
      setSent(s);
      setReceived(r);
    } catch (err) { console.error("[invoices]", err); }
    finally { setLoading(false); }
  }, [isEmployer]);

  useEffect(() => { load(); }, [load]);

  // Default tab: employers start on received, employees on sent
  useEffect(() => { setTab(isEmployer ? "received" : "sent"); }, [isEmployer]);

  // Accept invoice (status → accepted, no payment yet)
  const handleAccept = async (invoice) => {
    try {
      await api.invoices.accept(invoice._id);
      load();
    } catch (err) { alert(err.message); }
  };

  // Pay invoice — withdraw from vault to employee wallet
  const handlePay = async (invoice) => {
    if (!onArb) { alert("Switch to Arbitrum Sepolia first"); return; }
    setPayingId(invoice._id);
    setPayError("");
    try {
      const signer     = await getWriteSigner();
      const vaultWrite = new ethers.Contract(VaultData.address, VaultData.abi, signer);
      const parsed     = ethers.parseUnits(invoice.amount_usd.toString(), 6);

      // FHE-encrypt the amount
      if (!isCofheReady()) await initializeCofhejs();
      const Encryptable = getEncryptable();
      const encAmt      = await encryptValue(Encryptable.uint64(BigInt(Math.round(invoice.amount_usd * 1_000_000))));

      const gas = await vaultWrite.withdraw.estimateGas(parsed, encAmt);
      const tx  = await vaultWrite.withdraw(parsed, encAmt, {
        gasLimit: gas * 120n / 100n, ...await getGasOvr(),
      });
      await tx.wait();

      // Record payment
      await api.invoices.pay(invoice._id, tx.hash);
      setReceipt({ invoice, txHash: tx.hash });
      load();
    } catch (err) {
      console.error("[invoices/pay]", err);
      setPayError(err.reason || err.message || "Payment failed");
    } finally { setPayingId(null); }
  };

  const activeList = tab === "sent" ? sent : received;
  const pendingCount = received.filter(i => i.status === "pending").length;

  return (
    <div className="min-h-screen bg-[#07090f] text-white">
      {showCreate  && <CreateModal onClose={() => setShowCreate(false)} onSaved={load}/>}
      {rejectInv   && <RejectModal invoice={rejectInv} onClose={() => setRejectInv(null)} onRejected={load}/>}
      {receipt     && <ReceiptModal invoice={receipt.invoice} txHash={receipt.txHash} onClose={() => setReceipt(null)}/>}

      <div className="max-w-4xl mx-auto px-6 pt-8 pb-16 space-y-6">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-indigo-500 mb-1">SecurePay</p>
            <h1 className="text-2xl font-black tracking-tight">Invoices</h1>
            <p className="text-slate-500 text-sm mt-1">
              {isEmployer ? "Manage incoming invoices and issue payments." : "Submit invoices and track their status."}
            </p>
          </div>
          <button onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm transition-all shadow-lg shadow-indigo-600/20 flex-shrink-0">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4"/>
            </svg>
            New Invoice
          </button>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Total Sent",     value: sent.length,                                        color: "text-white"       },
            { label: "Pending",        value: sent.filter(i => i.status === "pending").length,    color: "text-amber-400"   },
            { label: "Paid",           value: sent.filter(i => i.status === "paid").length,       color: "text-emerald-400" },
            { label: "Received",       value: received.length,                                    color: "text-indigo-400"  },
          ].map(s => (
            <div key={s.label} className="bg-[#0d1117] border border-slate-800 rounded-2xl px-5 py-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1">{s.label}</p>
              <p className={`text-2xl font-black tabular-nums ${s.color}`}>{s.value}</p>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="flex p-1.5 bg-[#0d1117] border border-slate-800 rounded-2xl">
          <button onClick={() => setTab("sent")}
            className={`flex-1 py-2.5 text-xs font-black uppercase tracking-widest rounded-xl transition-all ${
              tab === "sent" ? "bg-indigo-600 text-white" : "text-slate-500 hover:text-white"
            }`}>
            Sent
            {sent.length > 0 && <span className="ml-2 px-1.5 py-0.5 rounded-full bg-slate-700 text-slate-300 text-[9px]">{sent.length}</span>}
          </button>
          {isEmployer && (
            <button onClick={() => setTab("received")}
              className={`flex-1 py-2.5 text-xs font-black uppercase tracking-widest rounded-xl transition-all ${
                tab === "received" ? "bg-indigo-600 text-white" : "text-slate-500 hover:text-white"
              }`}>
              Received
              {pendingCount > 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded-full bg-amber-500/30 text-amber-300 text-[9px]">{pendingCount}</span>
              )}
            </button>
          )}
        </div>

        {/* Pay error */}
        {payError && (
          <div className="px-5 py-3.5 rounded-2xl bg-red-950/30 border border-red-800/40">
            <p className="text-sm text-red-400 font-bold">{payError}</p>
            <button onClick={() => setPayError("")} className="text-xs text-slate-500 hover:text-white mt-1 font-bold transition-colors">Dismiss</button>
          </div>
        )}

        {/* List */}
        {loading ? (
          <div className="space-y-3">
            {[1,2,3].map(i => (
              <div key={i} className="h-20 bg-[#0d1117] border border-slate-800 rounded-2xl animate-pulse"/>
            ))}
          </div>
        ) : activeList.length === 0 ? (
          <div className="bg-[#0d1117] border border-slate-800 rounded-3xl py-20 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-800/60 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8"
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
              </svg>
            </div>
            <p className="text-slate-500 font-bold text-sm">
              {tab === "sent" ? "No invoices sent yet" : "No invoices received yet"}
            </p>
            <p className="text-slate-600 text-xs mt-1">
              {tab === "sent" ? "Create an invoice to get paid by your employer" : "Invoices from employees will appear here"}
            </p>
            {tab === "sent" && (
              <button onClick={() => setShowCreate(true)}
                className="mt-5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-black transition-all">
                New Invoice
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {activeList.map(invoice => (
              <InvoiceCard
                key={invoice._id}
                invoice={invoice}
                isEmployer={isEmployer && tab === "received"}
                onAccept={handleAccept}
                onReject={setRejectInv}
                onPay={handlePay}
                payingId={payingId}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Invoices;