"use client";

// src/app/therapist/dashboard/earnings.js
// The doctor's Earnings tab: totals, payout status, every paid session with its booking reference
// (bold + copyable), a fee breakdown popup, and a withdraw request.
//
// Data: GET {API}/therapist/earnings   (Bearer therapist_token)
//   stats: { total_earnings, pending_payout, settled_payout, total_transactions, currency }
//   data:  [{ booking_id, booking_reference: "BKG-20261203-XYRV", patient_details{name,email,phone},
//             session_details{date, time_slot, mode, session_type},
//             payment_breakdown{ total_amount, commission_amount, gateway_fee, gst_amount, tds_amount, net_earning },
//             payout_status: "pending" | "settled" | ..., settled_at, booked_on }]
//
// Withdraw: POST {API}/therapist/withdraw   (TODO: set WITHDRAW_PATH to your real endpoint)

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";
const EARNINGS_PATH = "/therapist/earnings";
const WITHDRAW_PATH = "/therapist/withdraw"; // TODO: change to your real withdraw / payout-request route
const TOKEN_KEY = "therapist_token";

const P = {
  wallet: "M3 7a2 2 0 012-2h13a1 1 0 011 1v2M3 7v10a2 2 0 002 2h15a1 1 0 001-1v-3M3 7h17a1 1 0 011 1v3m0 0h-4a2 2 0 000 4h4",
  clockPay: "M12 6v6l4 2M12 22a10 10 0 100-20 10 10 0 000 20z",
  checkCircle: "M22 11.1V12a10 10 0 11-5.9-9.1M22 4L12 14l-3-3",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
  clock: "M12 6v6l4 2M12 22a10 10 0 100-20 10 10 0 000 20z",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  video: "M3 7a2 2 0 012-2h9a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM16 10l5-3v10l-5-3",
  pin: "M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z",
  mail: "M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zM22 6l-10 7L2 6",
  search: "M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3",
  refresh: "M3 12a9 9 0 019-9 9.8 9.8 0 016.7 2.8L21 8M21 3v5h-5M21 12a9 9 0 01-9 9 9.8 9.8 0 01-6.7-2.8L3 16M3 21v-5h5",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  close: "M6 6l12 12M18 6L6 18",
  down: "M12 3v12M7 10l5 5 5-5M5 21h14",
  next: "M9 6l6 6-6 6",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  check: "M5 13l4 4L19 7",
};

function Ico({ d, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/* ------------------------------ helpers ------------------------------ */

const toNumber = (v) => {
  const n = Number(String(v ?? "").replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const rupee = (v) => `₹${toNumber(v).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const initials = (name) => {
  const p = String(name || "?").trim().split(/\s+/);
  return `${p[0]?.[0] || "?"}${p.length > 1 ? p[p.length - 1][0] : ""}`.toUpperCase();
};
const modeIcon = (m) => (/person/i.test(m) ? P.pin : /audio|call|phone/i.test(m) ? P.phone : P.video);

// "10 Dec 2026" or "30 Nov 2026, 03:41 PM" -> Date
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
function parseDate(s) {
  const m = String(s || "").match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2})\s*([AP]M))?/i);
  if (!m) return null;
  let h = Number(m[4] || 0);
  if (m[6]) h = (h % 12) + (/pm/i.test(m[6]) ? 12 : 0);
  const mon = MONTHS[m[2].toLowerCase()];
  return mon === undefined ? null : new Date(Number(m[3]), mon, Number(m[1]), h, Number(m[5] || 0));
}
const dayDiff = (d) => {
  if (!d) return null;
  const a = new Date();
  a.setHours(0, 0, 0, 0);
  const b = new Date(d);
  b.setHours(0, 0, 0, 0);
  return Math.round((b - a) / 86400000);
};
const whenText = (n) => (n === null ? "" : n === 0 ? "Today" : n === 1 ? "Tomorrow" : n > 1 ? `In ${n} days` : n === -1 ? "Yesterday" : `${-n} days ago`);

// payout_status from the API -> "pending" | "settled" | "processing" | "failed"
const payoutKey = (s) => {
  const v = String(s || "").toLowerCase();
  if (/settle|paid|complete|success/.test(v)) return "settled";
  if (/process|initiat|progress/.test(v)) return "processing";
  if (/fail|reject/.test(v)) return "failed";
  return "pending";
};

// The booking reference to show: BKG-20261203-XYRV, or #18 if the API didn't send one
const refOf = (r) => {
  const code = r?.booking_reference || r?.booking_ref || r?.reference;
  if (code) return String(code);
  return r?.booking_id != null ? `#${r.booking_id}` : "";
};

// One row of the API -> what the screen uses
function fromApi(r, i) {
  const p = r.patient_details || {};
  const s = r.session_details || {};
  const b = r.payment_breakdown || {};
  const sessionDate = parseDate(s.date);
  const days = dayDiff(sessionDate);
  return {
    id: r.booking_id ?? `row-${i}`,
    bookingId: r.booking_id,
    ref: refOf(r), // <- booking reference shown (bold + copy) in the list and in the popup
    name: p.name || "Patient",
    email: p.email || "",
    phone: p.phone ? `+${String(p.phone).replace(/^\+/, "")}` : "",
    date: s.date || "",
    days,
    when: whenText(days),
    past: days !== null && days < 0,
    time: s.time_slot || "",
    mode: s.mode || "",
    total: toNumber(b.total_amount),
    commission: toNumber(b.commission_amount),
    gatewayFee: toNumber(b.gateway_fee),
    gst: toNumber(b.gst_amount),
    tds: toNumber(b.tds_amount),
    net: toNumber(b.net_earning),
    payout: payoutKey(r.payout_status),
    settledAt: r.settled_at || "",
    bookedOn: r.booked_on || "",
    bookedAt: parseDate(r.booked_on),
  };
}

const PAYOUT = {
  pending: { label: "Pending", cls: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  processing: { label: "Processing", cls: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  settled: { label: "Settled", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  failed: { label: "Failed", cls: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
};

function PayoutPill({ k }) {
  const t = PAYOUT[k] || PAYOUT.pending;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${t.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} />
      {t.label}
    </span>
  );
}

const getToken = () => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY));

/* ------------------------------ data ------------------------------ */

function useEarnings(enabled, onUnauthorized) {
  const [state, setState] = useState({ stats: null, list: [], loading: false, error: "", loaded: false });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!enabled) return;
    const token = getToken();
    if (!token) return;
    const ctrl = new AbortController();
    const start = setTimeout(() => setState((s) => ({ ...s, loading: true, error: "" })), 0);

    fetch(`${API}${EARNINGS_PATH}`, { headers: { Accept: "application/json", Authorization: `Bearer ${token}` }, signal: ctrl.signal })
      .then(async (res) => {
        if (res.status === 401) {
          onUnauthorized?.();
          return;
        }
        const j = await res.json().catch(() => ({}));
        if (!res.ok || j.status === false || j.status === "error") throw new Error(j.message || `Request failed (${res.status})`);
        setState({ stats: j.stats || null, list: Array.isArray(j.data) ? j.data.map(fromApi) : [], loading: false, error: "", loaded: true });
      })
      .catch((e) => {
        if (e.name === "AbortError") return;
        setState((s) => ({ ...s, loading: false, error: e.message || "Couldn't load your earnings." }));
      });

    return () => {
      clearTimeout(start);
      ctrl.abort();
    };
  }, [enabled, tick, onUnauthorized]);

  return { ...state, reload };
}

/* ------------------------------ small pieces ------------------------------ */

// Copies text to the clipboard (falls back to a hidden textarea on older / non-https setups)
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

// Bold booking reference with a Copy button. Safe to place inside a clickable row.
// Never disappears: with no code it shows a dash.
function RefChip({ code, light = false, size = "sm" }) {
  const [done, setDone] = useState(false);
  const value = String(code || "").trim();

  const onCopy = async (ev) => {
    ev.stopPropagation();
    ev.preventDefault();
    if (value && (await copyText(value))) {
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    }
  };

  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-2">
      <span className={`break-all font-mono font-extrabold tracking-wide ${size === "lg" ? "text-lg" : "text-[13px]"} ${light ? "text-white" : "text-slate-900"}`}>{value || "—"}</span>
      {value && (
        <button
          type="button"
          onClick={onCopy}
          aria-label={done ? "Copied" : `Copy booking reference ${value}`}
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 transition ${
            done
              ? light
                ? "bg-white text-primary-dark ring-white"
                : "bg-emerald-50 text-emerald-700 ring-emerald-200"
              : light
              ? "text-white ring-white/50 hover:bg-white/15"
              : "text-primary-dark ring-primary/30 hover:bg-primary-light"
          }`}
        >
          <Ico d={done ? P.check : P.copy} className="h-3 w-3" />
          {done ? "Copied" : "Copy"}
        </button>
      )}
    </span>
  );
}

function Stat({ icon, label, value, sub, strong, action }) {
  return (
    <div className={`flex min-w-0 flex-col rounded-3xl p-4 ring-1 sm:p-5 ${strong ? "bg-primary text-slate-900 ring-primary" : "bg-white ring-slate-200/70"}`}>
      <p className={`flex items-center gap-2 text-sm font-medium ${strong ? "text-slate-800" : "text-slate-500"}`}>
        <span className={strong ? "text-slate-900" : "text-primary-dark"}>
          <Ico d={icon} />
        </span>
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-2 truncate text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">{value}</p>
      {sub && <p className={`mt-0.5 text-xs ${strong ? "text-slate-800" : "text-slate-400"}`}>{sub}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

function Line({ label, value, minus, bold, tone }) {
  return (
    <div className={`flex items-center justify-between gap-4 py-2.5 text-sm ${bold ? "font-bold text-slate-900" : "text-slate-600"}`}>
      <dt>{label}</dt>
      <dd className={`tabular-nums ${tone || (bold ? "text-slate-900" : "font-semibold text-slate-800")}`}>
        {minus ? "− " : ""}
        {rupee(value)}
      </dd>
    </div>
  );
}

function Modal({ children, onClose, label }) {
  useEffect(() => {
    const onKey = (ev) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={label} className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-xl sm:rounded-3xl">
        {children}
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------ details popup ------------------------------ */

function EarningDetails({ e, onClose }) {
  const deductions = e.commission + e.gatewayFee + e.gst + e.tds;
  // always has something to show, even if `ref` didn't come through
  const code = e.ref || (e.bookingId != null ? `#${e.bookingId}` : "");

  return (
    <Modal onClose={onClose} label="Payment details">
      <div className="flex items-start justify-between gap-4 bg-primary-dark px-6 py-5 text-white">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-secondary">Booking ID</p>
          <div className="mt-1.5">
            <RefChip code={code} light size="lg" />
          </div>
          <p className="mt-4 text-sm text-primary-light">You earn</p>
          <p className="text-4xl font-bold tracking-tight tabular-nums">{rupee(e.net)}</p>
          <div className="mt-2">
            <PayoutPill k={e.payout} />
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-primary-light transition hover:bg-white/15 hover:text-white">
          <Ico d={P.close} className="h-5 w-5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="rounded-2xl bg-slate-50 p-4">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary-light font-bold text-primary-dark">{initials(e.name)}</span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-400">Patient</p>
                <p className="truncate font-bold text-slate-900">{e.name}</p>
              </div>
            </div>
            <div className="mt-3 space-y-2 text-sm">
              {e.phone && (
                <a href={`tel:${e.phone}`} className="flex items-center gap-2 text-slate-700 hover:text-primary-dark">
                  <Ico d={P.phone} className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="tabular-nums">{e.phone}</span>
                </a>
              )}
              {e.email && (
                <a href={`mailto:${e.email}`} className="flex items-center gap-2 text-slate-700 hover:text-primary-dark">
                  <Ico d={P.mail} className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="truncate">{e.email}</span>
                </a>
              )}
            </div>
          </section>

          <section className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-400">Session</p>
            <p className="mt-0.5 font-bold text-slate-900">{e.date}</p>
            {e.when && <p className={`text-sm font-semibold ${e.past ? "text-slate-400" : "text-sky-700"}`}>{e.when}</p>}
            <div className="mt-3 space-y-2 text-sm text-slate-700">
              {e.time && (
                <p className="flex items-center gap-2 tabular-nums">
                  <Ico d={P.clock} className="h-4 w-4 shrink-0 text-slate-400" />
                  {e.time}
                </p>
              )}
              {e.mode && (
                <p className="flex items-center gap-2">
                  <Ico d={modeIcon(e.mode)} className="h-4 w-4 shrink-0 text-slate-400" />
                  {e.mode} session
                </p>
              )}
            </div>
          </section>
        </div>

        <section>
          <h4 className="text-sm font-bold text-slate-900">How your earning is calculated</h4>
          <dl className="mt-1 divide-y divide-slate-100">
            <Line label="Session fee paid by patient" value={e.total} />
            <Line label="Platform commission" value={e.commission} minus tone="font-semibold text-rose-600" />
            <Line label="Payment gateway fee" value={e.gatewayFee} minus tone="font-semibold text-rose-600" />
            <Line label="GST" value={e.gst} minus tone="font-semibold text-rose-600" />
            <Line label="TDS" value={e.tds} minus tone="font-semibold text-rose-600" />
            <Line label="Net earning" value={e.net} bold tone="text-primary-dark" />
          </dl>
          <p className="mt-1 text-xs text-slate-400">Total deductions: {rupee(deductions)}</p>
        </section>

        <section>
          <h4 className="text-sm font-bold text-slate-900">Payout</h4>
          <dl className="mt-1 divide-y divide-slate-100 text-sm">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-slate-500">Booking ID</dt>
              <dd className="min-w-0 text-right">
                <RefChip code={code} />
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500">Status</dt>
              <dd>
                <PayoutPill k={e.payout} />
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500">Settled on</dt>
              <dd className="font-semibold text-slate-900">{e.settledAt || "Not settled yet"}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500">Booked on</dt>
              <dd className="font-semibold text-slate-900">{e.bookedOn || "—"}</dd>
            </div>
          </dl>
        </section>
      </div>

      <div className="flex justify-end border-t border-slate-100 px-6 py-4">
        <button type="button" onClick={onClose} className="rounded-full bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700">
          Done
        </button>
      </div>
    </Modal>
  );
}

/* ------------------------------ withdraw popup ------------------------------ */

function WithdrawModal({ amount, sessions, onClose, onDone, onUnauthorized }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const submit = async () => {
    const token = getToken();
    if (!token) return setError("Please log in again.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${API}${WITHDRAW_PATH}`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ amount }),
      });
      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }
      const j = await res.json().catch(() => ({}));
      if (res.status === 404) throw new Error("Withdrawals aren't switched on yet. Please contact support.");
      if (!res.ok || j.status === false || j.status === "error") throw new Error(j.message || `Request failed (${res.status})`);
      setSent(true);
      onDone?.();
    } catch (e) {
      setError(e.message || "Couldn't send your withdrawal request.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={busy ? () => {} : onClose} label="Withdraw earnings">
      <div className="flex items-start justify-between gap-4 px-6 pt-6">
        <div>
          <h3 className="text-lg font-bold text-slate-900">{sent ? "Request sent" : "Withdraw earnings"}</h3>
          <p className="mt-1 text-sm text-slate-500">{sent ? "We'll move this to your bank account and update the status here." : "The money is sent to the bank account saved in your profile."}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
          <Ico d={P.close} className="h-5 w-5" />
        </button>
      </div>

      <div className="p-6">
        <div className="rounded-2xl bg-primary-light p-5 text-center">
          <p className="text-sm font-medium text-slate-500">Amount to withdraw</p>
          <p className="mt-1 text-4xl font-bold tabular-nums text-primary-dark">{rupee(amount)}</p>
          <p className="mt-1 text-xs text-slate-500">
            From {sessions} {sessions === 1 ? "session" : "sessions"} · already after commission, fees, GST and TDS
          </p>
        </div>
        {error && (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
            <Ico d={P.alert} className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1">{error}</span>
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-slate-100 px-6 py-4">
        {sent ? (
          <button type="button" onClick={onClose} className="rounded-full bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700">
            Done
          </button>
        ) : (
          <>
            <button type="button" onClick={onClose} disabled={busy} className="rounded-full px-5 py-2.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60">
              Cancel
            </button>
            <button type="button" onClick={submit} disabled={busy} className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:opacity-60">
              {busy ? "Sending…" : `Withdraw ${rupee(amount)}`}
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------ the tab ------------------------------ */

const FILTERS = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "settled", label: "Settled" },
];

export function EarningsSection({ enabled, onUnauthorized }) {
  const { stats, list, loading, loaded, error, reload } = useEarnings(enabled, onUnauthorized);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(null);
  const [withdrawing, setWithdrawing] = useState(false);

  // totals: trust the API's stats, fall back to the rows
  const total = stats?.total_earnings !== undefined ? toNumber(stats.total_earnings) : list.reduce((s, e) => s + e.net, 0);
  const pending = stats?.pending_payout !== undefined ? toNumber(stats.pending_payout) : list.filter((e) => e.payout === "pending").reduce((s, e) => s + e.net, 0);
  const settled = stats?.settled_payout !== undefined ? toNumber(stats.settled_payout) : list.filter((e) => e.payout === "settled").reduce((s, e) => s + e.net, 0);
  const count = stats?.total_transactions ?? list.length;
  const pendingCount = list.filter((e) => e.payout === "pending").length;

  const now = new Date();
  const thisMonth = list.filter((e) => e.bookedAt && e.bookedAt.getMonth() === now.getMonth() && e.bookedAt.getFullYear() === now.getFullYear());
  const monthTotal = thisMonth.reduce((s, e) => s + e.net, 0);
  const monthName = now.toLocaleDateString("en-IN", { month: "long" });

  const counts = { all: list.length, pending: pendingCount, settled: list.filter((e) => e.payout === "settled").length };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list
      .filter((e) => (filter === "all" ? true : filter === "pending" ? e.payout === "pending" || e.payout === "processing" : e.payout === filter))
      .filter((e) => !q || [e.name, e.email, e.phone, e.ref, String(e.bookingId)].some((v) => String(v || "").toLowerCase().includes(q)))
      .sort((a, b) => (b.bookedAt?.getTime() || 0) - (a.bookedAt?.getTime() || 0));
  }, [list, query, filter]);

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100">
          <Ico d={P.alert} className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
          <button onClick={reload} className="font-bold hover:underline">
            Try again
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat strong icon={P.wallet} label="Total earnings" value={rupee(total)} sub={`${count} paid ${count === 1 ? "session" : "sessions"} · after deductions`} />
        <Stat
          icon={P.clockPay}
          label="Available to withdraw"
          value={rupee(pending)}
          sub={pendingCount ? `${pendingCount} ${pendingCount === 1 ? "session" : "sessions"} pending payout` : "Nothing pending"}
          action={
            <button
              type="button"
              disabled={pending <= 0}
              onClick={() => setWithdrawing(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
            >
              <Ico d={P.down} className="h-3.5 w-3.5" />
              Withdraw
            </button>
          }
        />
        <Stat icon={P.checkCircle} label="Already paid out" value={rupee(settled)} sub="Settled to your bank" />
        <Stat icon={P.calendar} label="This month" value={rupee(monthTotal)} sub={`${thisMonth.length} ${thisMonth.length === 1 ? "booking" : "bookings"} in ${monthName}`} />
      </div>

      <section className="min-w-0 rounded-3xl bg-white p-5 ring-1 ring-slate-200/70 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-bold tracking-tight text-slate-900">Payments</h3>
            <p className="text-sm text-slate-500">Every session a patient has paid for. Open one to see the full breakdown.</p>
          </div>
          <button
            onClick={reload}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <Ico d={P.refresh} className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-slate-100 p-1 [scrollbar-width:none]">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${filter === f.id ? "bg-white text-primary-dark shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
              >
                {f.label}
                <span className="ml-1 text-xs tabular-nums text-slate-400">{counts[f.id]}</span>
              </button>
            ))}
          </div>
          <label className="relative block lg:w-80">
            <Ico d={P.search} className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(ev) => setQuery(ev.target.value)}
              placeholder="Search patient or booking reference"
              className="w-full rounded-full py-2.5 pl-10 pr-4 text-sm outline-none ring-1 ring-slate-200 transition focus:ring-2 focus:ring-primary"
            />
          </label>
        </div>

        <div className="mt-4">
          {!loaded && loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-100" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="grid place-items-center py-12 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary-light text-primary-dark ring-1 ring-primary/20">
                <Ico d={P.wallet} className="h-6 w-6" />
              </span>
              <p className="mt-4 font-bold text-slate-900">{list.length ? "No payments match" : "No payments yet"}</p>
              <p className="mt-1 text-sm text-slate-500">{list.length ? "Try another name or reference, or show all payments." : "Payments show up here as soon as a patient books you."}</p>
            </div>
          ) : (
            // one layout for every width: no table, so nothing is cut off or scrolls sideways.
            // The row is a div (not a button) because it contains the Copy button.
            <ul className="space-y-3">
              {rows.map((e) => (
                <li key={e.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setOpen(e)}
                    onKeyDown={(ev) => {
                      if (ev.target !== ev.currentTarget) return;
                      if (ev.key === "Enter" || ev.key === " ") {
                        ev.preventDefault();
                        setOpen(e);
                      }
                    }}
                    aria-label={`View payment ${e.ref} from ${e.name}`}
                    className="group cursor-pointer rounded-2xl p-4 text-left ring-1 ring-slate-200 transition hover:bg-slate-50 hover:ring-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {/* booking reference: bold + copyable */}
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <span className="inline-flex min-w-0 flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Booking ID</span>
                        <RefChip code={e.ref} />
                      </span>
                      <PayoutPill k={e.payout} />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary-light text-sm font-bold text-primary-dark transition group-hover:bg-primary group-hover:text-slate-900">{initials(e.name)}</span>

                      <div className="min-w-0 flex-1 basis-40">
                        <p className="truncate font-semibold text-slate-900">{e.name}</p>
                        <p className="truncate text-xs text-slate-400">Booked {String(e.bookedOn).split(",")[0]}</p>
                      </div>

                      <div className="min-w-0 flex-1 basis-44 text-sm">
                        <p className="font-medium text-slate-800">{e.date}</p>
                        <p className="flex flex-wrap items-center gap-x-1.5 text-xs tabular-nums text-slate-500">
                          {e.time}
                          {e.mode && (
                            <span className="inline-flex items-center gap-1">
                              <Ico d={modeIcon(e.mode)} className="h-3.5 w-3.5 text-slate-400" />
                              {e.mode}
                            </span>
                          )}
                        </p>
                        {e.when && <p className={`text-xs font-semibold ${e.past ? "text-slate-400" : "text-sky-700"}`}>{e.when}</p>}
                      </div>

                      <div className="ml-auto flex items-center gap-3">
                        <div className="text-right">
                          <p className="text-base font-bold tabular-nums text-slate-900">{rupee(e.net)}</p>
                          <p className="text-[11px] text-slate-400">of {rupee(e.total)}</p>
                        </div>
                        <Ico d={P.next} className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-primary-dark" />
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {open && <EarningDetails e={open} onClose={() => setOpen(null)} />}
      {withdrawing && <WithdrawModal amount={pending} sessions={pendingCount} onClose={() => setWithdrawing(false)} onDone={reload} onUnauthorized={onUnauthorized} />}
    </div>
  );
}