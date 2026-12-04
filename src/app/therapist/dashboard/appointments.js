"use client";

// src/app/therapist/dashboard/appointments.js
// Appointments: the therapist's booked sessions, grouped day by day.
// - Click a session -> drawer with the patient, session and booking details (copy buttons included).
// - Status (Completed / Patient no-show / Cancelled) can only be set once the session start time
//   is reached. Before that everything stays locked and a live countdown is shown.
// - Data: GET  /therapist/booked-patients
//         POST /therapist/bookings/{id}/status   { status, note }

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";
const TOKEN_KEY = "therapist_token";
const LIST_PATH = "/therapist/booked-patients";
const statusPath = (id) => `/therapist/bookings/${id}/status`;

// Patient no-show is only allowed this many minutes AFTER the start time (patients can join late).
// Set to 0 to unlock it exactly at the start time like the other statuses.
const NO_SHOW_AFTER_MIN = 10;

const ICON = {
  clock: "M12 6v6l4 2M12 22a10 10 0 100-20 10 10 0 000 20z",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
  lock: "M7 11V7a5 5 0 0110 0v4M5 11h14v10H5z",
  check: "M5 13l4 4L19 7",
  close: "M6 6l12 12M18 6L6 18",
  phone: "M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8.1 9.9a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.8.7a2 2 0 011.7 2z",
  mail: "M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zM22 6l-10 7L2 6",
  video: "M3 7a2 2 0 012-2h9a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM16 10l5-3v10l-5-3",
  pin: "M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  refresh: "M3 12a9 9 0 019-9 9.8 9.8 0 016.7 2.8L21 8M21 3v5h-5M21 12a9 9 0 01-9 9 9.8 9.8 0 01-6.7-2.8L3 16M3 21v-5h5",
  next: "M9 18l6-6-6-6",
};

function Ico({ d, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60";
const primaryBtn = `${btnBase} bg-emerald-600 text-white shadow-[0_8px_20px_-8px_rgba(0,120,111,0.6)] hover:bg-emerald-700 focus-visible:ring-emerald-600/25`;
const softBtn = `${btnBase} bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 focus-visible:ring-slate-300/50`;
const inputCls =
  "w-full rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500";

/* ------------------------------ helpers ------------------------------ */

const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const has = (v) => v !== undefined && v !== null && v !== "";

const dateOnly = (v) => {
  if (!v) return "";
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}( |$)/.test(s)) return s.slice(0, 10);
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

const fmtTime = (ms) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const fmtDay = (date) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
const fmtShortDay = (date) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const fmtLongDay = (date) => new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });
const fmtStamp = (v) => {
  if (!v) return "";
  const d = new Date(String(v).replace(" ", "T"));
  return Number.isNaN(d.getTime())
    ? ""
    : `${d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
};
const money = (v) => {
  if (!has(v)) return "";
  const n = Number(v);
  return Number.isFinite(n) ? `₹${n.toLocaleString("en-IN")}` : String(v);
};
const initials = (name) => {
  const p = String(name || "?").trim().split(/\s+/);
  return `${p[0]?.[0] || "?"}${p.length > 1 ? p[p.length - 1][0] : ""}`.toUpperCase();
};
const fmtPhone = (p) => {
  const d = String(p || "").replace(/\D/g, "");
  return d.length === 12 && d.startsWith("91") ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : p;
};

const countdown = (ms, secs = false) => {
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

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

// TEMP: dummy data for UI testing. Set to false once the real API is connected.
const USE_DUMMY = true;

function makeDummy() {
  const base = Math.floor(Date.now() / 60000) * 60000;
  const inMin = (n) => base + n * 60000; // n minutes from now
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
    inPerson: false,
    link: "https://meet.google.com/demo-session",
    reference: `BKG-DEMO-${1000 + i}`,
    bookedAt: new Date(startMs - 3 * 86400000).toISOString(),
    amount: 3000,
    payment: "paid",
    patientNote: "",
    note: "",
    status: "scheduled",
    ...o,
    date: ymd(new Date(startMs)),
    startMs,
    endMs: startMs + duration * 60000,
    duration,
  });

  return [
    // live right now (started 15 min ago, so "No-show" is also unlocked)
    mk(1, inMin(-15), 60, { patientName: "Sanjay", gender: "Male", age: "26-35", phone: "918667642578", email: "sanjay@gmail.com", patientNote: "I feel anxious before work meetings and find it hard to sleep." }),
    // opens in 3 minutes: watch it unlock live
    mk(2, inMin(3), 45, { patientName: "Asha", gender: "Female", age: "18-25", phone: "919342456914", email: "asha@gmail.com" }),
    // ended 2 hours ago, status not updated yet (amber banner)
    mk(3, inMin(-180), 60, { patientName: "Gokul", gender: "Male", age: "36-50", phone: "917418888923", email: "gokul@gmail.com" }),
    // upcoming, locked
    mk(4, atDay(1, 15), 60, { patientName: "Priya Nair", gender: "Female", age: "26-35", phone: "919876543210", email: "priya@gmail.com", inPerson: true, link: "" }),
    mk(5, atDay(1, 18), 90, { patientName: "Karthik & Divya", gender: "Male", age: "26-35", phone: "919812345678", email: "karthik@gmail.com", sessionType: "Couple", amount: 4500, patientNote: "Facing communication issues after moving cities." }),
    mk(6, atDay(3, 11), 60, { patientName: "Meena Raj", gender: "Female", age: "51+", phone: "919845012345", email: "meena@gmail.com", sessionType: "Family" }),
    // past, already marked
    mk(7, atDay(-1, 10), 60, { patientName: "Vikram", gender: "Male", age: "26-35", phone: "919700011122", email: "vikram@gmail.com", status: "completed", note: "Good progress. Follow-up in two weeks." }),
    mk(8, atDay(-2, 16), 60, { patientName: "Lakshmi", gender: "Female", age: "36-50", phone: "919600099988", email: "lakshmi@gmail.com", status: "no_show" }),
    mk(9, atDay(-3, 12), 60, { patientName: "Arun", gender: "Male", age: "18-25", phone: "919500077766", email: "arun@gmail.com", status: "cancelled", note: "Had a personal emergency." }),
  ];
}

/* -------- API row -> one clean shape (tolerant of a few field names) -------- */

const pickList = (json) => {
  const d = json?.data;
  if (Array.isArray(d)) return d;
  for (const k of ["bookings", "patients", "booked_patients", "sessions", "upcoming"]) {
    if (Array.isArray(d?.[k])) return d[k];
    if (Array.isArray(json?.[k])) return json[k];
  }
  return [];
};

function normalize(r, i) {
  const p = r.patient || r.user || {};
  const date = dateOnly(r.session_date || r.booking_date || r.date || r.slot_date);
  const range = String(r.time_range || r.slot_time || r.session_time || r.time || r.time_slot || "");
  const found = range.match(/\d{1,2}:\d{2}(?::\d{2})?\s?(?:[AaPp][Mm])?/g) || [];

  const startMin = parseClock(r.start_time ?? found[0]);
  let endMin = parseClock(r.end_time ?? found[1]);
  const duration = Number(r.session_duration || r.duration || r.duration_minutes) || (startMin != null && endMin != null ? endMin - startMin : 60);
  if (endMin == null && startMin != null) endMin = startMin + duration;

  const startMs = date && startMin != null ? atMinutes(date, startMin) : null;
  const endMs = date && endMin != null ? atMinutes(date, endMin) : startMs;

  const raw = String(r.session_status || r.attendance_status || r.status || "").toLowerCase().replace(/[\s-]+/g, "_");
  const status = /complet/.test(raw) ? "completed" : /no_?show|not_?(attend|come)|missed/.test(raw) ? "no_show" : /cancel/.test(raw) ? "cancelled" : "scheduled";

  const mode = String(r.mode || r.session_mode || "");

  return {
    key: String(r.booking_id ?? r.id ?? i),
    id: r.booking_id ?? r.id,
    patientName: r.patient_name || p.name || r.name || "Patient",
    gender: r.gender || p.gender || "",
    age: r.age || p.age || r.age_group || "",
    phone: r.patient_phone || r.phone || p.phone || "",
    email: r.patient_email || r.email || p.email || "",
    sessionType: r.session_type || "",
    inPerson: /person/i.test(mode),
    link: r.meeting_link || r.video_link || r.join_url || "",
    reference: r.booking_reference || "",
    bookedAt: r.booked_at || r.created_at || "",
    amount: r.amount ?? r.fee ?? r.session_fee ?? "",
    payment: r.payment_status || "",
    patientNote: r.concern || r.patient_note || r.notes || "",
    note: r.status_note || r.therapist_note || "",
    date,
    startMs,
    endMs,
    duration,
    status,
  };
}

// scheduled -> live -> awaiting (needs a status) -> completed | no_show | cancelled
function phaseOf(s, now) {
  if (s.status !== "scheduled") return s.status;
  if (s.startMs == null || now < s.startMs) return "scheduled";
  if (now < s.endMs) return "live";
  return "awaiting";
}

const isOpenPhase = (p) => p === "scheduled" || p === "live" || p === "awaiting";

/* ------------------------------- pieces ------------------------------- */

const PHASE_STYLE = {
  completed: { label: "Completed", cls: "bg-emerald-100 text-emerald-800" },
  no_show: { label: "Patient no-show", cls: "bg-rose-100 text-rose-700" },
  cancelled: { label: "Cancelled", cls: "bg-slate-200 text-slate-600" },
  awaiting: { label: "Update status", cls: "bg-amber-100 text-amber-800" },
};

function Pulse({ color = "bg-emerald-500", ping = "bg-emerald-400" }) {
  return (
    <span className="relative flex h-2 w-2">
      <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${ping}`} />
      <span className={`relative inline-flex h-2 w-2 rounded-full ${color}`} />
    </span>
  );
}

function PhaseChip({ s, phase, now }) {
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
  const p = PHASE_STYLE[phase];
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${p.cls}`}>{p.label}</span>;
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

function DetailRow({ label, value, copy, copyValue, mono }) {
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

function DetailGroup({ title, children }) {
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

function StatusPanel({ s, phase, now, onSave }) {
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
        <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400">
          <Ico d={ICON.lock} className="h-3 w-3" /> This status is final and can't be changed.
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
            <p className="text-xs text-slate-300">
              {s.startMs != null ? `Opens at ${fmtTime(s.startMs)} on ${fmtShortDay(s.date)}` : "Session time is missing"}
            </p>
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

/* -------------------------------- drawer -------------------------------- */

function SessionDrawer({ s, now, onClose, onSave }) {
  const [on, setOn] = useState(false);
  const closeRef = useRef(null);
  const phase = phaseOf(s, now);

  const close = useCallback(() => {
    setOn(false);
    setTimeout(onClose, 200);
  }, [onClose]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      cancelAnimationFrame(id);
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [close]);

  const range = s.startMs != null ? `${fmtTime(s.startMs)} - ${fmtTime(s.endMs)}` : "Time not set";
  const live = phase === "live";

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Session details">
      <div onClick={close} className={`absolute inset-0 bg-slate-900/45 backdrop-blur-[2px] transition-opacity duration-200 ${on ? "opacity-100" : "opacity-0"}`} />
      <aside className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-2xl transition-transform duration-200 ${on ? "translate-x-0" : "translate-x-full"}`}>
        <div className="flex items-start gap-3 border-b border-slate-100 p-5">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-base font-bold text-emerald-800">{initials(s.patientName)}</span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-extrabold tracking-tight text-slate-900">{s.patientName}</h2>
            <div className="mt-1">
              <PhaseChip s={s} phase={phase} now={now} />
            </div>
          </div>
          <button ref={closeRef} onClick={close} aria-label="Close details" className="rounded-full p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800">
            <Ico d={ICON.close} className="h-[18px] w-[18px]" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* when */}
          <div className="rounded-2xl bg-[#e6f2f1] p-4">
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold text-slate-900">
              <span className="inline-flex items-center gap-2">
                <Ico d={ICON.calendar} className="h-4 w-4 text-emerald-700" /> {s.date ? fmtDay(s.date) : "Date not set"}
              </span>
              <span className="inline-flex items-center gap-2">
                <Ico d={ICON.clock} className="h-4 w-4 text-emerald-700" /> {range}
                {s.duration ? <span className="font-medium text-slate-500">· {s.duration} min</span> : null}
              </span>
            </div>

            {/* join: strict, only while the session is running */}
            {!s.inPerson && s.link && (
              <div className="mt-4">
                {live ? (
                  <a href={s.link} target="_blank" rel="noreferrer" className={`${primaryBtn} w-full`}>
                    <Ico d={ICON.video} /> Join session
                  </a>
                ) : (
                  <button disabled className={`${softBtn} w-full`}>
                    <Ico d={ICON.lock} /> {phase === "scheduled" && s.startMs != null ? `Join opens at ${fmtTime(s.startMs)}` : "Join closed"}
                  </button>
                )}
              </div>
            )}
          </div>

          <StatusPanel key={`${s.key}-${s.status}`} s={s} phase={phase} now={now} onSave={onSave} />

          <DetailGroup title="Patient">
            <DetailRow label="Name" value={s.patientName} />
            <DetailRow label="Gender" value={s.gender} />
            <DetailRow label="Age" value={s.age} />
            <DetailRow label="Phone" value={s.phone ? fmtPhone(s.phone) : ""} copy copyValue={s.phone} />
            <DetailRow label="Email" value={s.email} copy />
          </DetailGroup>

          <DetailGroup title="Session">
            <DetailRow label="Type" value={s.sessionType ? `${s.sessionType} session` : ""} />
            <DetailRow label="Mode" value={s.inPerson ? "In person" : "Video session"} />
            <DetailRow label="Duration" value={s.duration ? `${s.duration} minutes` : ""} />
          </DetailGroup>

          <DetailGroup title="Booking">
            <DetailRow label="Booking ID" value={s.reference} copy mono />
            <DetailRow label="Booked on" value={fmtStamp(s.bookedAt)} />
            <DetailRow label="Amount" value={money(s.amount)} />
            <DetailRow label="Payment" value={s.payment ? s.payment.charAt(0).toUpperCase() + s.payment.slice(1) : ""} />
          </DetailGroup>

          {s.patientNote && (
            <section>
              <h3 className="mb-2 text-sm font-extrabold text-slate-900">Patient's note</h3>
              <p className="rounded-2xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-600 ring-1 ring-slate-200/80 [overflow-wrap:anywhere]">{s.patientNote}</p>
            </section>
          )}
        </div>
      </aside>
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
            <Ico d={ICON.lock} className="h-3 w-3" /> Join and status unlock at {fmtTime(s.startMs)}
          </span>
        )}
      </div>
    </section>
  );
}

function SessionRow({ s, now, onOpen }) {
  const phase = phaseOf(s, now);
  const sub = [s.gender, s.sessionType && `${s.sessionType} session`, s.inPerson ? "In person" : "Video session"].filter(Boolean).join(" · ");
  const urgent = phase === "awaiting";
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group flex w-full items-center gap-4 rounded-2xl bg-white p-4 text-left ring-1 transition hover:bg-emerald-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
        urgent ? "ring-amber-300" : phase === "live" ? "ring-emerald-400" : "ring-slate-200/80 hover:ring-emerald-300"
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
  const tick = useNow(1000);
  const [skew, setSkew] = useState(0); // server clock minus device clock, if the API sends server_time
  const now = tick + skew;

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("upcoming");
  const [day, setDay] = useState(null);
  const [openKey, setOpenKey] = useState(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (USE_DUMMY) {
      setRows(makeDummy());
      setError("");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
      const res = await fetch(`${API}${LIST_PATH}`, { headers: { Accept: "application/json", Authorization: `Bearer ${token}` } });
      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }
      const text = await res.text();
      let json = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        json = {};
      }
      if (!res.ok || json.status === false) throw new Error(json.message || "Couldn't load your appointments.");
      setRows(pickList(json).map(normalize).filter((r) => r.date));
      if (json.server_time) {
        const t = new Date(String(json.server_time).replace(" ", "T")).getTime();
        if (!Number.isNaN(t)) setSkew(t - Date.now());
      }
    } catch (e) {
      setError(e?.message || "Couldn't load your appointments.");
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(id);
  }, [notice]);

  const saveStatus = useCallback(
    async (s, status, note) => {
      if (USE_DUMMY) {
        await new Promise((r) => setTimeout(r, 500));
        setRows((prev) => prev.map((r) => (r.key === s.key ? { ...r, status, note } : r)));
        setNotice(status === "completed" ? "Session marked as completed." : status === "no_show" ? "Marked as patient no-show." : "Session cancelled.");
        return;
      }
      const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
      const res = await fetch(`${API}${statusPath(s.id)}`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status, note: note || null }),
      });
      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }
      const text = await res.text();
      let json = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        json = {};
      }
      if (!res.ok || json.status === false) {
        const first = json.errors ? Object.values(json.errors)[0] : null;
        throw new Error((Array.isArray(first) ? first[0] : first) || json.message || "Couldn't update the status.");
      }
      setRows((prev) => prev.map((r) => (r.key === s.key ? { ...r, status, note } : r)));
      setNotice(status === "completed" ? "Session marked as completed." : status === "no_show" ? "Marked as patient no-show." : "Session cancelled.");
    },
    [onUnauthorized]
  );

  // ---- derived data (phases change as the clock moves)
  const withPhase = useMemo(() => rows.map((r) => ({ s: r, phase: phaseOf(r, now) })), [rows, now]);

  const today = ymd(new Date(now));
  const tomorrow = ymd(new Date(now + 86400000));
  const dayName = (d) => (d === today ? "Today" : d === tomorrow ? "Tomorrow" : fmtLongDay(d));
  const dayChip = (d) => (d === today ? "Today" : d === tomorrow ? "Tomorrow" : fmtShortDay(d));

  const counts = useMemo(
    () => ({
      upcoming: withPhase.filter((x) => isOpenPhase(x.phase)).length,
      past: withPhase.filter((x) => !isOpenPhase(x.phase)).length,
      all: withPhase.length,
    }),
    [withPhase]
  );
  const awaiting = withPhase.filter((x) => x.phase === "awaiting").sort((a, b) => a.s.startMs - b.s.startMs);

  const stats = useMemo(
    () => ({
      today: withPhase.filter((x) => x.s.date === today && x.phase !== "cancelled").length,
      week: withPhase.filter((x) => isOpenPhase(x.phase) && x.s.startMs != null && x.s.startMs >= now - 86400000 && x.s.startMs <= now + 7 * 86400000).length,
      awaiting: awaiting.length,
      completed: withPhase.filter((x) => x.phase === "completed").length,
    }),
    [withPhase, today, now, awaiting.length]
  );

  const nextUp = useMemo(() => {
    const live = withPhase.find((x) => x.phase === "live");
    if (live) return live;
    return withPhase.filter((x) => x.phase === "scheduled" && x.s.startMs != null).sort((a, b) => a.s.startMs - b.s.startMs)[0] || null;
  }, [withPhase]);

  const tabRows = useMemo(
    () =>
      withPhase
        .filter((x) => (tab === "upcoming" ? isOpenPhase(x.phase) : tab === "past" ? !isOpenPhase(x.phase) : true))
        .sort((a, b) => (tab === "past" ? b.s.startMs - a.s.startMs : a.s.startMs - b.s.startMs)),
    [withPhase, tab]
  );

  const days = useMemo(() => [...new Set(tabRows.map((x) => x.s.date))], [tabRows]);
  const activeDay = day && days.includes(day) ? day : null;
  const shown = activeDay ? tabRows.filter((x) => x.s.date === activeDay) : tabRows;

  const groups = useMemo(() => {
    const map = new Map();
    shown.forEach((x) => map.set(x.s.date, [...(map.get(x.s.date) || []), x]));
    return [...map.entries()];
  }, [shown]);

  const openSession = rows.find((r) => r.key === openKey) || null;

  const TABS = [
    { key: "upcoming", label: "Upcoming" },
    { key: "past", label: "Past" },
    { key: "all", label: "All" },
  ];

  if (loading && rows.length === 0) {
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

      {notice && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-100">
          <span className="flex items-center gap-2">
            <Ico d={ICON.check} /> {notice}
          </span>
          <button onClick={() => setNotice("")} aria-label="Dismiss" className="rounded-full p-1 hover:bg-emerald-100">
            <Ico d={ICON.close} className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {awaiting.length > 0 && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200">
          <span className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <Ico d={ICON.alert} /> {awaiting.length === 1 ? "1 session is waiting for a status update" : `${awaiting.length} sessions are waiting for a status update`}
          </span>
          <button onClick={() => setOpenKey(awaiting[0].s.key)} className="rounded-full bg-amber-600 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-amber-700">
            Update now
          </button>
        </div>
      )}

      {nextUp && <NextUp s={nextUp.s} phase={nextUp.phase} now={now} onOpen={() => setOpenKey(nextUp.s.key)} />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Today" value={stats.today} />
        <Stat label="Next 7 days" value={stats.week} />
        <Stat label="Needs update" value={stats.awaiting} tone={stats.awaiting ? "text-amber-600" : "text-slate-900"} />
        <Stat label="Completed" value={stats.completed} tone="text-emerald-700" />
      </div>

      <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/70 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex gap-1 rounded-full bg-slate-50 p-1 ring-1 ring-slate-200/70">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => {
                  setTab(t.key);
                  setDay(null);
                }}
                className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${tab === t.key ? "bg-white text-emerald-800 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800"}`}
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
              <p className="mt-3 text-base font-extrabold text-slate-900">{tab === "past" ? "No past sessions yet" : "No upcoming sessions"}</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                {tab === "past" ? "Completed, cancelled and missed sessions will be listed here." : "When a patient books and pays for a session, it will show up here, day by day."}
              </p>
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
                    <SessionRow key={s.key} s={s} now={now} onOpen={() => setOpenKey(s.key)} />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {openSession && <SessionDrawer s={openSession} now={now} onClose={() => setOpenKey(null)} onSave={saveStatus} />}
    </div>
  );
}

export default AppointmentsSection;