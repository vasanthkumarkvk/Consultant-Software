"use client";

// src/app/therapist/dashboard/page.js
// URL: /therapist/dashboard
// - Loads the therapist's profile from GET /therapist/profile and displays it.
//   That response also carries `booked_slots` (dates with a booking) and `reminder` (next session).
// - "Complete your profile" opens a 5-step form that saves each step to
//   POST /therapist/profile/step/{1..5}. Users can save, leave, and resume later.
// - Once all 5 steps are done, the "Sessions" tab unlocks and opens a 4-step
//   setup saved with POST /therapist/{id}/complete-session-details (marks the therapist Active).
// - Dates that already have a booking are locked in the availability step (can't be removed).
// - If an approved therapist (with sessions set up) is made inactive, a modal opens, every menu
//   item is disabled, and only the "Contact support" page stays available.
// - Layout: left navigation sidebar, centre content, right status sidebar.
// No token -> redirects to /therapist/login. Expired token (401) -> same.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { appFont as figtree } from "@/app/fonts";
import { useBookedPatients, BookedPatientsSection, RecentBookingsCard, UpcomingCard, ReminderCard, bookedSlotsToDates } from "./bookings";
import { EarningsSection } from "./earnings";
import { AppointmentsSection } from "./appointments";
import { ContactSection } from "./contact";
import DatePicker from "./DatePicker";


const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";
const FILE_BASE = API.replace(/\/api\/?$/, "") + "/storage/";
const PROFILE_PATH = "/therapist/profile";
const STEP_PATH = "/therapist/profile/step"; // + "/1" ... "/5"
const sessionPath = (id) => `/therapist/${id}/complete-session-details`; // POST JSON
const TOKEN_KEY = "therapist_token";
const USER_KEY = "therapist_user";

const ICON = {
  logout: "M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9",
  check: "M5 13l4 4L19 7",
  close: "M6 6l12 12M18 6L6 18",
  refresh: "M3 12a9 9 0 019-9 9.8 9.8 0 016.7 2.8L21 8M21 3v5h-5M21 12a9 9 0 01-9 9 9.8 9.8 0 01-6.7-2.8L3 16M3 21v-5h5",
  file: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M9 13h6M9 17h6",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z",
  upload: "M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12",
  back: "M15 18l-6-6 6-6",
  next: "M9 18l6-6-6-6",
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  user: "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
  wallet: "M3 7a2 2 0 012-2h14v4M3 7v10a2 2 0 002 2h16V9H5a2 2 0 01-2-2zM17 14h.01",
  chat: "M21 12a8 8 0 01-11.6 7.1L3 21l1.9-5.4A8 8 0 1121 12z",
  menu: "M4 6h16M4 12h16M4 18h16",
  clock: "M12 6v6l4 2M12 22a10 10 0 100-20 10 10 0 000 20z",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
  lock: "M7 11V7a5 5 0 0110 0v4M5 11h14v10H5z",
};

function Ico({ d, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/* ------------------------------ helpers ------------------------------ */

const listOf = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
const fileUrl = (p) => (p ? (/^https?:\/\//i.test(p) ? p : `${FILE_BASE}${p}`) : null);
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => new Date(`${s}T00:00:00`);
// API returns ISO timestamps (UTC); convert to the local calendar date as YYYY-MM-DD.
const dateOnly = (d) => {
  if (!d) return "";
  const s = String(d);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const x = new Date(s);
  return Number.isNaN(x.getTime()) ? "" : ymd(x);
};
const fmtDay = (s) => parseYmd(dateOnly(s)).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const money = (v) => {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  return Number.isFinite(n) ? `₹${n.toLocaleString("en-IN")}` : String(v);
};
const maskAccount = (v) => {
  if (!v) return "—";
  const s = String(v);
  return s.length <= 4 ? s : `${"•".repeat(Math.min(s.length - 4, 8))}${s.slice(-4)}`;
};
const initials = (name) => {
  const p = String(name || "?").trim().split(/\s+/);
  return `${p[0]?.[0] || "?"}${p.length > 1 ? p[p.length - 1][0] : ""}`.toUpperCase();
};

const STAGES = {
  pending: {
    label: "Setting up",
    title: "Finish setting up your profile",
    text: "Complete your profile so our team can review and approve it.",
    pill: "bg-amber-100 text-amber-800",
    card: "bg-amber-50/60",
  },
  profile_completed: {
    label: "Under review",
    title: "Your profile is under review",
    text: "Thanks for completing your profile. We'll let you know once it's approved.",
    pill: "bg-sky-100 text-sky-800",
    card: "bg-sky-50/60",
  },
  approved: {
    label: "Approved",
    title: "Your account is approved",
    text: "Your account has been approved by our team.",
    pill: "bg-emerald-100 text-emerald-800",
    card: "bg-emerald-50/60",
  },
};

const ID_TYPES = [
  { value: "aadhaar", label: "Aadhaar" },
  { value: "pan", label: "PAN card" },
  { value: "voter_id", label: "Voter ID" },
  { value: "driving_license", label: "Driving licence" },
  { value: "passport", label: "Passport" },
];
const idLabel = (v) => ID_TYPES.find((x) => x.value === v)?.label || v || "";
const payoutDone = (t) => !!(t.upi_id && t.qr_code && t.bank_name && t.account_holder_name && t.account_number && t.ifsc_code && t.branch);
const idDone = (t) => !!(t.id_proof_type && t.id_proof_front && t.id_proof_back);

const checklistOf = (t) => [
  { label: "Profile photo", ok: !!t.photo },
  { label: "About and specialty", ok: !!(t.about && t.specialty) },
  { label: "Languages and concerns", ok: listOf(t.languages).length > 0 && listOf(t.concerns).length > 0 },
  { label: "Session fee and hours", ok: !!t.session_fee && t.therapy_hours != null && t.therapy_hours !== "" && Number(t.therapy_hours) > 0 },
  { label: "Payout details", ok: payoutDone(t) },
  { label: "Audio introduction", ok: !!t.audio_intro },
  { label: "ID proof", ok: idDone(t) },
  { label: "Agreement accepted", ok: !!t.agreement_accepted },
];

/* Which of the 5 form steps already have data */
const stepDoneOf = (t) => [
  !!(t.name && t.specialty && t.phone && t.session_fee && String(t.about || "").trim().length >= 50 && Number(t.therapy_hours) > 0),
  listOf(t.affiliations).length > 0 && listOf(t.languages).length > 0,
  listOf(t.concerns).length > 0 && listOf(t.issues).length > 0,
  payoutDone(t),
  !!(t.photo && t.audio_intro && t.agreement_accepted && t.agreement_signature && idDone(t)),
];

/* Session setup (second set of details) */
const sessionDoneOf = (t) =>
  listOf(t.genders).length > 0 &&
  listOf(t.age_groups).length > 0 &&
  listOf(t.modes).length > 0 &&
  listOf(t.session_types).length > 0 &&
  listOf(t.available_days).length > 0 &&
  listOf(t.time_slots).length > 0 &&
  !!t.available_from &&
  !!t.available_to;

// Approved + sessions set up, but the account is not active -> admin has deactivated it.
// Everything except "Contact support" is locked. (New therapists are also "inactive" until they
// finish session setup, so sessionDoneOf(t) keeps them from being locked out of that setup.)
const isDeactivated = (t) =>
  String(t.onboarding_status || "").toLowerCase() === "approved" &&
  String(t.status || "").toLowerCase() !== "active" &&
  sessionDoneOf(t);

const STEPS = [
  { id: 1, title: "Basic info", sub: "About you and your fee" },
  { id: 2, title: "Professional", sub: "Qualifications and languages" },
  { id: 3, title: "Concerns", sub: "What you help with" },
  { id: 4, title: "Payout", sub: "Bank or UPI details" },
  { id: 5, title: "Finish", sub: "Photo, audio, ID and agreement" },
];

const SESSION_STEPS = [
  { id: 1, title: "Clients", sub: "Who you work with" },
  { id: 2, title: "Format", sub: "How sessions run" },
  { id: 3, title: "Dates", sub: "Your availability window" },
  { id: 4, title: "Time slots", sub: "Pick slots and confirm" },
];

const OPT = {
  genders: [
    { value: "Male", label: "Male" },
    { value: "Female", label: "Female" },
    { value: "Non-binary", label: "Non-binary" },
  ],
  age_groups: [
    { value: "13-17", label: "13 to 17", sub: "Teens" },
    { value: "18-25", label: "18 to 25", sub: "Young adults" },
    { value: "26-35", label: "26 to 35", sub: "Adults" },
    { value: "36-50", label: "36 to 50", sub: "Adults" },
    { value: "51+", label: "51 and above", sub: "Seniors" },
  ],
  modes: [
    { value: "Online", label: "Online", sub: "Video or audio call" },
    { value: "In-Person", label: "In person", sub: "At your clinic" },
  ],
  session_types: [
    { value: "Individual", label: "Individual", sub: "One to one" },
    { value: "Couple", label: "Couple", sub: "Two partners" },
    { value: "Family", label: "Family", sub: "Family members together" },
    { value: "Group", label: "Group", sub: "Small group sessions" },
  ],
  durations: [30, 45, 60, 90],
  time_slots: [
    { value: "Morning", label: "Morning", sub: "6 AM to 12 PM" },
    { value: "Afternoon", label: "Afternoon", sub: "12 PM to 5 PM" },
    { value: "Evening", label: "Evening", sub: "5 PM to 9 PM" },
  ],
};

const LANGUAGE_SUGGESTIONS = ["English", "Tamil", "Malayalam", "Hindi", "Telugu", "Kannada"];

const inputCls =
  "w-full rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500";
const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-70";
const primaryBtn = `${btnBase} bg-emerald-600 text-white shadow-[0_8px_20px_-8px_rgba(0,120,111,0.6)] hover:bg-emerald-700 focus-visible:ring-emerald-600/25`;
const softBtn = `${btnBase} bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 focus-visible:ring-slate-300/50`;

/* ------------------------------ pieces ------------------------------ */

function Avatar({ t, size = "h-20 w-20 text-2xl", radius = "rounded-[28px]" }) {
  const src = fileUrl(t.photo);
  if (src) return <img src={src} alt={t.name || ""} className={`${size} shrink-0 ${radius} object-cover`} />;
  return <span className={`grid ${size} shrink-0 place-items-center ${radius} bg-emerald-100 font-bold text-emerald-800`}>{initials(t.name)}</span>;
}

function Card({ title, children, className = "", action }) {
  return (
    <section className={`min-w-0 rounded-3xl bg-white p-6 ring-1 ring-slate-200/70 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-extrabold tracking-tight text-slate-900">{title}</h3>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Defs({ rows, cols = "grid-cols-2 sm:grid-cols-3" }) {
  return (
    <dl className={`grid gap-x-6 gap-y-4 ${cols}`}>
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs font-medium text-slate-400">{k}</dt>
          <dd className="mt-0.5 text-sm font-semibold text-slate-800 [overflow-wrap:anywhere]">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function Chips({ items, empty = "Not added" }) {
  const list = listOf(items);
  if (!list.length) return <span className="text-sm text-slate-400">{empty}</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map((x, i) => (
        <span key={`${x}-${i}`} className="max-w-full rounded-full bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 [overflow-wrap:anywhere]">
          {x}
        </span>
      ))}
    </div>
  );
}

function Skeleton() {
  return (
    <div className={`${figtree.className} min-h-screen bg-slate-50/60 p-8`}>
      <div className="mx-auto max-w-[1100px] animate-pulse space-y-4">
        <div className="h-9 w-64 rounded-xl bg-slate-200/70" />
        <div className="h-40 rounded-3xl bg-slate-200/70" />
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="h-28 rounded-3xl bg-slate-200/70" />
          <div className="h-28 rounded-3xl bg-slate-200/70" />
          <div className="h-28 rounded-3xl bg-slate-200/70" />
        </div>
        <div className="h-64 rounded-3xl bg-slate-200/70" />
      </div>
    </div>
  );
}

/* ------------------------------ modal + live widgets ------------------------------ */

function Modal({ onClose, label, children, maxW = "sm:max-w-lg" }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={label}>
      <style>{`
        @keyframes tmFade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes tmRise { from { opacity: 0; transform: translateY(24px) scale(.98) } to { opacity: 1; transform: none } }
      `}</style>
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" style={{ animation: "tmFade .2s ease-out" }} />
      <div
        className={`relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[32px] bg-white shadow-[0_30px_80px_-20px_rgba(15,23,42,0.45)] ring-1 ring-slate-200/60 sm:rounded-[32px] ${maxW}`}
        style={{ animation: "tmRise .28s cubic-bezier(.2,.8,.2,1)" }}
      >
        {children}
      </div>
    </div>
  );
}

function SessionPromptModal({ name, onStart, onClose }) {
  const items = [
    { t: "Choose who you work with", s: "Genders, age groups, modes and session types" },
    { t: "Pick your available dates", s: "Select the exact days and time slots" },
    { t: "Go live", s: "Patients can start booking you right away" },
  ];
  return (
    <Modal onClose={onClose} label="Set up your sessions">
      <div className="relative overflow-hidden bg-[#00786f] px-7 pb-8 pt-9 text-white">
        <button onClick={onClose} aria-label="Close" className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/25 transition hover:bg-white/25">
          <Ico d={ICON.close} />
        </button>
        <span className="relative grid h-14 w-14 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/30 backdrop-blur">
          <Ico d={ICON.calendar} className="h-7 w-7" />
        </span>
        <h2 className="relative mt-5 text-2xl font-extrabold tracking-tight">{name ? `Great work, ${name}!` : "Great work!"}</h2>
        <p className="relative mt-1.5 text-sm leading-relaxed text-emerald-50/90">Your profile is complete. One last step: set up your sessions so patients can book you.</p>
      </div>

      <div className="overflow-y-auto px-7 py-6">
        <ol className="space-y-4">
          {items.map((it, i) => (
            <li key={it.t} className="flex items-start gap-3.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-50 text-sm font-extrabold text-emerald-700 ring-1 ring-emerald-100">{i + 1}</span>
              <div className="min-w-0 pt-0.5">
                <p className="text-sm font-bold text-slate-900">{it.t}</p>
                <p className="text-xs text-slate-500">{it.s}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button onClick={onClose} className={softBtn}>
            Maybe later
          </button>
          <button onClick={onStart} className={primaryBtn}>
            Set up sessions <Ico d={ICON.next} />
          </button>
        </div>
        <p className="mt-4 text-center text-xs text-slate-400">Takes about 2 minutes</p>
      </div>
    </Modal>
  );
}

/* Shown when the admin has made the account inactive. */
function DeactivatedModal({ onContact, onClose }) {
  return (
    <Modal onClose={onClose} label="Account inactive">
      <div className="px-7 pb-7 pt-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
          <Ico d={ICON.lock} className="h-7 w-7" />
        </span>
        <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900">Your account is inactive</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          Dashboard features are disabled right now. Please contact our support team to get your account activated.
        </p>
        <button onClick={onContact} className={`${primaryBtn} mt-6 w-full`}>
          <Ico d={ICON.chat} /> Contact support
        </button>
      </div>
    </Modal>
  );
}

/* Live patients waiting for booking: shown at the top of the Sessions tab. */
/* ---------------------------- left sidebar ---------------------------- */

const NAV = [
  { key: "dashboard", label: "Dashboard", icon: ICON.home },
  { key: "profile", label: "My profile", icon: ICON.user },
  { key: "sessions", label: "Sessions", icon: ICON.calendar },
  { key: "appointments", label: "Appointments", icon: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2zM9 16l2 2 4-4", afterApproval: true },
  { key: "earnings", label: "Earnings", icon: ICON.wallet, afterApproval: true },
  { key: "contact", label: "Contact support", icon: ICON.chat },
];

function SidebarContent({ t, active, onNav, onLogout, sessionsUnlocked, sessionsDone, approved, upcoming, onUpcoming, deactivated }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-2 pt-1">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-emerald-600 text-lg font-extrabold text-white shadow-[0_8px_20px_-8px_rgba(0,120,111,0.7)]">+</span>
        <p className="text-lg font-extrabold tracking-tight text-slate-900">Therapist</p>
      </div>

      <p className="mt-8 px-3 text-xs font-semibold text-slate-400">Menu</p>
      <nav className="mt-2 space-y-1">
        {NAV.map((n) => {
          const isActive = n.key === active;
          const locked = n.key === "sessions" && !sessionsUnlocked;
          // Earnings opens only after the admin approves the profile
          const waitsForApproval = n.afterApproval && !approved;
          // Inactive account: everything except Contact support is disabled
          const blocked = deactivated && n.key !== "contact";
          const off = n.soon || locked || waitsForApproval || blocked;
          return (
            <button
              key={n.key}
              type="button"
              disabled={off}
              onClick={() => onNav(n.key)}
              aria-current={isActive ? "page" : undefined}
              className={`group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                isActive ? "bg-emerald-50 text-emerald-700" : off ? "cursor-not-allowed text-slate-400" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Ico d={n.icon} className="h-[18px] w-[18px] shrink-0" />
              <span className="flex-1">{n.label}</span>
              {n.soon && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-400">Soon</span>}
              {!blocked && n.key === "profile" && sessionsUnlocked && (
                <span title="Profile completed" className="grid h-5 w-5 place-items-center rounded-full bg-emerald-500 text-white shadow-[0_4px_10px_-4px_rgba(0,120,111,0.8)]">
                  <Ico d={ICON.check} className="h-3 w-3" />
                </span>
              )}
              {!blocked && n.key === "sessions" && sessionsUnlocked && !sessionsDone && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-extrabold text-amber-700 ring-1 ring-amber-200">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-amber-500" />
                  </span>
                  Set up
                </span>
              )}
              {!blocked && n.key === "sessions" && sessionsUnlocked && sessionsDone && (
                <span title="Sessions set up" className="grid h-5 w-5 place-items-center rounded-full bg-emerald-500 text-white shadow-[0_4px_10px_-4px_rgba(0,120,111,0.8)]">
                  <Ico d={ICON.check} className="h-3 w-3" />
                </span>
              )}
              {(locked || waitsForApproval || blocked) && (
                <span
                  title={blocked ? "Disabled while your account is inactive" : waitsForApproval ? "Opens after the admin approves your profile" : "Complete your profile first"}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-400"
                >
                  <Ico d={ICON.lock} className="h-2.5 w-2.5" /> Locked
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto space-y-2 pt-6">
        {approved && !deactivated && upcoming > 0 && <UpcomingCard count={upcoming} onClick={onUpcoming} />}
        <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/60">
          <Avatar t={t} size="h-10 w-10 text-sm" radius="rounded-full" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">{t.name || "Therapist"}</p>
            <p className="truncate text-xs text-slate-500">{t.email || "—"}</p>
          </div>
        </div>
        <button
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <Ico d={ICON.logout} /> Log out
        </button>
      </div>
    </div>
  );
}

/* ---------------------------- right sidebar ---------------------------- */

function Ring({ pct }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid h-24 w-24 shrink-0 place-items-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#e2e8f0" strokeWidth="9" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="#00786f"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * pct) / 100}
          className="transition-all duration-700"
        />
      </svg>
      <div className="text-center">
        <p className="text-xl font-extrabold tabular-nums text-slate-900">{pct}%</p>
      </div>
    </div>
  );
}

function RightPanel({ t, checks, pct, onContinue, editing }) {
  const status = String(t.onboarding_status || "pending").toLowerCase();
  const level = status === "approved" ? 3 : status === "profile_completed" ? 2 : 1;
  const nextUp = checks.find((c) => !c.ok);

  const timeline = [
    { label: "Profile setup", note: level > 1 ? "Completed" : "In progress" },
    { label: "Team review", note: level > 2 ? "Completed" : level === 2 ? "In progress, up to 24 hours" : "Waiting for your profile" },
    { label: "Approved", note: level === 3 ? fmtDate(t.admin_approved_at) : "You'll be notified" },
  ];

  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/70">
        <h3 className="text-sm font-extrabold text-slate-900">Profile strength</h3>
        <div className="mt-3 flex items-center gap-4">
          <Ring pct={pct} />
          <div className="min-w-0 text-sm">
            {nextUp ? (
              <>
                <p className="text-xs font-medium text-slate-400">Next up</p>
                <p className="font-bold text-slate-800">{nextUp.label}</p>
                {!editing && (
                  <button onClick={onContinue} className="mt-2 text-xs font-bold text-emerald-700 hover:underline">
                    Continue setup
                  </button>
                )}
              </>
            ) : (
              <>
                <p className="font-bold text-slate-800">All sections done</p>
                <p className="mt-0.5 text-xs text-slate-500">You can edit any of them anytime.</p>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/70">
        <h3 className="text-sm font-extrabold text-slate-900">Verification</h3>
        <ol className="mt-4">
          {timeline.map((s, i) => {
            const n = i + 1;
            const last = i === timeline.length - 1;
            // The final "Approved" step is finished (tick) as soon as the status is approved.
            const done = level > n || (last && level === 3);
            const current = !done && level === n;
            return (
              <li key={s.label} className="relative flex gap-3 pb-5 last:pb-0">
                {!last && <span className={`absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5 ${done ? "bg-emerald-400" : "bg-slate-200"}`} />}
                <span
                  className={`relative grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    done ? "bg-emerald-500 text-white" : current ? "bg-emerald-100 text-emerald-800 ring-4 ring-emerald-50" : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {done ? <Ico d={ICON.check} className="h-3.5 w-3.5" /> : n}
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className={`text-sm font-bold ${done || current ? "text-slate-800" : "text-slate-400"}`}>{s.label}</p>
                  <p className="text-xs text-slate-500">{s.note}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/70">
        <h3 className="text-sm font-extrabold text-slate-900">At a glance</h3>
        <dl className="mt-3 space-y-3 text-sm">
          {[
            ["Session fee", money(t.session_fee)],
            ["Therapy hours", t.therapy_hours != null && t.therapy_hours !== "" ? `${t.therapy_hours} hrs` : "—"],
            ["Registered", fmtDate(t.created_at)],
            ["Last updated", fmtDate(t.updated_at)],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">{k}</dt>
              <dd className="font-bold text-slate-800">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

/* ------------------------------ review banner ------------------------------ */

function ReviewBanner({ name }) {
  return (
    <section role="status" className="flex flex-wrap items-center gap-4 rounded-3xl bg-emerald-50 p-5 ring-1 ring-emerald-200/80 sm:gap-5 sm:p-6">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-emerald-600 ring-1 ring-emerald-200 sm:h-14 sm:w-14">
        <Ico d={ICON.shield} className="h-6 w-6 sm:h-7 sm:w-7" />
      </span>
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-2xl">
          {name ? `Thank you, ${name}. Your profile is in.` : "Your profile is in."}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-600 sm:text-base">
          Your details are verified and sent to our team. We'll get back to you within 24 hours.
        </p>
      </div>
      <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-emerald-700 ring-1 ring-emerald-200">
        <Ico d={ICON.clock} className="h-4 w-4" /> Reply within 24 hrs
      </span>
    </section>
  );
}

/* ------------------------- form building blocks ------------------------- */

function Field({ label, hint, error, children }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-slate-500">
        {label} <span className="text-red-500">*</span>
      </span>
      <div className="mt-1.5">{children}</div>
      {hint && !error && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  );
}

/* Add items one by one: type, press Enter (or "Add"). Click ✕ on a chip to remove. */
function TagInput({ label, hint, items, onChange, placeholder, suggestions = [], error }) {
  const [v, setV] = useState("");

  const add = (raw) => {
    const s = String(raw || "").trim();
    if (!s) return;
    if (!items.some((x) => x.toLowerCase() === s.toLowerCase())) onChange([...items, s]);
    setV("");
  };

  const remaining = suggestions.filter((s) => !items.some((x) => x.toLowerCase() === s.toLowerCase()));

  return (
    <div>
      <span className="text-xs font-semibold text-slate-500">
        {label} <span className="text-red-500">*</span>
      </span>
      {items.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {items.map((x, i) => (
            <span key={`${x}-${i}`} className="inline-flex max-w-full items-start gap-1.5 rounded-2xl bg-emerald-50 py-1.5 pl-3 pr-2 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-100">
              <span className="break-words">{x}</span>
              <button type="button" aria-label={`Remove ${x}`} onClick={() => onChange(items.filter((_, j) => j !== i))} className="mt-px shrink-0 rounded-full p-0.5 text-emerald-700 transition hover:bg-emerald-100">
                <Ico d={ICON.close} className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="mt-2 flex gap-2">
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(v);
            }
          }}
          onBlur={() => add(v)}
          placeholder={placeholder}
          className={inputCls}
        />
        <button type="button" onClick={() => add(v)} className={`${softBtn} shrink-0`}>
          Add
        </button>
      </div>
      {remaining.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {remaining.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-500 ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-slate-800">
              + {s}
            </button>
          ))}
        </div>
      )}
      {hint && !error && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
    </div>
  );
}

function FileField({ label, accept, file, onFile, existing, error, hint }) {
  const existingUrl = fileUrl(existing);
  return (
    <div>
      <span className="text-xs font-semibold text-slate-500">
        {label} <span className="text-red-500">*</span>
      </span>
      <div className="mt-1.5 flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
        <label className={`${softBtn} cursor-pointer`}>
          <Ico d={ICON.upload} /> {file || existing ? "Change file" : "Choose file"}
          <input type="file" accept={accept} className="sr-only" onChange={(e) => onFile(e.target.files?.[0] || null)} />
        </label>
        <span className="min-w-0 flex-1 truncate text-sm text-slate-600">
          {file ? file.name : existing ? (
            <a href={existingUrl} target="_blank" rel="noreferrer" className="font-semibold text-teal-700 hover:underline">
              Current file uploaded
            </a>
          ) : (
            <span className="text-slate-400">No file chosen</span>
          )}
        </span>
      </div>
      {hint && !error && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
      {error && <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
    </div>
  );
}

/* Selectable option card used by the session setup (multi or single select) */
function Choice({ label, sub, active, onClick, round }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`group relative flex w-full items-center gap-3 rounded-2xl p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
        active ? "bg-emerald-50 ring-2 ring-emerald-500" : "bg-white ring-1 ring-slate-200 hover:bg-slate-50 hover:ring-slate-300"
      }`}
    >
      <span
        className={`grid h-6 w-6 shrink-0 place-items-center ${round ? "rounded-full" : "rounded-lg"} transition ${
          active ? "bg-emerald-600 text-white" : "bg-slate-100 text-transparent group-hover:bg-slate-200"
        }`}
      >
        <Ico d={ICON.check} className="h-3.5 w-3.5" />
      </span>
      <span className="min-w-0">
        <span className={`block text-sm font-bold ${active ? "text-emerald-900" : "text-slate-800"}`}>{label}</span>
        {sub && <span className="block text-xs text-slate-500">{sub}</span>}
      </span>
    </button>
  );
}

function ChoiceGroup({ title, hint, error, children }) {
  return (
    <div>
      <p className="text-sm font-extrabold text-slate-900">
        {title} <span className="text-red-500">*</span>
      </p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
      <div className="mt-3">{children}</div>
      {error && <span className="mt-2 block text-xs font-medium text-red-600">{error}</span>}
    </div>
  );
}

/* --------------------------- 5-step profile form --------------------------- */

// After Next/Continue the page stays where it is. It only moves when the new step's heading is
// hidden above the screen (e.g. after a long step), and then just far enough to show that heading
// under the sticky top bar, never back to the top of the page.
function keepStepInView(el) {
  if (!el || typeof window === "undefined") return;
  requestAnimationFrame(() => {
    const bar = document.querySelector("header.sticky")?.getBoundingClientRect().height || 0;
    const top = el.getBoundingClientRect().top;
    if (top < bar + 8) window.scrollBy({ top: top - bar - 16, behavior: "smooth" });
  });
}

function ProfileWizard({ t, onClose, onSaved, onDone, onUnauthorized }) {
  const doneNow = stepDoneOf(t);
  const firstOpen = doneNow.findIndex((d) => !d);

  const [step, setStep] = useState(firstOpen === -1 ? 1 : firstOpen + 1);
  const stepTopRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState("");

  const [f, setF] = useState(() => ({
    name: t.name || "",
    specialty: t.specialty || "",
    phone: t.phone || "",
    session_fee: t.session_fee ?? "",
    therapy_hours: Number(t.therapy_hours) > 0 ? String(t.therapy_hours) : "",
    about: t.about || "",
    affiliations: listOf(t.affiliations),
    languages: listOf(t.languages),
    concerns: listOf(t.concerns),
    issues: listOf(t.issues),
    upi_id: t.upi_id || "",
    bank_name: t.bank_name || "",
    account_holder_name: t.account_holder_name || "",
    account_number: t.account_number || "",
    ifsc_code: t.ifsc_code || "",
    branch: t.branch || "",
    agreement_accepted: !!t.agreement_accepted,
    agreement_signature: t.agreement_signature || "",
    id_proof_type: t.id_proof_type || "",
  }));
  const [files, setFiles] = useState({ qr_code: null, photo: null, audio_intro: null, id_proof_front: null, id_proof_back: null });

  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const on = (k) => (e) => set(k)(e.target.value);
  const setFile = (k) => (file) => setFiles((p) => ({ ...p, [k]: file }));

  const doneCount = doneNow.filter(Boolean).length;
  const percent = Math.round((doneCount / STEPS.length) * 100);

  const validate = () => {
    const e = {};
    const req = (k, msg) => {
      if (!String(f[k] ?? "").trim()) e[k] = msg;
    };
    if (step === 1) {
      req("name", "Enter your name.");
      req("specialty", "Enter your specialty.");
      req("phone", "Enter your phone number.");
      req("session_fee", "Enter your session fee.");
      if (f.about.trim().length < 50) e.about = `Write at least 50 characters (${f.about.trim().length}/50).`;
      if (!(Number(f.therapy_hours) > 0)) e.therapy_hours = "Enter your therapy hours (more than 0).";
    }
    if (step === 2) {
      if (!f.affiliations.length) e.affiliations = "Add at least one qualification.";
      if (!f.languages.length) e.languages = "Add at least one language.";
    }
    if (step === 3) {
      if (!f.concerns.length) e.concerns = "Add at least one concern.";
      if (!f.issues.length) e.issues = "Add at least one issue.";
    }
    if (step === 4) {
      req("upi_id", "Enter your UPI ID.");
      req("bank_name", "Enter your bank name.");
      req("account_holder_name", "Enter the account holder name.");
      req("account_number", "Enter your account number.");
      req("ifsc_code", "Enter your IFSC code.");
      req("branch", "Enter your branch.");
      if (!t.qr_code && !files.qr_code) e.qr_code = "Please upload your payment QR code.";
    }
    if (step === 5) {
      if (!f.agreement_accepted) e.agreement_accepted = "You need to accept the agreement.";
      req("agreement_signature", "Type your full name as signature.");
      if (!t.photo && !files.photo) e.photo = "Please upload a profile photo.";
      if (!t.audio_intro && !files.audio_intro) e.audio_intro = "Please upload your audio introduction.";
      req("id_proof_type", "Choose an ID proof type.");
      if (!t.id_proof_front && !files.id_proof_front) e.id_proof_front = "Please upload the front of your ID.";
      if (!t.id_proof_back && !files.id_proof_back) e.id_proof_back = "Please upload the back of your ID.";
    }
    return e;
  };

  const save = async () => {
    const problems = validate();
    if (Object.keys(problems).length) {
      setErrors(problems);
      setBanner("Please fix the highlighted fields.");
      return;
    }

    setBusy(true);
    setErrors({});
    setBanner("");

    try {
      const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
      const headers = { Accept: "application/json", Authorization: `Bearer ${token}` };
      let body;

      if (step === 1) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify({
          name: f.name.trim(),
          specialty: f.specialty.trim(),
          phone: f.phone.trim(),
          session_fee: String(f.session_fee).trim(),
          about: f.about.trim(),
          therapy_hours: Number(f.therapy_hours),
        });
      } else if (step === 2) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify({ affiliations: f.affiliations, languages: f.languages });
      } else if (step === 3) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify({ concerns: f.concerns, issues: f.issues });
      } else if (step === 4) {
        const fd = new FormData(); // multipart: do NOT set Content-Type, the browser adds the boundary
        ["upi_id", "bank_name", "account_holder_name", "account_number", "ifsc_code", "branch"].forEach((k) => fd.append(k, String(f[k] ?? "").trim()));
        if (files.qr_code) fd.append("qr_code", files.qr_code);
        body = fd;
      } else {
        const fd = new FormData();
        fd.append("agreement_accepted", "1");
        fd.append("agreement_signature", f.agreement_signature.trim());
        if (files.photo) fd.append("photo", files.photo);
        if (files.audio_intro) fd.append("audio_intro", files.audio_intro);
        fd.append("id_proof_type", f.id_proof_type);
        if (files.id_proof_front) fd.append("id_proof_front", files.id_proof_front);
        if (files.id_proof_back) fd.append("id_proof_back", files.id_proof_back);
        body = fd;
      }

      const res = await fetch(`${API}${STEP_PATH}/${step}`, { method: "POST", headers, body });

      if (res.status === 401) {
        onUnauthorized();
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
        const mapped = {};
        Object.entries(json.errors || {}).forEach(([k, v]) => {
          mapped[k.split(".")[0]] = Array.isArray(v) ? v[0] : String(v);
        });
        setErrors(mapped);
        setBanner(json.message || `Couldn't save step ${step}. Try again.`);
        return;
      }

      onSaved(json.data);

      if (json.progress?.completed || step === STEPS.length) {
        onDone(json.message || "Profile completed! Waiting for admin approval.");
      } else {
        setStep((s) => s + 1);
        keepStepInView(stepTopRef.current);
      }
    } catch (err) {
      setBanner(err?.message || "Something went wrong. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const goTo = (n) => {
    if (busy) return;
    setErrors({});
    setBanner("");
    setStep(n);
  };

  const current = STEPS[step - 1];

  return (
    <section className="rounded-[32px] bg-white p-5 ring-1 ring-slate-200/70 sm:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Complete your profile</h2>
          <p className="mt-1 text-sm text-slate-500">Each step is saved as you go. You can leave and come back anytime.</p>
        </div>
        <button onClick={onClose} className={softBtn}>
          <Ico d={ICON.close} /> Close
        </button>
      </div>

      {/* Progress */}
      <div className="mt-5 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${Math.max(percent, 4)}%` }} />
        </div>
        <span className="text-xs font-bold tabular-nums text-slate-500">{percent}%</span>
      </div>

      {/* Stepper */}
      <ol className="mt-5 flex gap-2 overflow-x-auto pb-1">
        {STEPS.map((s, i) => {
          const isCurrent = s.id === step;
          const isDone = doneNow[i];
          return (
            <li key={s.id} className="min-w-fit flex-1">
              <button
                type="button"
                onClick={() => goTo(s.id)}
                aria-current={isCurrent ? "step" : undefined}
                className={`flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left transition ${isCurrent ? "bg-emerald-50 ring-1 ring-emerald-200" : "hover:bg-slate-50"}`}
              >
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${isDone ? "bg-emerald-500 text-white" : isCurrent ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"}`}>
                  {isDone ? <Ico d={ICON.check} className="h-3.5 w-3.5" /> : s.id}
                </span>
                <span className="hidden text-sm font-bold text-slate-700 sm:block">{s.title}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* Form */}
      <div ref={stepTopRef} className="mt-6 border-t border-slate-200/70 pt-6">
        <p className="text-xs font-semibold text-slate-400">
          Step {step} of {STEPS.length}
        </p>
        <h3 className="text-xl font-extrabold tracking-tight text-slate-900">{current.title}</h3>
        <p className="mb-5 text-sm text-slate-500">{current.sub}</p>

        {banner && (
          <p role="alert" className="mb-4 flex items-center gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            <Ico d={ICON.alert} className="h-4 w-4 shrink-0" /> {banner}
          </p>
        )}

        <div className="space-y-4">
          {step === 1 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name" error={errors.name}>
                  <input value={f.name} onChange={on("name")} placeholder="Your name" className={inputCls} />
                </Field>
                <Field label="Specialty" error={errors.specialty}>
                  <input value={f.specialty} onChange={on("specialty")} placeholder="e.g. Clinical Psychologist" className={inputCls} />
                </Field>
                <Field label="Phone" error={errors.phone}>
                  <input value={f.phone} onChange={on("phone")} inputMode="tel" placeholder="10-digit number" className={inputCls} />
                </Field>
                <Field label="Session fee" error={errors.session_fee} hint="Per session, e.g. ₹1000">
                  <input value={f.session_fee} onChange={on("session_fee")} placeholder="₹1000" className={inputCls} />
                </Field>
                <Field label="Therapy hours" error={errors.therapy_hours} hint="Hours you can offer">
                  <input value={f.therapy_hours} onChange={on("therapy_hours")} type="number" min="1" placeholder="e.g. 5" className={inputCls} />
                </Field>
              </div>
              <Field label="About you" error={errors.about} hint={`Minimum 50 characters (${f.about.trim().length}/50)`}>
                <textarea value={f.about} onChange={on("about")} rows={5} placeholder="Hi, I'm a Clinical Psychologist..." className={`${inputCls} resize-y`} />
              </Field>
            </>
          )}

          {step === 2 && (
            <>
              <TagInput label="Qualifications and affiliations" items={f.affiliations} onChange={set("affiliations")} placeholder="e.g. M.Sc Psychology, then press Enter" error={errors.affiliations} />
              <TagInput label="Languages" items={f.languages} onChange={set("languages")} placeholder="Type a language, then press Enter" suggestions={LANGUAGE_SUGGESTIONS} error={errors.languages} />
            </>
          )}

          {step === 3 && (
            <>
              <TagInput
                label="Concerns clients may describe"
                hint="Write each as a sentence, e.g. “I find it difficult to navigate relationship challenges.” Press Enter to add."
                items={f.concerns}
                onChange={set("concerns")}
                placeholder="Type a concern, then press Enter"
                error={errors.concerns}
              />
              <TagInput
                label="Issues you treat"
                hint="e.g. Anxiety Stress & Panic, Depression & Mood Concerns"
                items={f.issues}
                onChange={set("issues")}
                placeholder="Type an issue, then press Enter"
                error={errors.issues}
              />
            </>
          )}

          {step === 4 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="UPI ID" error={errors.upi_id}>
                  <input value={f.upi_id} onChange={on("upi_id")} placeholder="name@bank" className={inputCls} />
                </Field>
                <Field label="Bank name" error={errors.bank_name}>
                  <input value={f.bank_name} onChange={on("bank_name")} placeholder="e.g. HDFC Bank" className={inputCls} />
                </Field>
                <Field label="Account holder name" error={errors.account_holder_name}>
                  <input value={f.account_holder_name} onChange={on("account_holder_name")} className={inputCls} />
                </Field>
                <Field label="Account number" error={errors.account_number}>
                  <input value={f.account_number} onChange={on("account_number")} inputMode="numeric" className={inputCls} />
                </Field>
                <Field label="IFSC code" error={errors.ifsc_code}>
                  <input value={f.ifsc_code} onChange={(e) => set("ifsc_code")(e.target.value.toUpperCase())} placeholder="HDFC0001234" className={inputCls} />
                </Field>
                <Field label="Branch" error={errors.branch}>
                  <input value={f.branch} onChange={on("branch")} className={inputCls} />
                </Field>
              </div>
              <FileField label="Payment QR code" hint="Upload the QR image from your UPI app." accept="image/*" file={files.qr_code} onFile={setFile("qr_code")} existing={t.qr_code} error={errors.qr_code} />
            </>
          )}

          {step === 5 && (
            <>
              <FileField label="Profile photo" accept="image/*" file={files.photo} onFile={setFile("photo")} existing={t.photo} error={errors.photo} hint="A clear, friendly headshot works best." />
              <FileField label="Audio introduction" accept="audio/*" file={files.audio_intro} onFile={setFile("audio_intro")} existing={t.audio_intro} error={errors.audio_intro} hint="A short voice message introducing yourself." />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="ID proof type" error={errors.id_proof_type}>
                  <select value={f.id_proof_type} onChange={on("id_proof_type")} className={inputCls}>
                    <option value="">Select ID type</option>
                    {ID_TYPES.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <FileField label="ID proof front" accept="image/*" file={files.id_proof_front} onFile={setFile("id_proof_front")} existing={t.id_proof_front} error={errors.id_proof_front} hint={`${idLabel(f.id_proof_type) || "ID"} front image`} />
                <FileField label="ID proof back" accept="image/*" file={files.id_proof_back} onFile={setFile("id_proof_back")} existing={t.id_proof_back} error={errors.id_proof_back} hint={`${idLabel(f.id_proof_type) || "ID"} back image`} />
              </div>
              <Field label="Signature" error={errors.agreement_signature} hint="Type your full name to sign the agreement.">
                <input value={f.agreement_signature} onChange={on("agreement_signature")} placeholder="Your full name" className={inputCls} />
              </Field>
              <div>
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-600 ring-1 ring-slate-200">
                  <input type="checkbox" checked={f.agreement_accepted} onChange={(e) => set("agreement_accepted")(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-emerald-600" />
                  I have read and accept the therapist agreement, and confirm that the details I've provided are accurate.
                </label>
                {errors.agreement_accepted && <span className="mt-1 block text-xs font-medium text-red-600">{errors.agreement_accepted}</span>}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-5">
          <button type="button" onClick={() => goTo(step - 1)} disabled={step === 1 || busy} className={softBtn}>
            <Ico d={ICON.back} /> Back
          </button>
          <button type="button" onClick={save} disabled={busy} className={primaryBtn}>
            {busy ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Saving…
              </>
            ) : step === STEPS.length ? (
              "Submit for review"
            ) : (
              "Save and continue"
            )}
          </button>
        </div>
      </div>
    </section>
  );
}

/* --------------------------- session setup summary --------------------------- */

/* Session preferences, read-only view (Dashboard and Sessions tabs). */
const dayMonth = (s) => parseYmd(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const subOf = (group, value) => OPT[group]?.find((o) => String(o.value).toLowerCase() === String(value).toLowerCase());
const SUN = "M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 16a4 4 0 100-8 4 4 0 000 8z";
const VIDEO = "M3 7a2 2 0 012-2h9a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM16 10l5-3v10l-5-3";
const PIN = "M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z";
const PEOPLE = "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75";

function Fact({ icon, label, value, sub }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-[#f2f8f8] p-4 ring-1 ring-emerald-100">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-emerald-700 ring-1 ring-emerald-100">
        <Ico d={icon} className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="truncate text-base font-extrabold text-slate-900">{value}</p>
        {sub && <p className="truncate text-xs text-slate-500">{sub}</p>}
      </div>
    </div>
  );
}

function PrefBlock({ icon, title, children }) {
  return (
    <div className="rounded-2xl p-4 ring-1 ring-slate-200/80">
      <p className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
        <Ico d={icon} className="h-4 w-4 text-emerald-700" />
        {title}
      </p>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function PrefRow({ label, items, group }) {
  const list = listOf(items);
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-slate-500">{label}</p>
      {list.length === 0 ? (
        <p className="text-sm text-slate-400">Not set</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {list.map((v) => {
            const o = group ? subOf(group, v) : null;
            return (
              <span key={v} title={o?.sub || undefined} className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-100">
                {o?.label || v}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

// `locked` = dates that already have a booking (shown in amber with a "Booked" label)
function SessionSummary({ t, locked = [] }) {
  const today = dateOnly(new Date().toISOString());
  const days = [...new Set(listOf(t.available_days).map(dateOnly).filter(Boolean))].sort();
  const upcoming = days.filter((d) => d >= today);
  const from = t.available_from ? dateOnly(t.available_from) : "";
  const to = t.available_to ? dateOnly(t.available_to) : "";
  const span = from && to ? Math.round((parseYmd(to) - parseYmd(from)) / 86400000) + 1 : 0;
  const slots = listOf(t.time_slots).map((v) => subOf("time_slots", v));
  const modes = listOf(t.modes);

  return (
    <div className="space-y-5">
      {/* the three things a patient checks first */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Fact icon={ICON.clock} label="Session length" value={t.session_duration ? `${t.session_duration} minutes` : "Not set"} sub="Per booking" />
        <Fact
          icon={ICON.calendar}
          label="Taking bookings"
          value={from && to ? `${dayMonth(from)} – ${dayMonth(to)}` : "Not set"}
          sub={span ? `${fmtDay(from).split(",")[0]} to ${fmtDay(to).split(",")[0]} · ${span} days` : undefined}
        />
        <Fact
          icon={SUN}
          label="Time of day"
          value={slots.length ? slots.map((o, i) => o?.label || listOf(t.time_slots)[i]).join(", ") : "Not set"}
          sub={slots.length ? slots.map((o) => o?.sub).filter(Boolean).join(" · ") : undefined}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <PrefBlock icon={PEOPLE} title="Who you see">
          <PrefRow label="Clients" items={t.genders} group="genders" />
          <PrefRow label="Age groups" items={t.age_groups} />
        </PrefBlock>
        <PrefBlock icon={VIDEO} title="How you meet">
          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-500">Modes</p>
            {modes.length === 0 ? (
              <p className="text-sm text-slate-400">Not set</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {modes.map((m) => {
                  const o = subOf("modes", m);
                  return (
                    <span key={m} className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs ring-1 ring-emerald-100">
                      <Ico d={/person/i.test(m) ? PIN : VIDEO} className="h-4 w-4 text-emerald-700" />
                      <span>
                        <span className="block font-bold text-emerald-900">{o?.label || m}</span>
                        {o?.sub && <span className="block text-emerald-800/70">{o.sub}</span>}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
          <PrefRow label="Session types" items={t.session_types} group="session_types" />
        </PrefBlock>
      </div>

      {/* open dates */}
      <div className="rounded-2xl p-4 ring-1 ring-slate-200/80">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Ico d={ICON.calendar} className="h-4 w-4 text-emerald-700" />
            Open dates
          </p>
          <p className="text-xs text-slate-500">
            {upcoming.length} upcoming{days.length > upcoming.length ? ` · ${days.length - upcoming.length} past` : ""}
            {locked.length > 0 ? ` · ${locked.length} booked` : ""}
          </p>
        </div>
        {days.length === 0 ? (
          <p className="text-sm text-slate-500">No dates added yet. Patients can only book the dates you open.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {days.map((d) => {
              const past = d < today;
              const isLocked = locked.includes(d);
              const dt = parseYmd(d);
              return (
                <span
                  key={d}
                  title={isLocked ? "A patient has booked this date" : past ? "This date has passed" : undefined}
                  className={`flex w-16 flex-col items-center rounded-2xl py-2 ring-1 ${
                    isLocked ? "bg-amber-50 text-amber-900 ring-amber-300" : past ? "bg-slate-50 text-slate-400 ring-slate-200" : "bg-white text-slate-900 ring-emerald-200"
                  }`}
                >
                  <span className={`text-[11px] font-semibold ${isLocked ? "text-amber-700" : past ? "" : "text-emerald-700"}`}>{dt.toLocaleDateString("en-IN", { weekday: "short" })}</span>
                  <span className="text-xl font-extrabold leading-tight tabular-nums">{dt.getDate()}</span>
                  <span className="text-[11px] font-medium">{dt.toLocaleDateString("en-IN", { month: "short" })}</span>
                  {isLocked && (
                    <span className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700">
                      <Ico d={ICON.lock} className="h-2.5 w-2.5" /> Booked
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        )}
        {upcoming.length === 0 && days.length > 0 && (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 ring-1 ring-amber-100">
            All your open dates have passed. Use Edit to add new dates so patients can book you.
          </p>
        )}
      </div>
    </div>
  );
}

/* --------------------------- 4-step session setup --------------------------- */

// lockedDates = dates that already have a booking. They stay selected and can't be removed.
function SessionWizard({ t, lockedDates = [], onClose, onSaved, onDone, onUnauthorized }) {
  const [step, setStep] = useState(1);
  const stepTopRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState("");

  const locked = useMemo(() => [...new Set(lockedDates)].sort(), [lockedDates]);
  const firstLocked = locked[0];
  const lastLocked = locked[locked.length - 1];

  const [g, setG] = useState(() => ({
    genders: listOf(t.genders),
    age_groups: listOf(t.age_groups),
    modes: listOf(t.modes),
    session_types: listOf(t.session_types),
    session_duration: Number(t.session_duration) > 0 ? Number(t.session_duration) : 60,
    available_days: [...new Set([...listOf(t.available_days).map(dateOnly).filter(Boolean), ...lockedDates])].sort(),
    time_slots: listOf(t.time_slots),
    available_from: dateOnly(t.available_from),
    available_to: dateOnly(t.available_to),
  }));

  const toggle = (k, v) => setG((p) => ({ ...p, [k]: p[k].includes(v) ? p[k].filter((x) => x !== v) : [...p[k], v] }));
  const today = ymd(new Date());
  const toMin = [g.available_from || today, lastLocked].filter(Boolean).sort().pop();

  // Changing the window drops selected dates that fall outside it, except booked ones.
  const setRange = (k, v) =>
    setG((p) => {
      const n = { ...p, [k]: v };
      if (n.available_from && n.available_to) n.available_days = n.available_days.filter((d) => locked.includes(d) || (d >= n.available_from && d <= n.available_to));
      return n;
    });

  const validate = () => {
    const e = {};
    if (step === 1) {
      if (!g.genders.length) e.genders = "Choose at least one option.";
      if (!g.age_groups.length) e.age_groups = "Choose at least one age group.";
    }
    if (step === 2) {
      if (!g.modes.length) e.modes = "Choose at least one mode.";
      if (!g.session_types.length) e.session_types = "Choose at least one session type.";
    }
    if (step === 3) {
      if (!g.available_from) e.available_from = "Pick a start date.";
      if (!g.available_to) e.available_to = "Pick an end date.";
      if (g.available_from && g.available_to && g.available_to < g.available_from) e.available_to = "End date must be on or after the start date.";
      if (!e.available_from && !e.available_to && locked.some((d) => d < g.available_from || d > g.available_to)) {
        e.available_from = `Your window must include your booked dates (${dayMonth(firstLocked)} to ${dayMonth(lastLocked)}).`;
      }
      if (!e.available_from && !e.available_to && !g.available_days.length) e.available_days = "Select at least one date.";
    }
    if (step === 4) {
      if (!g.time_slots.length) e.time_slots = "Choose at least one time slot.";
    }
    return e;
  };

  const next = () => {
    const problems = validate();
    if (Object.keys(problems).length) {
      setErrors(problems);
      setBanner("Please complete this step to continue.");
      return;
    }
    setErrors({});
    setBanner("");
    setStep((s) => s + 1);
    keepStepInView(stepTopRef.current);
  };

  const back = () => {
    if (busy) return;
    setErrors({});
    setBanner("");
    setStep((s) => Math.max(1, s - 1));
    keepStepInView(stepTopRef.current);
  };

  const submit = async () => {
    const problems = validate();
    if (Object.keys(problems).length) {
      setErrors(problems);
      setBanner("Please fix the highlighted fields.");
      return;
    }
    setBusy(true);
    setErrors({});
    setBanner("");
    try {
      const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
      const res = await fetch(`${API}${sessionPath(t.id)}`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          genders: g.genders,
          modes: g.modes,
          age_groups: g.age_groups,
          session_types: g.session_types,
          time_slots: g.time_slots,
          // booked dates are always sent, so they can never be dropped
          available_days: [...new Set([...g.available_days, ...locked])].sort(),
          available_from: g.available_from,
          available_to: g.available_to,
          session_duration: Number(g.session_duration),
        }),
      });

      if (res.status === 401) {
        onUnauthorized();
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
        const mapped = {};
        Object.entries(json.errors || {}).forEach(([k, v]) => {
          mapped[k.split(".")[0]] = Array.isArray(v) ? v[0] : String(v);
        });
        setErrors(mapped);
        setBanner(json.message || "Couldn't save your session details. Try again.");
        return;
      }

      onSaved(json.data && typeof json.data === "object" ? json.data : g);
      onDone(json.message || "Session details completed. You're now Active and Live.");
    } catch (err) {
      setBanner(err?.message || "Something went wrong. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const current = SESSION_STEPS[step - 1];
  const percent = Math.round(((step - 1) / SESSION_STEPS.length) * 100);
  const last = step === SESSION_STEPS.length;

  return (
    <section className="overflow-hidden rounded-[32px] bg-white ring-1 ring-slate-200/70">
      {/* Gradient header */}
      <div className="bg-[#00786f] p-6 text-white sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-emerald-100">Sessions setup</p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight">Set up how you take sessions</h2>
            <p className="mt-1 max-w-lg text-sm text-emerald-50/90">Four quick steps so clients can find and book you at the right time.</p>
          </div>
          <button onClick={onClose} className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/30 transition hover:bg-white/25">
            <Ico d={ICON.close} /> Close
          </button>
        </div>

        {/* Stepper */}
        <ol className="mt-6 flex items-center">
          {SESSION_STEPS.map((s, i) => {
            const done = s.id < step;
            const isCurrent = s.id === step;
            return (
              <li key={s.id} className="flex flex-1 items-center last:flex-none">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-current={isCurrent ? "step" : undefined}
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold transition ${
                      done ? "bg-white text-emerald-700" : isCurrent ? "bg-white text-emerald-700 ring-4 ring-white/30" : "bg-white/15 text-white/80"
                    }`}
                  >
                    {done ? <Ico d={ICON.check} className="h-4 w-4" /> : s.id}
                  </span>
                  <span className={`hidden text-sm font-bold md:block ${isCurrent || done ? "text-white" : "text-white/60"}`}>{s.title}</span>
                </div>
                {i < SESSION_STEPS.length - 1 && <span className={`mx-3 h-0.5 flex-1 rounded-full ${done ? "bg-white" : "bg-white/20"}`} />}
              </li>
            );
          })}
        </ol>
      </div>

      <div ref={stepTopRef} className="p-5 sm:p-8">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-400">
              Step {step} of {SESSION_STEPS.length}
            </p>
            <h3 className="text-xl font-extrabold tracking-tight text-slate-900">{current.title}</h3>
            <p className="text-sm text-slate-500">{current.sub}</p>
          </div>
          <span className="text-xs font-bold tabular-nums text-slate-400">{percent}%</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${Math.max(percent, 4)}%` }} />
        </div>

        {banner && (
          <p role="alert" className="mt-5 flex items-center gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            <Ico d={ICON.alert} className="h-4 w-4 shrink-0" /> {banner}
          </p>
        )}

        <div className="mt-6 space-y-8">
          {step === 1 && (
            <>
              <ChoiceGroup title="Which genders do you work with?" hint="Pick all that apply." error={errors.genders}>
                <div className="grid gap-3 sm:grid-cols-3">
                  {OPT.genders.map((o) => (
                    <Choice key={o.value} label={o.label} active={g.genders.includes(o.value)} onClick={() => toggle("genders", o.value)} />
                  ))}
                </div>
              </ChoiceGroup>
              <ChoiceGroup title="Which age groups do you see?" hint="Pick all that apply." error={errors.age_groups}>
                <div className="grid gap-3 sm:grid-cols-2">
                  {OPT.age_groups.map((o) => (
                    <Choice key={o.value} label={o.label} sub={o.sub} active={g.age_groups.includes(o.value)} onClick={() => toggle("age_groups", o.value)} />
                  ))}
                </div>
              </ChoiceGroup>
            </>
          )}

          {step === 2 && (
            <>
              <ChoiceGroup title="How do you take sessions?" hint="Choose every mode you're comfortable with." error={errors.modes}>
                <div className="grid gap-3 sm:grid-cols-2">
                  {OPT.modes.map((o) => (
                    <Choice key={o.value} label={o.label} sub={o.sub} active={g.modes.includes(o.value)} onClick={() => toggle("modes", o.value)} />
                  ))}
                </div>
              </ChoiceGroup>
              <ChoiceGroup title="Which session types do you offer?" error={errors.session_types}>
                <div className="grid gap-3 sm:grid-cols-2">
                  {OPT.session_types.map((o) => (
                    <Choice key={o.value} label={o.label} sub={o.sub} active={g.session_types.includes(o.value)} onClick={() => toggle("session_types", o.value)} />
                  ))}
                </div>
              </ChoiceGroup>
              <ChoiceGroup title="Session duration" hint="Length of a single session.">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {OPT.durations.map((m) => (
                    <Choice key={m} round label={`${m} min`} active={Number(g.session_duration) === m} onClick={() => setG((p) => ({ ...p, session_duration: m }))} />
                  ))}
                </div>
              </ChoiceGroup>
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <p className="text-sm font-extrabold text-slate-900">Availability window</p>
                <p className="mt-0.5 text-xs text-slate-500">The date range clients can book you in.</p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Available from"
                    error={errors.available_from}
                    hint={firstLocked ? `Can't start after ${dayMonth(firstLocked)}, a patient has booked that date.` : undefined}
                  >
                    <input type="date" min={today} max={firstLocked || undefined} value={g.available_from} onChange={(e) => setRange("available_from", e.target.value)} className={inputCls} />
                  </Field>
                  <Field
                    label="Available to"
                    error={errors.available_to}
                    hint={lastLocked ? `Can't end before ${dayMonth(lastLocked)}, a patient has booked that date.` : undefined}
                  >
                    <input type="date" min={toMin} value={g.available_to} onChange={(e) => setRange("available_to", e.target.value)} className={inputCls} />
                  </Field>
                </div>
              </div>
              <ChoiceGroup title="Which dates are you available?" hint="Tap the exact days you can take sessions inside your window." error={errors.available_days}>
                <DatePicker from={g.available_from} to={g.available_to} selected={g.available_days} lockedDates={locked} onChange={(v) => setG((p) => ({ ...p, available_days: v }))} />
              </ChoiceGroup>
            </>
          )}

          {step === 4 && (
            <>
              <ChoiceGroup title="Preferred time slots" hint="Pick the parts of the day you can take sessions." error={errors.time_slots}>
                <div className="grid gap-3 sm:grid-cols-3">
                  {OPT.time_slots.map((o) => (
                    <Choice key={o.value} label={o.label} sub={o.sub} active={g.time_slots.includes(o.value)} onClick={() => toggle("time_slots", o.value)} />
                  ))}
                </div>
              </ChoiceGroup>

              <div className="rounded-3xl bg-slate-50 p-5 ring-1 ring-slate-200/70">
                <p className="text-sm font-extrabold text-slate-900">Review</p>
                <div className="mt-4">
                  <SessionSummary t={g} locked={locked} />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-5">
          <button type="button" onClick={back} disabled={step === 1 || busy} className={softBtn}>
            <Ico d={ICON.back} /> Back
          </button>
          {last ? (
            <button type="button" onClick={submit} disabled={busy} className={primaryBtn}>
              {busy ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Saving…
                </>
              ) : (
                <>
                  <Ico d={ICON.check} /> Save and go live
                </>
              )}
            </button>
          ) : (
            <button type="button" onClick={next} className={primaryBtn}>
              Continue <Ico d={ICON.next} />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------- page ------------------------------- */

export default function TherapistDashboard() {
  const router = useRouter();
  const [t, setT] = useState(null); // profile (starts from login data, replaced by API data)
  const [extra, setExtra] = useState({ booked_slots: {}, reminder: null }); // sent next to the profile by GET /therapist/profile
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState("dashboard"); // "dashboard" | "profile" | "sessions" | "appointments" | "earnings" | "contact"
  const [sessionEdit, setSessionEdit] = useState(false);
  const [notice, setNotice] = useState("");
  const [drawer, setDrawer] = useState(false);
  const autoOpened = useRef(false);
  const promptShown = useRef(false);
  const [prompt, setPrompt] = useState(false); // "set up sessions" modal
  const [deactModal, setDeactModal] = useState(false); // "account inactive" modal
  const deactShown = useRef(false);

  const editing = view === "profile";

  const clearSession = useCallback(() => {
    [localStorage, sessionStorage].forEach((s) => {
      s.removeItem(TOKEN_KEY);
      s.removeItem(USER_KEY);
    });
  }, []);

  const expire = useCallback(() => {
    clearSession();
    router.replace("/therapist/login");
  }, [clearSession, router]);

  const loadProfile = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
    if (!token) {
      router.replace("/therapist/login");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API}${PROFILE_PATH}`, {
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      });

      if (res.status === 401) {
        expire();
        return;
      }

      const text = await res.text();
      let json = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        json = {};
      }
      if (!res.ok || json.status === false) throw new Error(json.message || `Request failed with status ${res.status}`);

      const data = json.data?.therapist || json.data || null;
      setT(data);
      setExtra({ booked_slots: json.booked_slots || {}, reminder: json.reminder || null });

      // First visit with an unfinished profile -> open the form automatically (once).
      if (data && !autoOpened.current) {
        autoOpened.current = true;
        const status = String(data.onboarding_status || "pending").toLowerCase();
        if (status === "pending" && !stepDoneOf(data).every(Boolean)) setView("profile");
      }

      // Profile complete but sessions not set up yet -> suggest it once per page load.
      if (data && !promptShown.current && stepDoneOf(data).every(Boolean) && !sessionDoneOf(data)) {
        promptShown.current = true;
        setPrompt(true);
      }
    } catch (err) {
      setError(err.message || "Couldn't load your profile. Try again.");
    } finally {
      setLoading(false);
    }
  }, [router, expire]);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
    if (!token) {
      router.replace("/therapist/login");
      return;
    }
    // Show the data saved at login instantly, then replace it with the full profile.
    try {
      const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
      if (raw) setT(JSON.parse(raw));
    } catch {
      /* ignore */
    }
    loadProfile();
  }, [router, loadProfile]);

  // Close the mobile drawer on Escape.
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  const logout = () => {
    clearSession();
    router.replace("/therapist/login");
  };

  const checks = useMemo(() => (t ? checklistOf(t) : []), [t]);

  // Real bookings (GET /therapist/booked-patients), loaded once the admin has approved the profile.
  const approvedNow = String(t?.onboarding_status || "").toLowerCase() === "approved";
  const booked = useBookedPatients(approvedNow, expire);

  // Dates with a booking: from the bookings list AND from the profile's booked_slots.
  // These can't be removed in the availability editor.
  const lockedDates = useMemo(
    () => [...new Set([...booked.lockedDates, ...bookedSlotsToDates(extra.booked_slots)])].sort(),
    [booked.lockedDates, extra.booked_slots]
  );

  // Inactive account -> force the Contact page and show the modal once.
  useEffect(() => {
    if (!t || !isDeactivated(t)) return;
    if (view !== "contact") setView("contact");
    if (!deactShown.current) {
      deactShown.current = true;
      setDeactModal(true);
    }
  }, [t, view]);

  if (!t) {
    if (error) {
      return (
        <div className={`${figtree.className} grid min-h-screen place-items-center bg-slate-50/60 p-6 text-center`}>
          <div>
            <p className="text-base font-bold text-slate-900">{error}</p>
            <div className="mt-4 flex justify-center gap-3">
              <button onClick={loadProfile} className={softBtn}>
                Try again
              </button>
              <button onClick={logout} className={softBtn}>
                Log out
              </button>
            </div>
          </div>
        </div>
      );
    }
    return <Skeleton />;
  }

  const statusKey = String(t.onboarding_status || "pending").toLowerCase();
  const stage = STAGES[statusKey] || STAGES.pending;
  const isReview = statusKey === "profile_completed";
  const isApproved = statusKey === "approved";
  const isActive = String(t.status || "").toLowerCase() === "active";
  const firstName = String(t.name || "").trim().split(/\s+/)[0] || "there";
  const done = checks.filter((c) => c.ok).length;
  const pct = Math.round((done / checks.length) * 100);
  const qr = fileUrl(t.qr_code);
  const audio = fileUrl(t.audio_intro);
  const profileDone = stepDoneOf(t).every(Boolean);
  const sessionsDone = sessionDoneOf(t);
  const deactivated = isDeactivated(t);
  const showSessionWizard = view === "sessions" && (sessionEdit || !sessionsDone);

  const goTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  const openProfile = () => {
    if (deactivated) {
      setDeactModal(true);
      return;
    }
    setView("profile");
    setDrawer(false);
    goTop();
  };

  const openSessions = (edit = false) => {
    if (deactivated) {
      setDeactModal(true);
      return;
    }
    if (!profileDone) return;
    setSessionEdit(edit);
    setView("sessions");
    setDrawer(false);
    goTop();
  };

  // "View" on the live card goes to the Sessions tab (locked until the profile is complete).
  const openWaiting = () => {
    if (deactivated) {
      setDeactModal(true);
      return;
    }
    if (!profileDone) {
      setNotice("Complete your profile to open the Sessions tab.");
      setDrawer(false);
      goTop();
      return;
    }
    openSessions(false);
  };

  const startSessions = () => {
    setPrompt(false);
    openSessions(false);
  };

  const handleNav = (key) => {
    // Contact support is always available
    if (key === "contact") {
      setView("contact");
      setDrawer(false);
      goTop();
      return;
    }
    // Everything else is disabled while the account is inactive
    if (deactivated) {
      setDeactModal(true);
      setDrawer(false);
      return;
    }
    if (key === "profile") return openProfile();
    if (key === "sessions") return openSessions(false);
    if (key === "earnings" || key === "appointments") {
      if (!isApproved) {
        setNotice(key === "earnings" ? "Earnings opens once the admin approves your profile." : "Appointments open once the admin approves your profile.");
        setDrawer(false);
        goTop();
        return;
      }
      setView(key);
      setDrawer(false);
      goTop();
      return;
    }
    if (key === "dashboard") {
      if (view !== "dashboard") {
        setView("dashboard");
        loadProfile();
      }
      setDrawer(false);
      goTop();
    }
  };

  const activeNav = view;
  const topTitle = { profile: "My profile", sessions: "Sessions", earnings: "Earnings", appointments: "Appointments", contact: "Contact support" }[view] || "Dashboard";

  return (
    <div className={`${figtree.className} min-h-screen bg-slate-50/60 antialiased lg:flex`}>
      {/* Left sidebar (desktop) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200/70 bg-white p-4 lg:block">
        <SidebarContent t={t} active={activeNav} onNav={handleNav} onLogout={logout} sessionsUnlocked={profileDone} sessionsDone={sessionsDone} approved={isApproved} upcoming={booked.stats?.upcoming_sessions ?? 0} onUpcoming={openWaiting} deactivated={deactivated} />
      </aside>

      {/* Left sidebar (mobile drawer) */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button aria-label="Close menu" onClick={() => setDrawer(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85%] bg-white p-4 shadow-2xl">
            <SidebarContent t={t} active={activeNav} onNav={handleNav} onLogout={logout} sessionsUnlocked={profileDone} sessionsDone={sessionsDone} approved={isApproved} upcoming={booked.stats?.upcoming_sessions ?? 0} onUpcoming={openWaiting} deactivated={deactivated} />
          </div>
        </div>
      )}

      {prompt && !deactivated && <SessionPromptModal name={firstName !== "there" ? firstName : ""} onStart={startSessions} onClose={() => setPrompt(false)} />}
      {deactivated && deactModal && (
        <DeactivatedModal
          onContact={() => {
            setDeactModal(false);
            setView("contact");
            goTop();
          }}
          onClose={() => setDeactModal(false)}
        />
      )}

      {/* Centre + right */}
      <div className="min-w-0 flex-1">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur">
          <div className="flex items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <button onClick={() => setDrawer(true)} aria-label="Open menu" className="grid h-10 w-10 place-items-center rounded-full bg-white text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 lg:hidden">
                <Ico d={ICON.menu} />
              </button>
              <p className="text-base font-extrabold tracking-tight text-slate-900">{topTitle}</p>
            </div>
            <button
              onClick={loadProfile}
              disabled={loading}
              aria-label="Refresh"
              className="grid h-10 w-10 place-items-center rounded-full bg-white text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
            >
              <Ico d={ICON.refresh} className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </header>

        <div className="flex items-start gap-6 p-4 sm:p-6 lg:p-8">
          <main className="min-w-0 flex-1 space-y-6">
            {error && (
              <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                <span className="flex items-center gap-2">
                  <Ico d={ICON.alert} /> {error}
                </span>
                <button onClick={loadProfile} className="font-bold underline">
                  Retry
                </button>
              </div>
            )}

            {/* Big, bright banner once the profile is submitted */}
            {isReview && view === "dashboard" && <ReviewBanner name={firstName !== "there" ? firstName : ""} />}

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

            {/* Next session reminder (from the profile API) */}
            {view === "dashboard" && <ReminderCard reminder={extra.reminder} onClick={profileDone ? () => openSessions(false) : undefined} />}

            {/* Profile header */}
            {(view === "dashboard" || view === "profile") && (
              <section className={`rounded-3xl ${stage.card} p-6 ring-1 ring-slate-200/70 sm:p-7`}>
                <div className="flex flex-wrap items-center gap-5">
                  <Avatar t={t} />
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="text-sm font-medium text-slate-500">Hello, {firstName}</p>
                    <h1 className="truncate text-3xl font-extrabold tracking-tight text-slate-900">{t.name}</h1>
                    <p className="truncate text-sm text-slate-600">{t.specialty || "Specialty not added"}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${stage.pill}`}>{stage.label}</span>
                      <span className={`rounded-full px-3 py-1 text-xs font-bold ${isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{isActive ? "Active" : "Inactive"}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${Math.max(pct, 3)}%` }} />
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="max-w-xl text-sm leading-relaxed text-slate-600">{stage.text}</p>
                  {!editing && (
                    <button onClick={openProfile} className={primaryBtn}>
                      <Ico d={ICON.edit} /> {done < checks.length ? "Complete your profile" : "Edit profile"}
                    </button>
                  )}
                </div>
                {t.rejection_reason && <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">Rejection reason: {t.rejection_reason}</p>}
              </section>
            )}

            {view === "profile" ? (
              <ProfileWizard
                key={t.id}
                t={t}
                onClose={() => {
                  setView("dashboard");
                  loadProfile();
                }}
                onSaved={(data) => {
                  if (data && typeof data === "object") setT((prev) => ({ ...prev, ...data }));
                }}
                onDone={(message) => {
                  setNotice(message);
                  // Profile is complete -> suggest filling the session details in a modal.
                  setView("dashboard");
                  promptShown.current = true;
                  setPrompt(true);
                  goTop();
                  loadProfile();
                }}
                onUnauthorized={expire}
              />
            ) : view === "contact" ? (
              <ContactSection t={t} onUnauthorized={expire} />
            ) : view === "appointments" && isApproved ? (
              <AppointmentsSection enabled={approvedNow} onUnauthorized={expire} />
            ) : view === "earnings" && isApproved ? (
              <EarningsSection enabled={approvedNow} onUnauthorized={expire} />
            ) : view === "sessions" ? (
              <>
                {/* next session reminder + booking requests (only arrive after approval) */}
                <ReminderCard reminder={extra.reminder} />
                {isApproved && <BookedPatientsSection booked={booked} />}
                {showSessionWizard ? (
                  <SessionWizard
                    key={`${t.id}-${sessionEdit}`}
                    t={t}
                    lockedDates={lockedDates}
                    onClose={() => {
                      setSessionEdit(false);
                      setView("dashboard");
                    }}
                    onSaved={(data) => {
                      if (data && typeof data === "object") setT((prev) => ({ ...prev, ...data }));
                    }}
                    onDone={(message) => {
                      setNotice(message);
                      setSessionEdit(false);
                      goTop();
                      loadProfile();
                    }}
                    onUnauthorized={expire}
                  />
                ) : (
                  <Card
                    title="Session preferences"
                    action={
                      <button onClick={() => openSessions(true)} className={softBtn}>
                        <Ico d={ICON.edit} /> Edit
                      </button>
                    }
                  >
                    <SessionSummary t={t} locked={lockedDates} />
                  </Card>
                )}
              </>
            ) : (
              <>
                {profileDone && (
                  <section className="flex flex-wrap items-center gap-4 rounded-3xl bg-white p-5 ring-1 ring-slate-200/70">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                      <Ico d={ICON.calendar} className="h-6 w-6" />
                    </span>
                    <div className="min-w-0 flex-1 basis-56">
                      <h3 className="text-base font-extrabold tracking-tight text-slate-900">{sessionsDone ? "Session preferences are set" : "Set up your sessions"}</h3>
                      <p className="text-sm text-slate-500">{sessionsDone ? "Update your days, slots and formats anytime." : "Choose your clients, formats and availability so people can book you."}</p>
                    </div>
                    <button onClick={() => openSessions(sessionsDone)} className={primaryBtn}>
                      {sessionsDone ? "Edit sessions" : "Start setup"}
                    </button>
                  </section>
                )}

                {isApproved && <RecentBookingsCard booked={booked} onSeeAll={() => openSessions(false)} />}

                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Checklist */}
                  <Card title="Profile checklist">
                    <ul className="space-y-3">
                      {checks.map((c) => (
                        <li key={c.label} className="flex items-center gap-3 text-sm">
                          <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${c.ok ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                            <Ico d={c.ok ? ICON.check : ICON.close} className="h-3.5 w-3.5" />
                          </span>
                          <span className={c.ok ? "font-medium text-slate-700" : "font-semibold text-amber-700"}>{c.label}</span>
                        </li>
                      ))}
                    </ul>
                  </Card>

                  {/* Contact */}
                  <Card title="Contact">
                    <Defs
                      cols="grid-cols-1"
                      rows={[
                        ["Email", t.email],
                        ["Phone", t.phone],
                        ["Specialty", t.specialty],
                        ["Registered", fmtDate(t.created_at)],
                      ]}
                    />
                  </Card>
                </div>

                <Card title="About">
                  <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600 [overflow-wrap:anywhere]">{t.about || <span className="text-slate-400">Not added</span>}</p>
                </Card>

                <div className="grid gap-6 lg:grid-cols-2">
                  <Card title="Qualifications and affiliations">
                    <Chips items={t.affiliations} />
                  </Card>
                  <Card title="Languages">
                    <Chips items={t.languages} />
                  </Card>
                  <Card title="Concerns treated">
                    <Chips items={t.concerns} />
                  </Card>
                  <Card title="Issues">
                    <Chips items={t.issues} />
                  </Card>
                </div>

                {sessionsDone && (
                  <Card
                    title="Session preferences"
                    action={
                      <button onClick={() => openSessions(true)} className="text-xs font-bold text-emerald-700 hover:underline">
                        Edit
                      </button>
                    }
                  >
                    <SessionSummary t={t} locked={lockedDates} />
                  </Card>
                )}

                <Card title="Payout details">
                  <Defs
                    rows={[
                      ["UPI ID", t.upi_id],
                      ["Bank", t.bank_name],
                      ["Account holder", t.account_holder_name],
                      ["Account number", maskAccount(t.account_number)],
                      ["IFSC", t.ifsc_code],
                      ["Branch", t.branch],
                    ]}
                  />
                  {qr && (
                    <a href={qr} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:underline">
                      <Ico d={ICON.file} className="h-3.5 w-3.5" /> View payment QR code
                    </a>
                  )}
                </Card>

                <Card title="ID proof">
                  <Defs cols="sm:grid-cols-3" rows={[["Type", idLabel(t.id_proof_type)]]} />
                  <div className="mt-4 flex flex-wrap gap-4">
                    {[["Front", t.id_proof_front], ["Back", t.id_proof_back]].map(([k, v]) =>
                      v ? (
                        <a key={k} href={fileUrl(v)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:underline">
                          <Ico d={ICON.file} className="h-3.5 w-3.5" /> View {k.toLowerCase()} image
                        </a>
                      ) : (
                        <span key={k} className="text-xs text-slate-400">{k} image not added</span>
                      )
                    )}
                  </div>
                </Card>

                <Card title="Agreement and timeline">
                  <Defs
                    rows={[
                      ["Agreement", t.agreement_accepted ? "Accepted" : "Not accepted"],
                      ["Accepted on", fmtDate(t.agreement_accepted_at)],
                      ["Profile completed", fmtDate(t.profile_completed_at)],
                      ["Approved on", fmtDate(t.admin_approved_at)],
                      ["Registered", fmtDate(t.created_at)],
                      ["Last updated", fmtDate(t.updated_at)],
                    ]}
                  />
                  {audio && <audio controls src={audio} className="mt-4 w-full" />}
                </Card>
              </>
            )}

            {/* Right panel, stacked under the content on smaller screens */}
            <div className="xl:hidden">
              <RightPanel t={t} checks={checks} pct={pct} onContinue={openProfile} editing={editing} />
            </div>
          </main>

          {/* Right sidebar (wide screens) */}
          <aside className="sticky top-[88px] hidden w-[300px] shrink-0 xl:block">
            <RightPanel t={t} checks={checks} pct={pct} onContinue={openProfile} editing={editing} />
          </aside>
        </div>
      </div>
    </div>
  );
}