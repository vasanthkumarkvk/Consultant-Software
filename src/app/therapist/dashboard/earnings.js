"use client";

// src/app/therapist/dashboard/earnings.js
// The doctor's Earnings tab: totals, every paid session, and a details popup for each one.
//
// Data: GET {API}/therapist/earnings   (Bearer therapist_token)
//   stats: { total_earnings: "6000.00", total_transactions: 2, currency: "INR" }
//   data:  [{ booking_id, patient_details{name,email,phone},
//             session_details{date:"10 Dec 2026", time_slot, mode, session_type},
//             payment{amount, status, payment_id}, booking_status, booked_on:"30 Nov 2026, 03:41 PM" }]

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";
const EARNINGS_PATH = "/therapist/earnings";
const TOKEN_KEY = "therapist_token";

const P = {
  wallet: "M3 7a2 2 0 012-2h13a1 1 0 011 1v2M3 7v10a2 2 0 002 2h15a1 1 0 001-1v-3M3 7h17a1 1 0 011 1v3m0 0h-4a2 2 0 000 4h4",
  receipt: "M6 2h12v20l-3-2-3 2-3-2-3 2V2zM9 7h6M9 11h6M9 15h4",
  avg: "M3 3v18h18M7 15l4-4 3 3 5-6",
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
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  check: "M5 13l4 4L19 7",
  eye: "M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12zM12 15a3 3 0 100-6 3 3 0 000 6z",
  user: "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z",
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
  const n = Number(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const rupee = (v) => `₹${toNumber(v).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const initials = (name) => {
  const p = String(name || "?").trim().split(/\s+/);
  return `${p[0]?.[0] || "?"}${p.length > 1 ? p[p.length - 1][0] : ""}`.toUpperCase();
};
const cap = (s) => String(s || "").replace(/^\w/, (c) => c.toUpperCase());
const modeIcon = (m) => (/person/i.test(m) ? P.pin : /audio|call|phone/i.test(m) ? P.phone : P.video);

// "10 Dec 2026" or "30 Nov 2026, 03:41 PM" -> Date (works the same in every browser)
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

// One row of the API -> what the screen uses
function fromApi(r, i) {
  const p = r.patient_details || {};
  const s = r.session_details || {};
  const pay = r.payment || {};
  const sessionDate = parseDate(s.date);
  const days = dayDiff(sessionDate);
  return {
    id: r.booking_id ?? `row-${i}`,
    bookingId: r.booking_id,
    name: p.name || "Patient",
    email: p.email || "",
    phone: p.phone ? `+${String(p.phone).replace(/^\+/, "")}` : "",
    date: s.date || "",
    sessionDate,
    days,
    when: whenText(days),
    past: days !== null && days < 0,
    time: s.time_slot || "",
    mode: s.mode || "",
    sessionType: s.session_type || "",
    amount: toNumber(pay.amount),
    payStatus: String(pay.status || "").toLowerCase(),
    paymentId: pay.payment_id || "",
    bookingStatus: String(r.booking_status || "").toLowerCase(),
    bookedOn: r.booked_on || "",
    bookedAt: parseDate(r.booked_on),
  };
}

const PAY_PILL = {
  paid: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  refunded: "bg-amber-50 text-amber-700 ring-amber-100",
  failed: "bg-rose-50 text-rose-700 ring-rose-100",
};
const BOOK_PILL = {
  confirmed: "bg-sky-50 text-sky-700 ring-sky-100",
  completed: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  cancelled: "bg-rose-50 text-rose-700 ring-rose-100",
};
const Pill = ({ text, tone }) =>
  text ? <span className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${tone || "bg-slate-100 text-slate-600 ring-slate-200"}`}>{cap(text)}</span> : null;

/* ------------------------------ data ------------------------------ */

function useEarnings(enabled, onUnauthorized) {
  const [state, setState] = useState({ stats: null, list: [], loading: false, error: "", loaded: false });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!enabled) return;
    const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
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

/* ------------------------------ pieces ------------------------------ */

function Stat({ icon, label, value, sub, strong, wide }) {
  return (
    <div className={`min-w-0 rounded-3xl p-4 ring-1 sm:p-5 ${strong || wide ? "col-span-2 sm:col-span-1" : ""} ${strong ? "bg-[#00786f] text-white ring-[#00786f]" : "bg-white ring-slate-200/70"}`}>
      <p className={`flex items-center gap-2 whitespace-nowrap text-sm font-medium ${strong ? "text-teal-50" : "text-slate-500"}`}>
        <span className={strong ? "text-white" : "text-emerald-700"}>
          <Ico d={icon} />
        </span>
        {label}
      </p>
      <p className="mt-2 truncate text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">{value}</p>
      {sub && <p className={`mt-0.5 text-xs ${strong ? "text-teal-50/90" : "text-slate-400"}`}>{sub}</p>}
    </div>
  );
}

function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  if (!text) return null;
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
      className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-50"
    >
      <Ico d={done ? P.check : P.copy} className="h-3.5 w-3.5" />
      {done ? "Copied" : "Copy"}
    </button>
  );
}

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-sm text-slate-500">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/* ------------------------------ details popup ------------------------------ */

function EarningDetails({ e, onClose }) {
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
      <div role="dialog" aria-modal="true" aria-label="Payment details" className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-2xl sm:rounded-3xl">
        {/* Amount */}
        <div className="flex items-start justify-between gap-4 bg-[#00786f] px-6 py-5 text-white">
          <div>
            <p className="text-sm text-teal-50">Booking #{e.bookingId} · {e.payStatus === "paid" ? "Paid by patient" : cap(e.payStatus)}</p>
            <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums">{rupee(e.amount)}</p>
            {e.bookedOn && <p className="mt-1 text-sm text-teal-50">Booked on {e.bookedOn}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-teal-50 transition hover:bg-white/15 hover:text-white">
            <Ico d={P.close} className="h-5 w-5" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-6 sm:grid-cols-2">
          {/* Patient */}
          <section className="rounded-2xl bg-slate-50 p-4">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-100 font-bold text-emerald-800">{initials(e.name)}</span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-400">Patient</p>
                <p className="truncate font-bold text-slate-900">{e.name}</p>
              </div>
            </div>
            <div className="mt-4 space-y-2 text-sm">
              {e.phone && (
                <a href={`tel:${e.phone}`} className="flex items-center gap-2 text-slate-700 hover:text-emerald-700">
                  <Ico d={P.phone} className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="tabular-nums">{e.phone}</span>
                </a>
              )}
              {e.email && (
                <a href={`mailto:${e.email}`} className="flex items-center gap-2 text-slate-700 hover:text-emerald-700">
                  <Ico d={P.mail} className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="truncate">{e.email}</span>
                </a>
              )}
            </div>
          </section>

          {/* Session */}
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

          {/* Payment */}
          <section className="sm:col-span-2">
            <h4 className="text-sm font-bold text-slate-900">Payment</h4>
            <dl className="mt-1 divide-y divide-slate-100">
              <Row label="Amount">{rupee(e.amount)}</Row>
              <Row label="Payment status">
                <Pill text={e.payStatus} tone={PAY_PILL[e.payStatus]} />
              </Row>
              <Row label="Booking status">
                <Pill text={e.bookingStatus} tone={BOOK_PILL[e.bookingStatus]} />
              </Row>
              <Row label="Razorpay payment ID">
                <span className="inline-flex flex-wrap items-center justify-end gap-2">
                  <span className="font-mono text-[13px] font-medium">{e.paymentId || "—"}</span>
                  <CopyButton text={e.paymentId} />
                </span>
              </Row>
              <Row label="Booking ID">#{e.bookingId}</Row>
              <Row label="Booked on">{e.bookedOn || "—"}</Row>
            </dl>
          </section>
        </div>

        <div className="flex justify-end border-t border-slate-100 px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-full bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700">
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------ the tab ------------------------------ */

const FILTERS = [
  { id: "all", label: "All" },
  { id: "upcoming", label: "Upcoming" },
  { id: "past", label: "Past" },
];

export function EarningsSection({ enabled, onUnauthorized }) {
  const { stats, list, loading, loaded, error, reload } = useEarnings(enabled, onUnauthorized);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(null);

  const total = stats?.total_earnings !== undefined ? toNumber(stats.total_earnings) : list.reduce((s, e) => s + e.amount, 0);
  const count = stats?.total_transactions ?? list.length;
  const avg = count ? total / count : 0;
  const now = new Date();
  const thisMonth = list.filter((e) => e.bookedAt && e.bookedAt.getMonth() === now.getMonth() && e.bookedAt.getFullYear() === now.getFullYear());
  const monthTotal = thisMonth.reduce((s, e) => s + e.amount, 0);
  const monthName = now.toLocaleDateString("en-IN", { month: "long" });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list
      .filter((e) => (filter === "upcoming" ? !e.past : filter === "past" ? e.past : true))
      .filter((e) => !q || [e.name, e.email, e.phone, e.paymentId, String(e.bookingId)].some((v) => String(v || "").toLowerCase().includes(q)))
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
        <Stat strong icon={P.wallet} label="Total earnings" value={rupee(total)} sub="From every paid booking" />
        <Stat icon={P.receipt} label="Paid sessions" value={count} sub={count === 1 ? "1 payment received" : `${count} payments received`} />
        <Stat icon={P.avg} label="Per session" value={rupee(avg)} sub="Average earning" />
        <Stat wide icon={P.calendar} label="This month" value={rupee(monthTotal)} sub={`${thisMonth.length} ${thisMonth.length === 1 ? "booking" : "bookings"} in ${monthName}`} />
      </div>

      <section className="min-w-0 rounded-3xl bg-white p-5 ring-1 ring-slate-200/70 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold tracking-tight text-slate-900">Payments</h3>
            <p className="text-sm text-slate-500">Every session a patient has paid for. Open one to see the full details.</p>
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

        <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-slate-100 p-1 [scrollbar-width:none]">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${filter === f.id ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <label className="relative block md:w-72">
            <Ico d={P.search} className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(ev) => setQuery(ev.target.value)}
              placeholder="Search patient or payment ID"
              className="w-full rounded-full py-2.5 pl-10 pr-4 text-sm outline-none ring-1 ring-slate-200 transition focus:ring-2 focus:ring-emerald-600"
            />
          </label>
        </div>

        <div className="mt-4">
          {!loaded && loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-100" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="grid place-items-center py-12 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <Ico d={P.wallet} className="h-6 w-6" />
              </span>
              <p className="mt-4 font-bold text-slate-900">{list.length ? "No payments match" : "No payments yet"}</p>
              <p className="mt-1 text-sm text-slate-500">{list.length ? "Try another name, or show all payments." : "Payments show up here as soon as a patient books you."}</p>
            </div>
          ) : (
            <>
              {/* Wide screens: table */}
              <table className="hidden w-full text-left text-sm md:table">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold text-slate-400">
                    <th className="py-3 pr-4 font-semibold">Patient</th>
                    <th className="py-3 pr-4 font-semibold">Session</th>
                    <th className="py-3 pr-4 font-semibold">Status</th>
                    <th className="py-3 pr-4 text-right font-semibold">Amount</th>
                    <th className="py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((e) => (
                    <tr key={e.id} className="cursor-pointer transition hover:bg-slate-50/70" onClick={() => setOpen(e)}>
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-50 text-sm font-bold text-emerald-800">{initials(e.name)}</span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{e.name}</p>
                            <p className="truncate text-xs text-slate-400">Booked {String(e.bookedOn).split(",")[0]}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="whitespace-nowrap font-medium text-slate-800">{e.date}</p>
                        <p className="flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-500 tabular-nums">
                          {e.time}
                          {e.mode && (
                            <>
                              <span className="text-slate-300">·</span>
                              <Ico d={modeIcon(e.mode)} className="h-3.5 w-3.5 text-slate-400" />
                              {e.mode}
                            </>
                          )}
                        </p>
                        {e.when && <p className={`text-xs font-semibold ${e.past ? "text-slate-400" : "text-sky-700"}`}>{e.when}</p>}
                      </td>
                      <td className="py-3.5 pr-4">
                        <Pill text={e.payStatus} tone={PAY_PILL[e.payStatus]} />
                      </td>
                      <td className="py-3.5 pr-4 text-right font-bold tabular-nums text-slate-900">{rupee(e.amount)}</td>
                      <td className="py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setOpen(e);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-50"
                        >
                          <Ico d={P.eye} className="h-3.5 w-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Phones: cards */}
              <ul className="space-y-3 md:hidden">
                {rows.map((e) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => setOpen(e)} className="w-full rounded-2xl p-4 text-left ring-1 ring-slate-200 transition hover:bg-slate-50">
                      <div className="flex items-center gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-50 text-sm font-bold text-emerald-800">{initials(e.name)}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-900">{e.name}</p>
                          <p className="text-xs text-slate-500">{e.date}</p>
                          <p className="text-xs tabular-nums text-slate-500">{e.time}</p>
                        </div>
                        <p className="font-bold tabular-nums text-slate-900">{rupee(e.amount)}</p>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <Pill text={e.payStatus} tone={PAY_PILL[e.payStatus]} />
                          {e.when && <span className={`text-xs font-semibold ${e.past ? "text-slate-400" : "text-sky-700"}`}>{e.when}</span>}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <Ico d={P.eye} className="h-3.5 w-3.5" />
                          View details
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>

      {open && <EarningDetails e={open} onClose={() => setOpen(null)} />}
    </div>
  );
}