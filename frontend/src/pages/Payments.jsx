import React, { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import { api } from "../utils/api";
import { useChainGuard } from "../hooks/useChainGuard";
import { initializeCofhejs, encryptValue, getEncryptable, isCofheReady } from "../utils/Cofhe";
import { getWriteSigner, getReadProvider } from "../utils/providers";

import ConfidentialPayrollData from "../contracts/ConfidentialPayroll.json";
import VaultData from "../contracts/Vault.json";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const ARBISCAN = "https://sepolia.arbiscan.io";

const getGasOvr = async () => {
  const provider = getReadProvider(421614);
  const feeData  = await provider.getFeeData();
  const base     = feeData.gasPrice ?? feeData.maxFeePerGas ?? 20000000n;
  return { maxFeePerGas: base * 130n / 100n, maxPriorityFeePerGas: 1500000n };
};

// Encrypt salary and register employee on-chain if not already registered
const ensureEmployeeOnChain = async (payrollContract, employee, signer) => {
  const active = await payrollContract.isActive(employee.wallet_address).catch(() => false);
  if (!active) {
    const Encryptable = getEncryptable();
    const salaryInUnits = BigInt(Math.round(employee.salary_usd * 1_000_000));
    const encSalary = await encryptValue(Encryptable.uint64(salaryInUnits));
    const gasOvr = await getGasOvr();
    const gasEst = await payrollContract.addEmployee.estimateGas(employee.wallet_address, encSalary);
    await (await payrollContract.addEmployee(employee.wallet_address, encSalary, {
      gasLimit: gasEst * 120n / 100n, ...gasOvr,
    })).wait();
  }
};

// ---------------------------------------------------------------------------
// Employee selector component
// ---------------------------------------------------------------------------
const EmployeeSelector = ({ employees, selected, onChange, multi = false }) => {
  const [search, setSearch] = useState("");

  const filtered = employees.filter(e =>
    e.active && (
      !search ||
      e.name.toLowerCase().includes(search.toLowerCase()) ||
      e.wallet_address.toLowerCase().includes(search.toLowerCase())
    )
  );

  // MongoDB uses _id not id — always resolve correctly
  const getId = (e) => String(e._id ?? e.id ?? e.wallet_address);

  const toggle = (emp) => {
    if (!multi) {
      onChange([emp]);
      return;
    }
    const empId = getId(emp);
    if (selected.some(e => getId(e) === empId)) {
      onChange(selected.filter(e => getId(e) !== empId));
    } else {
      onChange([...selected, emp]);
    }
  };

  const toggleAll = () => {
    if (selected.length === filtered.length) onChange([]);
    else onChange(filtered);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
      {/* Search */}
      <div className="px-4 py-3 border-b border-slate-800">
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
          </svg>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search employees…"
            className="w-full bg-slate-800 rounded-xl pl-9 pr-4 py-2 text-sm text-white placeholder:text-slate-600 outline-none focus:ring-1 focus:ring-indigo-500"/>
        </div>
      </div>

      {/* Select all (batch only) */}
      {multi && filtered.length > 0 && (
        <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
          <span className="text-xs text-slate-500 font-bold">
            {selected.length} of {filtered.length} selected
          </span>
          <button onClick={toggleAll} className="text-xs text-indigo-400 hover:text-indigo-300 font-black transition-colors">
            {selected.length === filtered.length ? "Deselect All" : "Select All"}
          </button>
        </div>
      )}

      {/* Employee list */}
      <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/50">
        {filtered.length === 0 ? (
          <div className="px-4 py-8 text-center text-slate-500 text-sm">
            {employees.filter(e => e.active).length === 0
              ? "No active employees — add some first"
              : "No employees match your search"}
          </div>
        ) : filtered.map(emp => {
          const isSelected = selected.some(e => getId(e) === getId(emp));
          return (
            <button key={emp.id} onClick={() => toggle(emp)}
              className={`w-full flex items-center gap-3 px-4 py-3.5 transition-all text-left ${
                isSelected ? "bg-indigo-950/40" : "hover:bg-slate-800/50"
              }`}>
              {multi && (
                <div className={`w-4 h-4 rounded flex-shrink-0 border-2 flex items-center justify-center transition-all ${
                  isSelected ? "bg-indigo-500 border-indigo-500" : "border-slate-600"
                }`}>
                  {isSelected && <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"/></svg>}
                </div>
              )}
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black flex-shrink-0 ${
                isSelected ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-400"
              }`}>
                {emp.name.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-white truncate">{emp.name}</p>
                <p className="text-[11px] text-slate-500 font-mono">{emp.wallet_address.slice(0,10)}…{emp.wallet_address.slice(-6)}</p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-sm font-black text-white">${emp.salary_usd.toLocaleString()}</p>
                <p className="text-[10px] text-slate-600">USDC</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Schedule modal
// ---------------------------------------------------------------------------
const ScheduleModal = ({ employees, onClose, onSave }) => {
  const [name,        setName]       = useState("");
  const [frequency,   setFrequency]  = useState("monthly");
  const [nextDate,    setNextDate]   = useState("");
  const [selected,    setSelected]   = useState([]);
  const [loading,     setLoading]    = useState(false);
  const [error,       setError]      = useState("");

  const handleSave = async () => {
    if (!name.trim())       { setError("Schedule name is required"); return; }
    if (!nextDate)          { setError("Next run date is required"); return; }
    if (!selected.length)   { setError("Select at least one employee"); return; }
    setLoading(true);
    setError("");
    try {
      await api.schedules.create({
        name,
        frequency,
        next_run_date: nextDate,
        employee_ids:  selected.map(e => e.id),  // schedule IDs are MongoDB ObjectIds — OK
      });
      onSave();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-[#0b0f1a] border border-slate-800 rounded-3xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-7 pt-6 pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-base font-black text-white">Schedule Payment</h2>
            <p className="text-xs text-slate-500 mt-0.5">Set up recurring payroll runs</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-all">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>

        <div className="px-7 py-5 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">Schedule Name</label>
            <input value={name} onChange={e => setName(e.target.value)}
              placeholder="e.g. Monthly Payroll"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none focus:border-indigo-500 transition-colors"/>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">Frequency</label>
              <select value={frequency} onChange={e => setFrequency(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-indigo-500 transition-colors">
                <option value="weekly">Weekly</option>
                <option value="biweekly">Bi-weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">First Run Date</label>
              <input type="date" value={nextDate} onChange={e => setNextDate(e.target.value)}
                min={new Date().toISOString().split("T")[0]}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white outline-none focus:border-indigo-500 transition-colors"/>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
              Select Employees ({selected.length} selected)
            </label>
            <EmployeeSelector employees={employees} selected={selected} onChange={setSelected} multi={true}/>
          </div>

          {error && <p className="text-red-400 text-xs font-bold">{error}</p>}
        </div>

        <div className="px-7 pb-6 pt-4 border-t border-slate-800">
          <button onClick={handleSave} disabled={loading}
            className={`w-full py-3.5 rounded-2xl font-black text-sm uppercase tracking-widest transition-all ${
              loading ? "bg-slate-800 text-slate-600 cursor-wait" : "bg-indigo-600 hover:bg-indigo-500 text-white"
            }`}>
            {loading ? "Saving…" : "Create Schedule"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Main Payments Page
// ---------------------------------------------------------------------------
const Payments = () => {
  const [tab,          setTab]          = useState("instant");     // instant | scheduled
  const [paymentType,  setPaymentType]  = useState("single");      // single | batch
  const [employees,    setEmployees]    = useState([]);
  const [schedules,    setSchedules]    = useState([]);
  const [selectedEmps, setSelectedEmps] = useState([]);
  const [loadingEmps,  setLoadingEmps]  = useState(true);
  const [txStep,       setTxStep]       = useState("idle");
  // idle | encrypting | registering | submitting | confirming | done | error
  const [txHash,       setTxHash]       = useState(null);
  const [txError,      setTxError]      = useState("");
  const [showSchedule, setShowSchedule] = useState(false);
  const [fheReady,     setFheReady]     = useState(false);

  const { onArb } = useChainGuard();

  // Init FHE
  useEffect(() => {
    if (!isCofheReady()) {
      initializeCofhejs().then(r => setFheReady(r.success));
    } else {
      setFheReady(true);
    }
  }, []);

  // Load employees + schedules
  const loadData = useCallback(async () => {
    try {
      setLoadingEmps(true);
      const [emps, scheds] = await Promise.all([
        api.employees.list(),
        api.schedules.list().catch(() => []),
      ]);
      setEmployees(emps);
      setSchedules(scheds);
    } catch (err) {
      console.error("[payments] load:", err);
    } finally {
      setLoadingEmps(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const totalAmount = selectedEmps.reduce((s, e) => s + e.salary_usd, 0);
  const canPay = selectedEmps.length > 0 && onArb && fheReady && txStep === "idle";

  // ---------------------------------------------------------------------------
  // Execute payment
  // ---------------------------------------------------------------------------
  const handlePay = async () => {
    if (!canPay) return;
    setTxError("");
    setTxHash(null);

    try {
      const signer          = await getWriteSigner();
      const payrollContract = new ethers.Contract(
        ConfidentialPayrollData.address, ConfidentialPayrollData.abi, signer
      );

      // Step 1: Encrypt & register any unregistered employees
      setTxStep("encrypting");
      for (const emp of selectedEmps) {
        setTxStep(`registering`);
        await ensureEmployeeOnChain(payrollContract, emp, signer);
      }

      // Step 2: Execute payment
      setTxStep("submitting");
      const gasOvr = await getGasOvr();
      let tx;

      if (selectedEmps.length === 1) {
        // Single payment
        const emp    = selectedEmps[0];
        const gasEst = await payrollContract.paySalary.estimateGas(emp.wallet_address);
        tx = await payrollContract.paySalary(emp.wallet_address, {
          gasLimit: gasEst * 120n / 100n, ...gasOvr,
        });
      } else {
        // Batch payment
        const addrs  = selectedEmps.map(e => e.wallet_address);
        const gasEst = await payrollContract.payBatch.estimateGas(addrs);
        tx = await payrollContract.payBatch(addrs, {
          gasLimit: gasEst * 120n / 100n, ...gasOvr,
        });
      }

      setTxStep("confirming");
      setTxHash(tx.hash);
      await tx.wait();

      // Step 3: Record in backend — use wallet_address not id (survives DB migrations)
      await api.payments.record({
        employee_wallets: selectedEmps.map(e => e.wallet_address),
        tx_hash:          tx.hash,
      });

      setTxStep("done");
    } catch (err) {
      console.error("[pay]", err);
      setTxError(err.reason || err.message || "Payment failed");
      setTxStep("error");
    }
  };

  const reset = () => {
    setTxStep("idle");
    setTxHash(null);
    setTxError("");
    setSelectedEmps([]);
  };

  // Run a scheduled payment
  const handleRunSchedule = async (schedule) => {
    try {
      const result = await api.schedules.run(schedule.id);
      // Pre-select the employees from this schedule
      setTab("instant");
      setPaymentType(result.employees.length === 1 ? "single" : "batch");
      setSelectedEmps(result.employees);
    } catch (err) {
      alert(err.message);
    }
  };

  const handlePauseSchedule = async (schedule) => {
    if (!confirm(`Pause "${schedule.name}"?`)) return;
    await api.schedules.pause(schedule.id);
    loadData();
  };

  const stepLabel = {
    idle:        null,
    encrypting:  "Encrypting salaries…",
    registering: "Registering employees on-chain…",
    submitting:  "Submitting transaction…",
    confirming:  "Waiting for confirmation…",
    done:        "Payment confirmed",
    error:       txError,
  };

  const activeSchedules = schedules.filter(s => s.status === "active");
  const today = new Date().toISOString().split("T")[0];
  const dueSchedules = activeSchedules.filter(s => s.next_run_date <= today);

  return (
    <div className="min-h-screen pt-24 pb-16 bg-[#07090f] text-white">
      {showSchedule && (
        <ScheduleModal
          employees={employees}
          onClose={() => setShowSchedule(false)}
          onSave={loadData}
        />
      )}

      <div className="max-w-4xl mx-auto px-6">

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-indigo-500 mb-1">Confidential Payroll</p>
            <h1 className="text-3xl font-black tracking-tight">Payments</h1>
            <p className="text-slate-500 text-sm mt-1">Send encrypted salary payments from your vault.</p>
          </div>
          <button onClick={() => setShowSchedule(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 font-bold text-sm hover:bg-slate-800 transition-all text-slate-300">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
            </svg>
            Schedule Payment
          </button>
        </div>

        {/* Wrong chain warning */}
        {!onArb && (
          <div className="mb-6 px-5 py-4 rounded-2xl bg-amber-950/40 border border-amber-800/40 flex items-center gap-3">
            <div className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0"/>
            <p className="text-sm text-amber-300 font-bold">Switch to Arbitrum Sepolia to make payments.</p>
          </div>
        )}

        {/* Due schedules notification */}
        {dueSchedules.length > 0 && (
          <div className="mb-6 p-5 rounded-2xl bg-indigo-950/50 border border-indigo-800/50">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse"/>
              <p className="text-sm font-black text-indigo-300">
                {dueSchedules.length} scheduled payment{dueSchedules.length > 1 ? "s" : ""} due
              </p>
            </div>
            <div className="space-y-2">
              {dueSchedules.map(s => (
                <div key={s.id} className="flex items-center justify-between px-4 py-3 bg-indigo-950/50 rounded-xl border border-indigo-900/40">
                  <div>
                    <p className="text-sm font-bold text-white">{s.name}</p>
                    <p className="text-[10px] text-indigo-400/70 mt-0.5">
                      {s.employees?.length ?? 0} employees · due {s.next_run_date}
                    </p>
                  </div>
                  <button onClick={() => handleRunSchedule(s)}
                    className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black transition-all">
                    Run Now
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Main tabs */}
        <div className="flex p-1.5 bg-slate-900 border border-slate-800 rounded-2xl mb-6">
          {[["instant", "Instant Payment"], ["scheduled", "Scheduled Payments"]].map(([val, label]) => (
            <button key={val} onClick={() => setTab(val)}
              className={`flex-1 py-2.5 text-xs font-black uppercase tracking-widest rounded-xl transition-all ${
                tab === val ? "bg-indigo-600 text-white" : "text-slate-500 hover:text-white"
              }`}>
              {label}
              {val === "scheduled" && activeSchedules.length > 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded-full bg-indigo-500/30 text-indigo-300 text-[9px]">
                  {activeSchedules.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* INSTANT PAYMENT TAB                                                  */}
        {/* ------------------------------------------------------------------ */}
        {tab === "instant" && (
          <div className="space-y-5">

            {/* Success state */}
            {txStep === "done" && (
              <div className="p-8 rounded-3xl bg-emerald-950/30 border border-emerald-800/40 text-center">
                <div className="w-14 h-14 rounded-2xl bg-emerald-950 border border-emerald-800 flex items-center justify-center mx-auto mb-4">
                  <svg className="w-7 h-7 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7"/>
                  </svg>
                </div>
                <p className="text-lg font-black text-white mb-1">Payment Confirmed</p>
                <p className="text-slate-500 text-sm mb-4">
                  {selectedEmps.length} employee{selectedEmps.length > 1 ? "s" : ""} paid · ${totalAmount.toLocaleString()} total
                </p>
                {txHash && (
                  <a href={`${ARBISCAN}/tx/${txHash}`} target="_blank" rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 font-mono mb-5 transition-colors">
                    {txHash.slice(0,10)}…{txHash.slice(-8)}
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
                  </a>
                )}
                <button onClick={reset}
                  className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm transition-all">
                  Make Another Payment
                </button>
              </div>
            )}

            {txStep !== "done" && (
              <>
                {/* Single / Batch toggle */}
                <div className="flex p-1 bg-slate-900 border border-slate-800 rounded-xl w-fit">
                  {[["single", "Single"], ["batch", "Batch"]].map(([val, label]) => (
                    <button key={val} onClick={() => { setPaymentType(val); setSelectedEmps([]); }}
                      className={`px-5 py-2 text-xs font-black uppercase tracking-widest rounded-lg transition-all ${
                        paymentType === val ? "bg-slate-700 text-white" : "text-slate-500 hover:text-white"
                      }`}>
                      {label}
                    </button>
                  ))}
                </div>

                {/* Employee selector */}
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">
                    {paymentType === "single" ? "Select Employee" : "Select Employees"}
                  </p>
                  {loadingEmps ? (
                    <div className="h-48 bg-slate-900 border border-slate-800 rounded-2xl animate-pulse"/>
                  ) : (
                    <EmployeeSelector
                      employees={employees}
                      selected={selectedEmps}
                      onChange={setSelectedEmps}
                      multi={paymentType === "batch"}
                    />
                  )}
                </div>

                {/* Payment summary */}
                {selectedEmps.length > 0 && (
                  <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-3">Payment Summary</p>
                    <div className="space-y-2 mb-4">
                      {selectedEmps.map(emp => (
                        <div key={emp.id} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-indigo-950 flex items-center justify-center text-indigo-300 text-xs font-black">
                              {emp.name.charAt(0)}
                            </div>
                            <span className="text-sm text-white font-bold">{emp.name}</span>
                          </div>
                          <span className="text-sm font-black text-white">${emp.salary_usd.toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                    {selectedEmps.length > 1 && (
                      <div className="flex justify-between pt-3 border-t border-slate-700">
                        <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Total</span>
                        <span className="text-sm font-black text-white">${totalAmount.toLocaleString()} USDC</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Status / progress */}
                {txStep !== "idle" && txStep !== "error" && (
                  <div className="flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-indigo-950/40 border border-indigo-900/40">
                    <svg className="w-4 h-4 animate-spin text-indigo-400 flex-shrink-0" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                    </svg>
                    <p className="text-sm text-indigo-300 font-bold">{stepLabel[txStep]}</p>
                    {txHash && (
                      <a href={`${ARBISCAN}/tx/${txHash}`} target="_blank" rel="noreferrer"
                        className="ml-auto text-[11px] text-indigo-400 hover:text-indigo-300 font-mono transition-colors">
                        View tx
                      </a>
                    )}
                  </div>
                )}

                {txStep === "error" && (
                  <div className="px-5 py-3.5 rounded-2xl bg-red-950/40 border border-red-900/40">
                    <p className="text-sm text-red-400 font-bold">{txError}</p>
                    <button onClick={reset} className="text-xs text-slate-400 hover:text-white mt-1 font-bold transition-colors">Try again</button>
                  </div>
                )}

                {/* FHE status */}
                {!fheReady && (
                  <p className="text-xs text-amber-400 font-bold text-center">
                    FHE initialising — wait a moment before paying
                  </p>
                )}

                {/* Pay button */}
                <button onClick={handlePay} disabled={!canPay}
                  className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all ${
                    canPay
                      ? "bg-indigo-600 hover:bg-indigo-500 text-white"
                      : "bg-slate-800 text-slate-600 cursor-not-allowed"
                  }`}>
                  {txStep !== "idle"
                    ? stepLabel[txStep] || "Processing…"
                    : selectedEmps.length === 0
                    ? "Select employees to pay"
                    : selectedEmps.length === 1
                    ? `Pay ${selectedEmps[0].name} · $${selectedEmps[0].salary_usd.toLocaleString()}`
                    : `Pay ${selectedEmps.length} employees · $${totalAmount.toLocaleString()}`}
                </button>
              </>
            )}
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* SCHEDULED PAYMENTS TAB                                               */}
        {/* ------------------------------------------------------------------ */}
        {tab === "scheduled" && (
          <div className="space-y-4">
            {activeSchedules.length === 0 ? (
              <div className="py-20 text-center">
                <div className="w-14 h-14 rounded-2xl bg-slate-800 flex items-center justify-center mx-auto mb-4">
                  <svg className="w-6 h-6 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>
                  </svg>
                </div>
                <p className="text-slate-500 font-bold text-sm">No scheduled payments</p>
                <p className="text-slate-600 text-xs mt-1 mb-5">Set up recurring payroll to save time</p>
                <button onClick={() => setShowSchedule(true)}
                  className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-sm transition-all">
                  Create Schedule
                </button>
              </div>
            ) : (
              activeSchedules.map(schedule => {
                const isDue = schedule.next_run_date <= today;
                return (
                  <div key={schedule.id}
                    className={`p-6 rounded-2xl border transition-all ${
                      isDue
                        ? "bg-indigo-950/30 border-indigo-800/50"
                        : "bg-slate-900 border-slate-800"
                    }`}>
                    <div className="flex items-start justify-between gap-4 mb-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-black text-white text-base">{schedule.name}</h3>
                          {isDue && (
                            <span className="px-2 py-0.5 rounded-lg bg-indigo-600 text-white text-[9px] font-black uppercase tracking-widest">
                              Due
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {schedule.frequency.charAt(0).toUpperCase() + schedule.frequency.slice(1)} ·
                          Next run: <span className={isDue ? "text-indigo-400 font-bold" : "text-slate-400"}>
                            {schedule.next_run_date}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {isDue && (
                          <button onClick={() => handleRunSchedule(schedule)}
                            className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black transition-all">
                            Run Now
                          </button>
                        )}
                        <button onClick={() => handlePauseSchedule(schedule)}
                          className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-red-950/50 text-slate-400 hover:text-red-400 text-xs font-black transition-all border border-slate-700 hover:border-red-900/50">
                          Pause
                        </button>
                      </div>
                    </div>

                    {/* Employee list */}
                    {schedule.employees?.length > 0 && (
                      <div className="space-y-2">
                        {schedule.employees.map(emp => (
                          <div key={emp.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-800/50">
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-md bg-indigo-950 flex items-center justify-center text-indigo-300 text-xs font-black">
                                {emp.name.charAt(0)}
                              </div>
                              <span className="text-sm text-white font-bold">{emp.name}</span>
                            </div>
                            <span className="text-xs font-black text-slate-300">${emp.salary_usd?.toLocaleString() ?? "—"}</span>
                          </div>
                        ))}
                        <div className="flex justify-between pt-2 px-3">
                          <span className="text-[10px] text-slate-600 uppercase tracking-widest font-black">Total per run</span>
                          <span className="text-xs font-black text-slate-400">
                            ${schedule.employees.reduce((s, e) => s + (e.salary_usd ?? 0), 0).toLocaleString()} USDC
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

      </div>
    </div>
  );
};

export default Payments;