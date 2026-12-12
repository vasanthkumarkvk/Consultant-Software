"use client";

// src/app/therapist/dashboard/appointments.js
// Appointments list: the therapist's booked sessions, grouped day by day.
// - Tabs: Today / Upcoming / Past / All
// - Clicking a session opens its OWN PAGE: /therapist/dashboard/booking/{key}
//   (details, status update, join button and chat all live on that page)
//
// API (Therapist Bearer token):
//   GET   /api/therapist/appointments?filter=today   -> today's appointments
//   GET   /api/therapist/appointments?filter=all     -> all appointments
//   PATCH /api/therapist/appointments/{id}/status    -> body { status, note }
//
// The API sends sessions grouped by day:
//   { status: true, data: [ { date_title: "Today", date_raw: "2026-12-05", sessions: [ ...rows ] } ] }
// (a flat list in data[] / data.sessions[] also works)
//
// Booking status values from the backend:
//   confirmed | pending_approval | disputed | completed | no_show | cancelled
//   (draft = unpaid booking, hidden from this list)
//
// This file also EXPORTS the helpers the booking page uses
// (fetchAppointments, patchStatus, normalize, phaseOf, StatusPanel, DetailGroup, ...).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";
const TOKEN_KEY = "therapist_token";
const listPath = (filter) => `/therapist/appointments?filter=${filter}`;
const statusPath = (id) => `/therapist/appointments/${id}/status`;

// Where one booking opens (separate page)
export const bookingHref = (s) => `/therapist/dashboard/booking/${encodeURIComponent(s.key)}`;

// What the backend expects in the PATCH body's "status" field.
const STATUS_API = {
  completed: "completed",
  no_show: "no_show",
  cancelled: "cancelled",
};

// Patient no-show is only allowed this many minutes AFTER the start time (patients can join late).
const NO_SHOW_AFTER_MIN = 10;

// Set to true to try the screens with fake data (no backend needed).
const USE_DUMMY = false;

export const ICON = {
  clock: "M12 6v6l4 2M12 22a10 10 0 100-20 10 10 0 000 20z",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
  lock: "M7 11V7a5 5 0 0110 0v4M5 11h14v10H5z",
  check: "M5 13l4 4L19 7",
  close: "M6 6l12 12M18 6L6 18",
  video: "M3 7a2 2 0 012-2h9a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM16 10l5-3v10l-5-3",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  refresh: "M3 12a9 9 0 019-9 9.8 9.8 0 016.7 2.8L21 8M21 3v5h-5M21 12a9 9 0 01-9 9 9.8 9.8 0 01-6.7-2.8L3 16M3 21v-5h5",
  next: "M9 18l6-6-6-6",
  back: "M15 18l-6-6 6-6",
};

export function Ico({ d, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60";
export const primaryBtn = `${btnBase} bg-emerald-600 text-white shadow-[0_8px_20px_-8px_rgba(0,120,111,0.6)] hover:bg-emerald-700 focus-visible:ring-emerald-600/25`;
export const softBtn = `${btnBase} bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 focus-visible:ring-slate-300/50`;
export const inputCls =
  "w-full rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500";

/* ------------------------------ helpers ------------------------------ */

const pad = (n) => String(n).padStart(2, "0");
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const has = (v) => v !== undefined && v !== null && v !== "";

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

// "2026-12-05" | "2026-12-05 00:00:00" | "2026-12-05T00:00:00Z" | "05 Dec 2026" -> "2026-12-05"
const dateOnly = (v) => {
  if (!v) return "";
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})/);
  if (m && MONTHS[m[2].toLowerCase()] !== undefined) return `${m[3]}-${pad(MONTHS[m[2].toLowerCase()] + 1)}-${pad(Number(m[1]))}`;
  const x = new Date(s);
  return Number.isNaN(x.getTime()) ? "" : ymd(x);
};

// "11:00 AM" | "11:00" | "11:00:00" | "3 PM" -> minutes since midnight
const parseClock = (s) => {
  if (!has(s)) return null;
  const m = String(s).trim().match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([AaPp][Mm])?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  const ap = m[3]?.toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  return h * 60 + min;
};
const atMinutes = (date, mins) => {
  const d = new Date(`${date}T00:00:00`);
  d.setMinutes(mins);
  return d.getTime();
};

export const fmtTime = (ms) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
export const fmtDay = (date) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
export const fmtShortDay = (date) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const fmtLongDay = (date) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });
export const fmtStamp = (v) => {
  if (!v) return "";
  const d = new Date(String(v).replace(" ", "T"));
  return Number.isNaN(d.getTime())
    ? String(v)
    : `${d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
};
export const money = (v) => {
  if (!has(v)) return "";
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? `₹${n.toLocaleString("en-IN")}` : String(v);
};
export const initials = (name) => {
  const p = String(name || "?").trim().split(/\s+/);
  return `${p[0]?.[0] || "?"}${p.length > 1 ? p[p.length - 1][0] : ""}`.toUpperCase();
};
export const fmtPhone = (p) => {
  const d = String(p || "").replace(/\D/g, "");
  return d.length === 12 && d.startsWith("91") ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : p;
};
export const nice = (s) => String(s || "").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export const countdown = (ms, secs = false) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return secs ? `${m}m ${pad(s % 60)}s` : `${Math.max(m, 1)}m`;
};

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

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export const getToken = () => localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);

export async function readJson(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

/* -------- dummy data (only used when USE_DUMMY = true) -------- */

function makeDummy() {
  const base = Math.floor(Date.now() / 60000) * 60000;
  const inMin = (n) => base + n * 60000;
  const atDay = (days, h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };

  const mk = (i, startMs, duration, o) => ({
    key: `demo-${i}`,
    id: 1000 + i,
    gender: "",
    age: "",
    phone: "",
    email: "",
    sessionType: "Individual",
    modeLabel: "Audio",
    inPerson: false,
    link: "",
    reference: `BKG-DEMO-${1000 + i}`,
    bookedAt: new Date(startMs - 3 * 86400000).toISOString(),
    amount: 3000,
    payment: "paid",
    patientNote: "",
    note: "",
    status: "scheduled",
    patientJoinedAt: "",
    therapistJoinedAt: "",
    disputeId: null,
    disputeStatus: "",
    ...o,
    date: ymd(new Date(startMs)),
    startMs,
    endMs: startMs + duration * 60000,
    duration,
  });

  return [
    mk(1, inMin(-15), 60, { patientName: "Sanjay", gender: "Male", age: "26-35", phone: "918667642578", email: "sanjay@gmail.com", patientNote: "I feel anxious before work meetings and find it hard to sleep." }),
    mk(2, inMin(3), 45, { patientName: "Asha", gender: "Female", age: "18-25", phone: "919342456914", email: "asha@gmail.com" }),
    mk(3, inMin(-180), 60, { patientName: "Gokul", gender: "Male", age: "36-50", phone: "917418888923", email: "gokul@gmail.com" }),
    mk(4, atDay(1, 15), 60, { patientName: "Priya Nair", gender: "Female", age: "26-35", phone: "919876543210", email: "priya@gmail.com", inPerson: true }),
    mk(7, atDay(-1, 10), 60, { patientName: "Vikram", gender: "Male", age: "26-35", phone: "919700011122", email: "vikram@gmail.com", status: "completed", note: "Good progress. Follow-up in two weeks." }),
    // demo: session ended as no_show and the therapist never joined -> shows the "missed" warning
    mk(8, atDay(-1, 18), 60, { patientName: "Kalai", gender: "Male", age: "26-35", phone: "918667642578", email: "kalai@gmail.com", amount: 1000, status: "no_show" }),
  ];
}

/* -------- API row -> one clean shape -------- */

const KEYS = ["sessions", "appointments", "bookings", "patients", "booked_patients", "upcoming", "items", "rows"];

// The API groups sessions by day: [{ date_title, date_raw, sessions: [...] }].
// Flatten that into plain session rows (each keeps its day's date_raw).
const flattenGroups = (arr) => {
  if (!arr.some((g) => g && Array.isArray(g.sessions))) return arr;
  return arr.flatMap((g) => (Array.isArray(g?.sessions) ? g.sessions.map((s) => ({ ...s, date_raw: s.date_raw || g.date_raw })) : [g]));
};

export const pickList = (json) => {
  const d = json?.data;
  if (Array.isArray(d)) return flattenGroups(d);
  if (Array.isArray(d?.data)) return flattenGroups(d.data); // paginated
  for (const k of KEYS) {
    if (Array.isArray(d?.[k])) return flattenGroups(d[k]);
    if (Array.isArray(json?.[k])) return flattenGroups(json[k]);
  }
  if (d && typeof d === "object") {
    const arr = Object.values(d).find((v) => Array.isArray(v));
    if (arr) return flattenGroups(arr);
  }
  return [];
};

// Unpaid / draft bookings aren't real sessions yet, so don't show them.
// (Want to hide every unpaid booking? Also check: String(r.payment_status).toLowerCase() === "pending")
const isDraft = (r) =>
  String(r.status || r.attendance_status || r.booking_status || "")
    .toLowerCase()
    .trim() === "draft";

export function normalize(r, i) {
  const p = r.patient || r.user || {};
  const b = r.booking || {};

  const date = dateOnly(r.date_raw || r.session_date || r.appointment_date || r.booking_date || b.booking_date || r.date || r.slot_date);

  const range = String(r.time_range || r.slot_time || r.session_time || r.time || r.time_slot || "");
  const found = range.match(/\d{1,2}:\d{2}(?::\d{2})?\s?(?:[AaPp][Mm])?/g) || [];

  const startMin = parseClock(r.start_time ?? b.start_time ?? found[0]);
  let endMin = parseClock(r.end_time ?? b.end_time ?? found[1]);
  const durNum = parseInt(String(r.session_duration ?? r.duration ?? r.duration_minutes ?? ""), 10);
  const duration = (Number.isFinite(durNum) && durNum > 0 ? durNum : null) ?? (startMin != null && endMin != null ? endMin - startMin : 60);
  if (endMin == null && startMin != null) endMin = startMin + duration;

  const startMs = date && startMin != null ? atMinutes(date, startMin) : null;
  const endMs = date && endMin != null ? atMinutes(date, endMin) : startMs;

  // backend status: confirmed | pending_approval | disputed | completed | no_show | cancelled
  const raw = String(r.attendance_status || r.status || r.booking_status || "").toLowerCase().replace(/[\s-]+/g, "_");
  const status = /dispute/.test(raw)
    ? "disputed"
    : /pending_?approval/.test(raw)
    ? "pending_approval"
    : /complet/.test(raw)
    ? "completed"
    : /no_?show|not_?(attend|come)|missed/.test(raw)
    ? "no_show"
    : /cancel/.test(raw)
    ? "cancelled"
    : "scheduled";

  const mode = String(r.mode || r.session_mode || r.mode_of_session || b.mode_of_session || "");
  const type = String(r.session_type || b.plan_type || "");

  return {
    key: String(r.appointment_id ?? r.id ?? r.booking_id ?? i),
    id: r.appointment_id ?? r.id ?? r.booking_id, // used in /therapist/appointments/{id}/status and the chat/join APIs
    patientName: r.patient_name || b.patient_name || p.name || r.name || "Patient",
    gender: r.patient_gender || r.gender || b.patient_gender || p.gender || "",
    age: r.age || p.age || r.age_group || "",
    phone: r.patient_phone || b.patient_phone || r.phone || p.phone || "",
    email: r.patient_email || b.patient_email || r.email || p.email || "",
    sessionType: /^(audio|video|in.?person|online)$/i.test(type) ? "" : type,
    modeLabel: nice(mode || (/^(audio|video)$/i.test(type) ? type : "")),
    inPerson: /person/i.test(mode),
    link: r.meeting_link || r.video_link || r.join_url || "",
    reference: r.booking_reference || b.booking_reference || "",
    bookedAt: r.booked_at || r.created_at || b.created_at || "",
    amount: r.amount ?? r.fee ?? r.session_fee ?? b.paid_amount ?? "",
    payment: r.payment_status || b.payment_status || "",
    patientNote: r.concern || r.patient_note || "",
    note: r.status_note || r.therapist_note || r.notes || "",
    // join status (used by the chat on the booking page)
    patientJoinedAt: r.patient_joined_at ?? r.patient_joined ?? "",
    therapistJoinedAt: r.therapist_joined_at ?? r.therapist_joined ?? "",
    // dispute info (used by the dispute chat on the booking page)
    disputeId: r.dispute_id ?? null,
    disputeStatus: String(r.dispute_status || "").toLowerCase(),
    date,
    startMs,
    endMs,
    duration,
    status,
  };
}

// scheduled -> live -> awaiting (needs a status) -> pending_approval | disputed | completed | no_show | cancelled
export function phaseOf(s, now) {
  if (s.status !== "scheduled") return s.status;
  if (s.startMs == null || now < s.startMs) return "scheduled";
  if (now < s.endMs) return "live";
  return "awaiting";
}

export const isOpenPhase = (p) => p === "scheduled" || p === "live" || p === "awaiting";

// Session ended as "no_show" and the therapist never pressed "I've joined".
// (Used for the "Session missed" label and the payment warning.)
export const therapistMissed = (s, phase) => phase === "no_show" && !has(s.therapistJoinedAt);

/* -------- API calls (used by the list AND the booking page) -------- */

// GET /therapist/appointments?filter=today|all  -> { rows, skew } (skew = server clock minus device clock, or null)
export async function fetchAppointments(filter, onUnauthorized) {
  if (USE_DUMMY) {
    const d = makeDummy();
    return { rows: filter === "today" ? d.filter((r) => r.date === ymd(new Date())) : d, skew: null };
  }
  const res = await fetch(`${API}${listPath(filter)}`, { headers: { Accept: "application/json", Authorization: `Bearer ${getToken()}` } });
  if (res.status === 401) {
    onUnauthorized?.();
    return null;
  }
  const json = await readJson(res);
  if (!res.ok || json.status === false) throw new Error(json.message || "Couldn't load your appointments.");
  let skew = null;
  if (json.server_time) {
    const t = new Date(String(json.server_time).replace(" ", "T")).getTime();
    if (!Number.isNaN(t)) skew = t - Date.now();
  }
  return {
    rows: pickList(json)
      .filter((r) => !isDraft(r)) // hide draft (unpaid) bookings
      .map(normalize)
      .filter((r) => r.date),
    skew,
  };
}

// PATCH /therapist/appointments/{id}/status  { status, note }
export async function patchStatus(s, status, note, onUnauthorized) {
  if (USE_DUMMY) {
    await new Promise((r) => setTimeout(r, 500));
    return true;
  }
  const res = await fetch(`${API}${statusPath(s.id)}`, {
    method: "PATCH",
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
    body: JSON.stringify({ status: STATUS_API[status] || status, note: note || null }),
  });
  if (res.status === 401) {
    onUnauthorized?.();
    throw new Error("Session expired. Please log in again.");
  }
  const json = await readJson(res);
  if (!res.ok || json.status === false) {
    const first = json.errors ? Object.values(json.errors)[0] : null;
    throw new Error((Array.isArray(first) ? first[0] : first) || json.message || "Couldn't update the status.");
  }
  return true;
}

/* ------------------------------- pieces ------------------------------- */

const PHASE_STYLE = {
  completed: { label: "Completed", cls: "bg-emerald-100 text-emerald-800" },
  pending_approval: { label: "Awaiting patient approval", cls: "bg-amber-100 text-amber-800" },
  disputed: { label: "Dispute open", cls: "bg-rose-100 text-rose-700" },
  no_show: { label: "Patient no-show", cls: "bg-rose-100 text-rose-700" },
  cancelled: { label: "Cancelled", cls: "bg-slate-200 text-slate-600" },
  awaiting: { label: "Update status", cls: "bg-amber-100 text-amber-800" },
};

export function Pulse({ color = "bg-emerald-500", ping = "bg-emerald-400" }) {
  return (
    <span className="relative flex h-2 w-2">
      <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${ping}`} />
      <span className={`relative inline-flex h-2 w-2 rounded-full ${color}`} />
    </span>
  );
}

export function PhaseChip({ s, phase, now }) {
  if (phase === "scheduled") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
        <Ico d={ICON.lock} className="h-3 w-3" />
        {s.startMs != null ? `Opens in ${countdown(s.startMs - now)}` : "Scheduled"}
      </span>
    );
  }
  if (phase === "live") {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
        <Pulse /> Live now
      </span>
    );
  }
  const p = PHASE_STYLE[phase] || { label: nice(phase), cls: "bg-slate-100 text-slate-600" };
  // the therapist never joined, so don't call it a "Patient no-show"
  const label = therapistMissed(s, phase) ? "Session missed" : p.label;
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${p.cls}`}>{label}</span>;
}

// Red warning: the session was marked "no_show" and the therapist didn't join, so no payment.
export function MissedWarning({ s, phase }) {
  if (!therapistMissed(s, phase)) return null;
  const amt = money(s.amount);
  return (
    <div role="alert" className="flex gap-3 rounded-2xl bg-rose-50 p-4 ring-1 ring-rose-200">
      <Ico d={ICON.alert} className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
      <div className="min-w-0">
        <p className="text-sm font-extrabold text-rose-900">You didn't join this session</p>
        <p className="mt-1 text-sm leading-relaxed text-rose-800">
          Because you did not join, this session was marked as missed
          {amt ? (
            <>
              {" "}
              and the amount <b>{amt}</b> will not be credited to you.
            </>
          ) : (
            <> and no payment will be credited to you.</>
          )}
        </p>
        <p className="mt-1 text-xs text-rose-700/80">Think this is a mistake? Please contact support.</p>
      </div>
    </div>
  );
}

function CopyButton({ value, label }) {
  const [done, setDone] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onCopy = async (e) => {
    e.stopPropagation();
    if (await copyText(String(value))) {
      setDone(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setDone(false), 1600);
    }
  };
  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={`Copy ${label}`}
      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition ${done ? "bg-emerald-100 text-emerald-700" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"}`}
    >
      <Ico d={done ? ICON.check : ICON.copy} className="h-3.5 w-3.5" />
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export function DetailRow({ label, value, copy, copyValue, mono }) {
  if (!has(value)) return null;
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <span className="shrink-0 text-sm text-slate-500">{label}</span>
      <div className="flex min-w-0 items-center gap-1">
        <span className={`break-all text-right text-sm text-slate-900 ${mono ? "font-mono text-[13px]" : "font-semibold"}`}>{value}</span>
        {copy && <CopyButton value={copyValue || value} label={label} />}
      </div>
    </div>
  );
}

export function DetailGroup({ title, children }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-extrabold text-slate-900">{title}</h3>
      <div className="divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200/80">{children}</div>
    </section>
  );
}

function Choice({ label, sub, active, disabled, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-full items-center gap-3 rounded-2xl p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-not-allowed ${
        disabled ? "bg-slate-50 opacity-60 ring-1 ring-slate-200" : active ? "bg-emerald-50 ring-2 ring-emerald-500" : "bg-white ring-1 ring-slate-200 hover:bg-slate-50"
      }`}
    >
      <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${disabled ? "bg-slate-200 text-slate-400" : active ? "bg-emerald-600 text-white" : "bg-slate-100 text-transparent"}`}>
        <Ico d={disabled ? ICON.lock : ICON.check} className="h-3 w-3" />
      </span>
      <span className="min-w-0">
        <span className={`block text-sm font-bold ${active ? "text-emerald-900" : "text-slate-800"}`}>{label}</span>
        <span className="block text-xs text-slate-500">{sub}</span>
      </span>
    </button>
  );
}

/* ---------------------------- status updater ---------------------------- */

export function StatusPanel({ s, phase, now, onSave }) {
  const [choice, setChoice] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // Final: once marked, it can't be changed
  if (!isOpenPhase(phase)) {
    return (
      <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-extrabold text-slate-900">Session status</p>
          <PhaseChip s={s} phase={phase} now={now} />
        </div>
        {s.note && <p className="mt-3 text-sm text-slate-600 [overflow-wrap:anywhere]">“{s.note}”</p>}
        {therapistMissed(s, phase) && (
          <div className="mt-3">
            <MissedWarning s={s} phase={phase} />
          </div>
        )}
        <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400">
          <Ico d={ICON.lock} className="h-3 w-3" />
          {phase === "disputed"
            ? "The patient raised a dispute. Reply in the dispute chat."
            : phase === "pending_approval"
            ? "Waiting for the patient to approve this session."
            : "This status is final and can't be changed."}
        </p>
      </div>
    );
  }

  const unlocked = phase === "live" || phase === "awaiting";
  const sinceStart = s.startMs != null ? now - s.startMs : 0;

  const options = [
    { value: "completed", label: "Session completed", sub: "The session took place", waitMin: 0 },
    { value: "no_show", label: "Patient didn't attend", sub: NO_SHOW_AFTER_MIN ? `Available ${NO_SHOW_AFTER_MIN} min after the start time` : "The patient did not join", waitMin: NO_SHOW_AFTER_MIN },
    { value: "cancelled", label: "Cancel session", sub: "You couldn't take this session", waitMin: 0 },
  ];

  const submit = async () => {
    if (!choice) return setErr("Choose how the session went.");
    if (choice === "cancelled" && !note.trim()) return setErr("Add a short reason for cancelling.");
    setBusy(true);
    setErr("");
    try {
      await onSave(s, choice, note.trim());
    } catch (e) {
      setErr(e?.message || "Couldn't update the status. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {!unlocked ? (
        <div className="flex items-center gap-4 rounded-2xl bg-slate-900 p-4 text-white">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/10">
            <Ico d={ICON.lock} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold">Locked until the session starts</p>
            <p className="text-xs text-slate-300">{s.startMs != null ? `Opens at ${fmtTime(s.startMs)} on ${fmtShortDay(s.date)}` : "Session time is missing"}</p>
          </div>
          {s.startMs != null && <p className="ml-auto text-lg font-extrabold tabular-nums">{countdown(s.startMs - now, true)}</p>}
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-100">
          <Ico d={ICON.check} className="h-4 w-4" />
          {phase === "live" ? "Session is live. You can update the status." : "This session has ended. Please update its status."}
        </div>
      )}

      <div className="space-y-2">
        {options.map((o) => {
          const waitMs = Math.max(0, o.waitMin * 60000 - sinceStart);
          const off = !unlocked || waitMs > 0;
          return (
            <Choice
              key={o.value}
              label={o.label}
              sub={unlocked && waitMs > 0 ? `Opens in ${countdown(waitMs, true)}` : o.sub}
              active={choice === o.value && !off}
              disabled={off}
              onClick={() => {
                setChoice(o.value);
                setErr("");
              }}
            />
          );
        })}
      </div>

      {unlocked && (
        <>
          <label className="block">
            <span className="text-xs font-semibold text-slate-500">
              Note {choice === "cancelled" ? <span className="text-red-500">*</span> : <span className="text-slate-400">(optional)</span>}
            </span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} placeholder="Anything worth remembering about this session" className={`${inputCls} mt-1.5 resize-y`} />
          </label>
          {err && (
            <p role="alert" className="flex items-center gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              <Ico d={ICON.alert} className="h-4 w-4 shrink-0" /> {err}
            </p>
          )}
          <button type="button" onClick={submit} disabled={busy || !choice} className={`${primaryBtn} w-full`}>
            {busy ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Saving…
              </>
            ) : (
              "Save status"
            )}
          </button>
          <p className="text-center text-xs text-slate-400">Once saved, the status can't be changed.</p>
        </>
      )}
    </div>
  );
}

/* ------------------------------ list pieces ------------------------------ */

function NextUp({ s, phase, now, onOpen }) {
  const live = phase === "live";
  return (
    <section className="rounded-3xl bg-[#00786f] p-6 text-white sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold ring-1 ring-white/25">
          {live ? <Pulse color="bg-white" ping="bg-white" /> : <Ico d={ICON.clock} className="h-3.5 w-3.5" />}
          {live ? "Live now" : "Next session"}
        </span>
        <span className="rounded-full bg-white px-3 py-1 text-xs font-extrabold tabular-nums text-emerald-800">
          {live ? `Ends in ${countdown(s.endMs - now, true)}` : `Starts in ${countdown(s.startMs - now, true)}`}
        </span>
      </div>
      <h2 className="mt-4 text-3xl font-extrabold tracking-tight">{s.patientName}</h2>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-emerald-50">
        <span className="inline-flex items-center gap-2">
          <Ico d={ICON.calendar} /> {fmtDay(s.date)}
        </span>
        <span className="inline-flex items-center gap-2">
          <Ico d={ICON.clock} /> {fmtTime(s.startMs)} - {fmtTime(s.endMs)}
        </span>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button onClick={onOpen} className={`${btnBase} bg-white text-emerald-800 hover:bg-emerald-50 focus-visible:ring-white/40`}>
          View details <Ico d={ICON.next} />
        </button>
        {!live && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-50/90">
            <Ico d={ICON.lock} className="h-3 w-3" /> Chat opens 3 min before {fmtTime(s.startMs)}
          </span>
        )}
      </div>
    </section>
  );
}

function SessionRow({ s, now, onOpen }) {
  const phase = phaseOf(s, now);
  const sub = [s.gender, s.sessionType && `${s.sessionType} session`, s.inPerson ? "In person" : s.modeLabel ? `${s.modeLabel} session` : "Video session"].filter(Boolean).join(" · ");
  const urgent = phase === "awaiting" || phase === "disputed";
  const missed = therapistMissed(s, phase);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group flex w-full items-center gap-4 rounded-2xl bg-white p-4 text-left ring-1 transition hover:bg-emerald-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
        urgent ? "ring-amber-300" : missed ? "ring-rose-200" : phase === "live" ? "ring-emerald-400" : "ring-slate-200/80 hover:ring-emerald-300"
      }`}
    >
      <div className="w-[88px] shrink-0 border-r border-slate-100 pr-4 text-center">
        <p className="text-base font-extrabold leading-tight tabular-nums text-slate-900">{s.startMs != null ? fmtTime(s.startMs) : "--"}</p>
        <p className="mt-0.5 text-xs text-slate-400">{s.duration ? `${s.duration} min` : ""}</p>
      </div>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">{initials(s.patientName)}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-extrabold text-slate-900">{s.patientName}</p>
        <p className="truncate text-sm text-slate-500">{sub}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <PhaseChip s={s} phase={phase} now={now} />
        <Ico d={ICON.next} className="hidden h-4 w-4 text-slate-300 transition group-hover:text-emerald-600 sm:block" />
      </div>
    </button>
  );
}

function Stat({ label, value, tone = "text-slate-900" }) {
  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/70">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-extrabold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

/* ------------------------------- section ------------------------------- */

export function AppointmentsSection({ enabled = true, onUnauthorized }) {
  const router = useRouter();
  const tick = useNow(1000);
  const [skew, setSkew] = useState(0); // server clock minus device clock, if the API sends server_time
  const now = tick + skew;

  const [allRows, setAllRows] = useState([]); // GET ?filter=all
  const [todayRows, setTodayRows] = useState([]); // GET ?filter=today
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("today");
  const [day, setDay] = useState(null);

  // open one booking on its own page
  const openBooking = useCallback((s) => router.push(bookingHref(s)), [router]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [all, today] = await Promise.all([fetchAppointments("all", onUnauthorized), fetchAppointments("today", onUnauthorized)]);
      if (all) {
        setAllRows(all.rows);
        if (all.skew != null) setSkew(all.skew);
      }
      if (today) setTodayRows(today.rows);
    } catch (e) {
      setError(e?.message || "Couldn't load your appointments.");
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  // ---- derived data (phases change as the clock moves)
  const withPhase = useMemo(() => allRows.map((r) => ({ s: r, phase: phaseOf(r, now) })), [allRows, now]);
  const todayWithPhase = useMemo(() => todayRows.map((r) => ({ s: r, phase: phaseOf(r, now) })), [todayRows, now]);
  const tabWithPhase = tab === "today" ? todayWithPhase : withPhase;

  const today = ymd(new Date(now));
  const tomorrow = ymd(new Date(now + 86400000));
  const dayName = (d) => (d === today ? "Today" : d === tomorrow ? "Tomorrow" : fmtLongDay(d));
  const dayChip = (d) => (d === today ? "Today" : d === tomorrow ? "Tomorrow" : fmtShortDay(d));

  const counts = useMemo(
    () => ({
      today: todayWithPhase.length,
      upcoming: withPhase.filter((x) => isOpenPhase(x.phase)).length,
      past: withPhase.filter((x) => !isOpenPhase(x.phase)).length,
      all: withPhase.length,
    }),
    [withPhase, todayWithPhase]
  );
  const awaiting = withPhase.filter((x) => x.phase === "awaiting").sort((a, b) => a.s.startMs - b.s.startMs);
  const disputes = withPhase.filter((x) => x.phase === "disputed");

  const stats = useMemo(
    () => ({
      today: todayWithPhase.filter((x) => x.phase !== "cancelled").length,
      week: withPhase.filter((x) => isOpenPhase(x.phase) && x.s.startMs != null && x.s.startMs >= now - 86400000 && x.s.startMs <= now + 7 * 86400000).length,
      awaiting: awaiting.length,
      completed: withPhase.filter((x) => x.phase === "completed").length,
    }),
    [withPhase, todayWithPhase, now, awaiting.length]
  );

  const nextUp = useMemo(() => {
    const live = withPhase.find((x) => x.phase === "live");
    if (live) return live;
    return withPhase.filter((x) => x.phase === "scheduled" && x.s.startMs != null).sort((a, b) => a.s.startMs - b.s.startMs)[0] || null;
  }, [withPhase]);

  const tabRows = useMemo(
    () =>
      tabWithPhase
        .filter((x) => (tab === "upcoming" ? isOpenPhase(x.phase) : tab === "past" ? !isOpenPhase(x.phase) : true))
        .sort((a, b) => (tab === "past" ? b.s.startMs - a.s.startMs : a.s.startMs - b.s.startMs)),
    [tabWithPhase, tab]
  );

  const days = useMemo(() => [...new Set(tabRows.map((x) => x.s.date))], [tabRows]);
  const activeDay = day && days.includes(day) ? day : null;
  const shown = activeDay ? tabRows.filter((x) => x.s.date === activeDay) : tabRows;

  const groups = useMemo(() => {
    const map = new Map();
    shown.forEach((x) => map.set(x.s.date, [...(map.get(x.s.date) || []), x]));
    return [...map.entries()];
  }, [shown]);

  const TABS = [
    { key: "today", label: "Today" },
    { key: "upcoming", label: "Upcoming" },
    { key: "past", label: "Past" },
    { key: "all", label: "All" },
  ];

  const emptyTitle = { today: "No sessions today", upcoming: "No upcoming sessions", past: "No past sessions yet", all: "No sessions yet" }[tab];
  const emptyText =
    tab === "past"
      ? "Completed, cancelled and missed sessions will be listed here."
      : tab === "today"
      ? "Sessions booked for today will show up here. Check the Upcoming tab for your next sessions."
      : "When a patient books and pays for a session, it will show up here, day by day.";

  if (loading && allRows.length === 0 && todayRows.length === 0) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-44 rounded-3xl bg-slate-200/70" />
        <div className="grid gap-4 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-3xl bg-slate-200/70" />
          ))}
        </div>
        <div className="h-64 rounded-3xl bg-slate-200/70" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <span className="flex items-center gap-2">
            <Ico d={ICON.alert} /> {error}
          </span>
          <button onClick={load} className="font-bold underline">
            Retry
          </button>
        </div>
      )}

      {awaiting.length > 0 && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200">
          <span className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <Ico d={ICON.alert} /> {awaiting.length === 1 ? "1 session is waiting for a status update" : `${awaiting.length} sessions are waiting for a status update`}
          </span>
          <button onClick={() => openBooking(awaiting[0].s)} className="rounded-full bg-amber-600 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-amber-700">
            Update now
          </button>
        </div>
      )}

      {disputes.length > 0 && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50 px-4 py-3 ring-1 ring-rose-200">
          <span className="flex items-center gap-2 text-sm font-bold text-rose-800">
            <Ico d={ICON.alert} /> {disputes.length === 1 ? "1 session has an open dispute" : `${disputes.length} sessions have open disputes`}
          </span>
          <button onClick={() => openBooking(disputes[0].s)} className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700">
            Open chat
          </button>
        </div>
      )}

      {nextUp && <NextUp s={nextUp.s} phase={nextUp.phase} now={now} onOpen={() => openBooking(nextUp.s)} />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Today" value={stats.today} />
        <Stat label="Next 7 days" value={stats.week} />
        <Stat label="Needs update" value={stats.awaiting} tone={stats.awaiting ? "text-amber-600" : "text-slate-900"} />
        <Stat label="Completed" value={stats.completed} tone="text-emerald-700" />
      </div>

      <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/70 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-slate-50 p-1 ring-1 ring-slate-200/70">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => {
                  setTab(t.key);
                  setDay(null);
                }}
                className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-bold transition ${tab === t.key ? "bg-white text-emerald-800 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800"}`}
              >
                {t.label} <span className="text-xs font-semibold text-slate-400">{counts[t.key]}</span>
              </button>
            ))}
          </div>
          <button onClick={load} disabled={loading} className={softBtn}>
            <Ico d={ICON.refresh} className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>

        {days.length > 1 && (
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setDay(null)}
              className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-bold transition ${!activeDay ? "bg-emerald-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}
            >
              All days
            </button>
            {days.map((d) => (
              <button
                key={d}
                onClick={() => setDay(d)}
                className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-bold transition ${activeDay === d ? "bg-emerald-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}
              >
                {dayChip(d)} <span className={activeDay === d ? "text-emerald-100" : "text-slate-400"}>{tabRows.filter((x) => x.s.date === d).length}</span>
              </button>
            ))}
          </div>
        )}

        <div className="mt-6 space-y-7">
          {groups.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 px-6 py-12 text-center ring-1 ring-slate-200/70">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-emerald-600 ring-1 ring-slate-200">
                <Ico d={ICON.calendar} className="h-6 w-6" />
              </span>
              <p className="mt-3 text-base font-extrabold text-slate-900">{emptyTitle}</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">{emptyText}</p>
              {tab === "today" && counts.upcoming > 0 && (
                <button onClick={() => setTab("upcoming")} className={`${softBtn} mt-4`}>
                  View {counts.upcoming} upcoming {counts.upcoming === 1 ? "session" : "sessions"}
                </button>
              )}
            </div>
          ) : (
            groups.map(([date, items]) => (
              <div key={date}>
                <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
                  <h3 className="text-lg font-extrabold tracking-tight text-slate-900">{dayName(date)}</h3>
                  <p className="text-xs font-medium text-slate-400">
                    {fmtDay(date)} · {items.length} {items.length === 1 ? "session" : "sessions"}
                  </p>
                </div>
                <div className="space-y-3">
                  {items.map(({ s }) => (
                    <SessionRow key={s.key} s={s} now={now} onOpen={() => openBooking(s)} />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export default AppointmentsSection;