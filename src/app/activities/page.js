"use client";

// src/app/activities/page.js
// URL: /activities  ("Activities" in the menu, for patients after the OTP login)
// Everything the patient has done: completed sessions, upcoming sessions, cancelled ones,
// and DRAFTS (bookings they filled in but didn't pay for yet).
// Every booking shows its reference (BKG-...) in bold with a Copy button.
// Click a booking to open the details popup. Upcoming bookings can be CANCELLED from there
// (or straight from the list): pick a reason -> confirm -> done.
//
// Data:
//   GET  {API}/patient/activities                -> header, stats, next_session, this_month, profile, activities[]
//   GET  {API}/patient/booking/draft             -> the latest unpaid booking (shown under Drafts)
//   POST {API}/patient/bookings/{id}/cancel      -> { reason, note }  (see cancelPath below)
//   + drafts saved in this browser by the booking popup (src/lib/bookingDrafts.js)

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/components/layout/DockNav";
import { Avatar, ProfileEditor } from "@/components/layout/PatientProfile";
import { listDrafts, onDraftsChange, dismissDraft, draftFromServer, mergeDrafts, STEP_LABELS } from "@/lib/bookingDrafts";

/* ------------------------------ config ------------------------------ */

const ACTIVITIES_PATH = "/patient/activities";
const DRAFT_PATH = "/patient/booking/draft";
const cancelPath = (id) => `/patient/bookings/${id}/cancel`;

// A booking can be cancelled until this many hours before it starts (0 = until the session starts).
// The backend must enforce the same rule: this only decides whether the button is shown.
const CANCEL_CUTOFF_HOURS = 0;

// TEMP: set to true to try the cancel screens before the backend route exists (nothing is sent).
const SIMULATE_CANCEL = false;

const CANCEL_REASONS = [
  "I have a schedule conflict",
  "I booked by mistake",
  "I want a different date or time",
  "I found another therapist",
  "Health or personal reasons",
  "Other",
];

const I = {
  check: "M5 13l4 4L19 7",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2",
  video: "M3 7a2 2 0 012-2h9a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM16 10l5-3v10l-5-3",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  pin: "M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z",
  close: "M6 6l12 12M18 6L6 18",
  arrow: "M5 12h14M13 6l6 6-6 6",
  next: "M9 6l6 6-6 6",
  back: "M15 6l-6 6 6 6",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  refresh: "M3 12a9 9 0 019-9 9.8 9.8 0 016.7 2.8L21 8M21 3v5h-5M21 12a9 9 0 01-9 9 9.8 9.8 0 01-6.7-2.8L3 16M3 21v-5h5",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4 12.5-12.5z",
  heart: "M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  user: "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z",
  card: "M3 6a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6zM3 10h18",
  help: "M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1-1.5 2M12 17h.01",
  ban: "M12 21a9 9 0 100-18 9 9 0 000 18zM5.6 5.6l12.8 12.8",
};

/* ------------------------------ helpers ------------------------------ */

const asDate = (s) => new Date(`${s}T00:00:00`);
const longDate = (s) => (s ? asDate(s).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }) : "—");
const rupees = (v) => {
  if (v === null || v === undefined || v === "") return "";
  const s = String(v).trim();
  return s.startsWith("₹") ? s : `₹${s}`;
};
const cap = (s) => String(s || "").replace(/^\w/, (c) => c.toUpperCase());
const modeIcon = (mode) => (/person/i.test(mode) ? I.pin : /audio|call|phone/i.test(mode) ? I.phone : I.video);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// "Today" / "Tomorrow" / "In 3 days" / "2 days ago" from a YYYY-MM-DD date
function whenText(dateRaw) {
  if (!dateRaw) return "";
  const a = new Date();
  a.setHours(0, 0, 0, 0);
  const n = Math.round((asDate(dateRaw) - a) / 86400000);
  if (Number.isNaN(n)) return "";
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n > 1 ? `In ${n} days` : n === -1 ? "Yesterday" : `${-n} days ago`;
}

// "Upcoming" / "Completed" / "Cancelled" (from status_badge) -> the key used for filters and colours
function statusKey(badge) {
  const s = String(badge || "").toLowerCase();
  if (/complete|done|attended/.test(s)) return "completed";
  if (/cancel|refund|reject|no.?show/.test(s)) return "cancelled";
  if (/upcoming|confirm|booked|scheduled/.test(s)) return "upcoming";
  return "other";
}

// The reference to show: BKG-20261203-XYRV, or #18 if the API didn't send one
const refOf = (a) => {
  const code = a?.booking_reference || a?.booking_ref || a?.reference;
  if (code) return String(code);
  return a?.booking_id != null ? `#${a.booking_id}` : "";
};

// One row of data.activities -> what the list and the popup show
function fromApi(a, i) {
  return {
    id: a.booking_id ?? `row-${i}`,
    bookingId: a.booking_id,
    ref: refOf(a),
    date: a.date_raw || "",
    day: a.date_day || "",
    num: a.date_num || "",
    month: a.date_month || "",
    monthYear: a.month_year || "Undated",
    dateText: a.formatted_date || longDate(a.date_raw),
    when: whenText(a.date_raw),
    time: a.time_slot || "",
    duration: a.duration_text || "",
    status: statusKey(a.status_badge),
    statusLabel: a.status_badge || "",
    verb: a.status_text || "Session with",
    // next_session sends "Dr. Vasanth K" but activities[] sends "Vasanth K": show both the same way
    therapist: a.therapist_name ? (/^dr\.?\s/i.test(a.therapist_name) ? a.therapist_name : `Dr. ${a.therapist_name}`) : "Your therapist",
    specialty: a.therapist_specialty || "",
    mode: a.mode || "",
    sessionType: a.session_type || "",
    amount: a.amount,
    payStatus: String(a.payment_status || "").toLowerCase(),
    paid: String(a.payment_status || "").toLowerCase() === "paid",
  };
}

// When does the session start? Reads the first clock time of "11:00 AM - 12:00 PM".
// No readable time -> treated as the end of that day, so the patient isn't blocked by mistake.
function startOf(a) {
  if (!a.date) return null;
  let mins = 23 * 60 + 59;
  const m = String(a.time || "").match(/(\d{1,2})(?::(\d{2}))?\s*([AaPp][Mm])?/);
  if (m && (m[2] || m[3])) {
    let h = Number(m[1]);
    const ap = m[3]?.toLowerCase();
    if (ap === "pm" && h < 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    mins = h * 60 + Number(m[2] || 0);
  }
  const d = asDate(a.date);
  d.setMinutes(mins);
  return d.getTime();
}

// Can this booking be cancelled right now? { can, why } (why = message shown when it can't)
function cancelState(a) {
  if (a.status !== "upcoming" || a.bookingId == null) return { can: false, why: "" };
  const start = startOf(a);
  if (start == null || Date.now() < start - CANCEL_CUTOFF_HOURS * 3600000) return { can: true, why: "" };
  return {
    can: false,
    why:
      CANCEL_CUTOFF_HOURS > 0
        ? `Sessions can only be cancelled up to ${CANCEL_CUTOFF_HOURS} hour${CANCEL_CUTOFF_HOURS > 1 ? "s" : ""} before they start.`
        : "This session has already started, so it can't be cancelled online.",
  };
}

const STATUS = {
  completed: { pill: "bg-emerald-50 text-emerald-700 ring-emerald-100", dot: "bg-emerald-500" },
  upcoming: { pill: "bg-sky-50 text-sky-700 ring-sky-100", dot: "bg-sky-500" },
  cancelled: { pill: "bg-rose-50 text-rose-700 ring-rose-100", dot: "bg-rose-400" },
  other: { pill: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
};

const FILTERS = [
  { id: "all", label: "All" },
  { id: "upcoming", label: "Upcoming" },
  { id: "completed", label: "Completed" },
  { id: "drafts", label: "Drafts" },
  { id: "cancelled", label: "Cancelled" },
];

const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(m) || m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr${h > 1 ? "s" : ""} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d > 1 ? "s" : ""} ago`;
};

// Copies text to the clipboard (falls back to a hidden textarea when the clipboard API is blocked)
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

/* ------------------------------ small pieces ------------------------------ */

// Bold booking reference + Copy button. `light` is for dark (teal / rose) backgrounds.
// Clicking Copy never opens the popup behind it.
function RefChip({ code, light = false, size = "sm" }) {
  const [done, setDone] = useState(false);
  const value = String(code || "").trim();
  if (!value) return null;

  const onCopy = async (ev) => {
    ev.stopPropagation();
    ev.preventDefault();
    if (await copyText(value)) {
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    }
  };

  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-2">
      <span className={`break-all font-mono font-extrabold tracking-wide ${size === "lg" ? "text-lg" : "text-[13px]"} ${light ? "text-white" : "text-slate-900"}`}>{value}</span>
      <button
        type="button"
        onClick={onCopy}
        aria-label={done ? "Copied" : `Copy booking reference ${value}`}
        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 transition ${
          done
            ? light
              ? "bg-white text-teal-800 ring-white"
              : "bg-emerald-50 text-emerald-700 ring-emerald-200"
            : light
            ? "text-white ring-white/50 hover:bg-white/15"
            : "text-teal-700 ring-teal-200 hover:bg-teal-50"
        }`}
      >
        <Icon d={done ? I.check : I.copy} className="h-3 w-3" />
        {done ? "Copied" : "Copy"}
      </button>
    </span>
  );
}

function StatusPill({ a }) {
  const st = STATUS[a.status] || STATUS.other;
  if (!a.statusLabel) return null;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${st.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
      {a.statusLabel}
    </span>
  );
}

function Card({ title, action, children, className = "" }) {
  return (
    <section className={`min-w-0 rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="text-lg font-bold tracking-tight text-slate-900">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function Stat({ label, value, hint, icon }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal-50 text-teal-700">
          <Icon d={icon} className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-slate-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function DateTile({ a }) {
  const muted = a.status === "cancelled";
  return (
    <span
      className={`flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-2xl ring-1 transition ${
        muted ? "bg-slate-50 text-slate-400 ring-slate-200" : "bg-teal-50 text-teal-800 ring-teal-100 group-hover:bg-teal-700 group-hover:text-white group-hover:ring-teal-700"
      }`}
    >
      <span className="text-[11px] font-semibold">{a.day}</span>
      <span className="text-xl font-bold leading-none tabular-nums">{a.num || "—"}</span>
      <span className="text-[11px] font-semibold">{a.month}</span>
    </span>
  );
}

function Skeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse space-y-5 px-4 py-8 sm:px-6">
      <div className="h-9 w-72 rounded-xl bg-slate-200/70" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-slate-200/70" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="h-96 rounded-3xl bg-slate-200/70 lg:col-span-2" />
        <div className="h-64 rounded-3xl bg-slate-200/70" />
      </div>
    </div>
  );
}

/* ------------------------------ list rows ------------------------------ */

// A clickable session row. It is a div (not a button) because it contains the Copy / Cancel buttons.
// onOpen(a) opens the details; onOpen(a, "cancel") opens straight on the cancel screen.
function ActivityItem({ a, onOpen }) {
  const { can } = cancelState(a);
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(a)}
        onKeyDown={(ev) => {
          if (ev.target !== ev.currentTarget) return;
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            onOpen(a);
          }
        }}
        aria-label={`View details of booking ${a.ref} with ${a.therapist}`}
        className="group -mx-2 flex cursor-pointer gap-4 rounded-2xl px-2 py-4 transition hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
      >
        <DateTile a={a} />
        <div className="min-w-0 flex-1">
          {/* booking reference: bold + copyable */}
          {a.ref && (
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Booking ID</span>
              <RefChip code={a.ref} />
            </div>
          )}

          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <div className="min-w-0">
              <p className="text-sm text-slate-500">{a.verb}</p>
              <p className={`truncate text-base font-bold text-slate-900 group-hover:text-teal-700 ${a.status === "cancelled" ? "line-through decoration-slate-300" : ""}`}>{a.therapist}</p>
              {a.specialty && <p className="truncate text-sm text-slate-500">{a.specialty}</p>}
            </div>
            <StatusPill a={a} />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Icon d={I.calendar} className="h-4 w-4 text-slate-400" />
              {a.dateText}
            </span>
            {a.time && (
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Icon d={I.clock} className="h-4 w-4 text-slate-400" />
                {a.time}
                {a.duration ? <span className="text-slate-400">· {a.duration}</span> : null}
              </span>
            )}
            {a.mode && (
              <span className="inline-flex items-center gap-1.5">
                <Icon d={modeIcon(a.mode)} className="h-4 w-4 text-slate-400" />
                {a.mode.replace("-", " ")}
              </span>
            )}
            {rupees(a.amount) && (
              <span className="font-semibold tabular-nums text-slate-800">
                {rupees(a.amount)}
                {a.paid && <span className="ml-1.5 text-xs font-medium text-emerald-700">Paid</span>}
              </span>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
              View details <Icon d={I.next} className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
            </p>
            {can && (
              <button
                type="button"
                onClick={(ev) => {
                  ev.stopPropagation();
                  onOpen(a, "cancel");
                }}
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50"
              >
                <Icon d={I.close} className="h-3 w-3" /> Cancel booking
              </button>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

// A booking the patient filled in but didn't pay for. "Continue appointment" reopens the booking at the same step.
function DraftItem({ dr, onDiscard }) {
  const f = dr.form || {};
  const bits = [f.session && `${f.session} session`, f.mode && f.mode.replace("-", " "), f.date && longDate(f.date), f.slot].filter(Boolean);
  const pct = Math.round((((Number(dr.step) || 0) + 1) / STEP_LABELS.length) * 100);
  return (
    <li className="flex flex-wrap items-start gap-4 py-4">
      <span className="grid h-16 w-14 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-700 ring-1 ring-amber-100">
        <Icon d={I.edit} className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <div className="min-w-0">
            <p className="text-sm text-slate-500">Unfinished booking with</p>
            <p className="truncate text-base font-bold text-slate-900">{dr.therapist?.name || "Therapist"}</p>
            {dr.therapist?.specialty && <p className="truncate text-sm text-slate-500">{dr.therapist.specialty}</p>}
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-100">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Draft
          </span>
        </div>
        {bits.length > 0 && <p className="mt-2 text-sm text-slate-600">{bits.join(" · ")}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="h-1.5 w-32 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-xs text-slate-500">
            Stopped at <b className="font-semibold text-slate-700">{STEP_LABELS[dr.step] || "the start"}</b> · saved {ago(dr.updatedAt)}
          </p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href={`/doctors?book=${encodeURIComponent(dr.therapist?.id)}`} className="rounded-full bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800">
            Continue appointment
          </Link>
          <button onClick={onDiscard} className="rounded-full px-4 py-2 text-sm font-semibold text-slate-500 ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-rose-600">
            Discard
          </button>
        </div>
      </div>
    </li>
  );
}

/* ------------------------------ details + cancel popup ------------------------------ */

function Row({ icon, label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="flex shrink-0 items-center gap-2 text-sm text-slate-500">
        {icon && <Icon d={icon} className="h-4 w-4 text-slate-400" />}
        {label}
      </dt>
      <dd className="min-w-0 text-right text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

// Screen 1: everything about the booking
function DetailsBody({ a, cancel }) {
  const payTone =
    a.payStatus === "paid"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
      : a.payStatus === "refunded"
      ? "bg-amber-50 text-amber-700 ring-amber-100"
      : a.payStatus === "failed"
      ? "bg-rose-50 text-rose-700 ring-rose-100"
      : "bg-slate-100 text-slate-600 ring-slate-200";

  return (
    <div className="space-y-5">
      <section className="flex items-center gap-3 rounded-2xl bg-slate-50 p-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-teal-100 text-teal-800">
          <Icon d={I.user} className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-400">Your therapist</p>
          <p className="truncate text-base font-bold text-slate-900">{a.therapist}</p>
          {a.specialty && <p className="truncate text-sm text-slate-500">{a.specialty}</p>}
        </div>
      </section>

      <section>
        <h3 className="text-sm font-bold text-slate-900">Session</h3>
        <dl className="mt-1 divide-y divide-slate-100">
          <Row icon={I.calendar} label="Date">
            {a.dateText}
          </Row>
          <Row icon={I.clock} label="Time">
            <span className="tabular-nums">{a.time || "—"}</span>
          </Row>
          {a.duration && <Row label="Duration">{a.duration}</Row>}
          {a.mode && (
            <Row icon={modeIcon(a.mode)} label="Mode">
              {a.mode.replace("-", " ")} session
            </Row>
          )}
          {a.sessionType && <Row label="Session type">{cap(a.sessionType)}</Row>}
        </dl>
      </section>

      <section>
        <h3 className="text-sm font-bold text-slate-900">Payment</h3>
        <dl className="mt-1 divide-y divide-slate-100">
          <Row icon={I.card} label="Amount">
            {rupees(a.amount) || "—"}
          </Row>
          <Row label="Payment status">
            <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${payTone}`}>{cap(a.payStatus) || "—"}</span>
          </Row>
          <Row label="Booking reference">
            <RefChip code={a.ref} />
          </Row>
        </dl>
      </section>

      <p className="flex items-start gap-2 rounded-2xl bg-teal-50 p-3 text-sm text-teal-900">
        <Icon d={I.help} className="mt-0.5 h-4 w-4 shrink-0" />
        {cancel.can
          ? "Plans changed? You can cancel this session below. For any other change, contact support with the booking reference above."
          : cancel.why || "Need to change this session? Contact support and share the booking reference above."}
      </p>
    </div>
  );
}

// Screen 2: why are you cancelling? (state lives in BookingDetails so the footer button can submit)
function CancelBody({ a, reason, setReason, note, setNote, error, busy }) {
  const needNote = reason === "Other";
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-2xl bg-rose-50 p-4 ring-1 ring-rose-100">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-rose-600 ring-1 ring-rose-100">
          <Icon d={I.alert} className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="font-bold text-rose-900">Cancel this session?</p>
          <p className="mt-0.5 text-sm text-rose-800/80">
            {a.therapist} · {a.dateText}
            {a.time ? ` · ${a.time}` : ""}
          </p>
          <p className="mt-1 text-xs font-semibold text-rose-700">This can&apos;t be undone.</p>
        </div>
      </div>

      <fieldset disabled={busy}>
        <legend className="text-sm font-bold text-slate-900">
          Why are you cancelling? <span className="text-rose-500">*</span>
        </legend>
        <div className="mt-3 grid gap-2" role="radiogroup" aria-label="Reason for cancelling">
          {CANCEL_REASONS.map((r) => {
            const on = reason === r;
            return (
              <label
                key={r}
                className={`flex cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-sm transition ${
                  on ? "bg-teal-50 font-semibold text-teal-900 ring-2 ring-teal-600" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                <input type="radio" name="cancel-reason" value={r} checked={on} onChange={() => setReason(r)} className="h-4 w-4 shrink-0 accent-teal-700" />
                {r}
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className="block">
        <span className="text-sm font-bold text-slate-900">
          Anything else you&apos;d like to tell us? {needNote ? <span className="text-rose-500">*</span> : <span className="font-normal text-slate-400">(optional)</span>}
        </span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={busy}
          rows={3}
          maxLength={500}
          placeholder="Your feedback helps us improve"
          className="mt-2 w-full resize-y rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-teal-600"
        />
      </label>

      {a.paid && (
        <p className="flex items-start gap-2 rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">
          <Icon d={I.card} className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          You paid {rupees(a.amount) || "for this session"}. Any refund due is processed as per our refund policy, and you&apos;ll see the outcome as soon as you confirm.
        </p>
      )}

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 ring-1 ring-rose-100">
          <Icon d={I.alert} className="h-4 w-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

// Screen 3: cancelled
function DoneBody({ a, message }) {
  return (
    <div className="py-6 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
        <Icon d={I.check} className="h-7 w-7" />
      </span>
      <h3 className="mt-4 text-xl font-bold tracking-tight text-slate-900">Booking cancelled</h3>
      <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
        {message || `Your session with ${a.therapist} on ${a.dateText} has been cancelled.${a.paid ? " Any refund due will be handled as per our refund policy." : ""}`}
      </p>
      <div className="mt-4 inline-block rounded-2xl bg-slate-50 px-4 py-3">
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Booking ID</p>
        <RefChip code={a.ref} />
      </div>
    </div>
  );
}

const ghostBtn = "rounded-full px-5 py-2.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60";
const darkBtn = "rounded-full bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700";

function BookingDetails({ a, initialView = "details", onClose, onCancel, onCancelled }) {
  const [view, setView] = useState(initialView); // "details" | "cancel" | "done"
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const cancel = cancelState(a);
  // after cancelling, the popup shows the booking as cancelled straight away
  const shown = view === "done" ? { ...a, status: "cancelled", statusLabel: "Cancelled", when: "" } : a;
  const danger = view === "cancel";

  // lock page scroll while the popup is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Escape closes the popup (not while a cancel request is running)
  useEffect(() => {
    const onKey = (ev) => ev.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  const confirmCancel = async () => {
    if (!reason) return setError("Please choose a reason.");
    if (reason === "Other" && note.trim().length < 5) return setError("Please tell us a little more.");
    setBusy(true);
    setError("");
    try {
      const msg = await onCancel(a, reason, note.trim());
      setMessage(msg || "");
      setView("done");
      onCancelled?.(a);
    } catch (e) {
      setError(e?.message || "We couldn't cancel this booking. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(ev) => ev.target === ev.currentTarget && !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={danger ? "Cancel booking" : "Booking details"} className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl">
        {/* header (turns red on the cancel screen) */}
        <div className={`flex items-start justify-between gap-4 px-6 py-5 text-white transition-colors ${danger ? "bg-rose-700" : "bg-teal-700"}`}>
          <div className="min-w-0">
            <p className={`text-xs font-semibold uppercase tracking-wide ${danger ? "text-rose-100" : "text-teal-100"}`}>{danger ? "Cancel booking" : "Booking reference"}</p>
            <div className="mt-1.5">
              <RefChip code={a.ref} light size="lg" />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusPill a={shown} />
              {shown.when && <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold text-white ring-1 ring-white/25">{shown.when}</span>}
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className={`rounded-full p-1.5 transition hover:bg-white/15 hover:text-white disabled:opacity-50 ${danger ? "text-rose-100" : "text-teal-100"}`}>
            <Icon d={I.close} className="h-5 w-5" />
          </button>
        </div>

        {/* body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {view === "details" && <DetailsBody a={a} cancel={cancel} />}
          {view === "cancel" && <CancelBody a={a} reason={reason} setReason={(r) => { setReason(r); setError(""); }} note={note} setNote={setNote} error={error} busy={busy} />}
          {view === "done" && <DoneBody a={a} message={message} />}
        </div>

        {/* footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-6 py-4">
          {view === "details" && (
            <>
              {cancel.can ? (
                <button
                  type="button"
                  onClick={() => setView("cancel")}
                  className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50"
                >
                  <Icon d={I.ban} className="h-4 w-4" /> Cancel booking
                </button>
              ) : (
                <span />
              )}
              <div className="flex flex-wrap gap-2">
                <Link href="/support" className={ghostBtn}>
                  Contact support
                </Link>
                <button type="button" onClick={onClose} className={darkBtn}>
                  Done
                </button>
              </div>
            </>
          )}

          {view === "cancel" && (
            <>
              <button type="button" onClick={() => { setView("details"); setError(""); }} disabled={busy} className={`${ghostBtn} inline-flex items-center gap-1.5`}>
                <Icon d={I.back} className="h-4 w-4" /> Keep booking
              </button>
              <button
                type="button"
                onClick={confirmCancel}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-70"
              >
                {busy ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Cancelling…
                  </>
                ) : (
                  "Yes, cancel booking"
                )}
              </button>
            </>
          )}

          {view === "done" && (
            <>
              <Link href="/doctors" className={ghostBtn}>
                Book another session
              </Link>
              <button type="button" onClick={onClose} className={darkBtn}>
                Done
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ------------------------------ page ------------------------------ */

export default function ActivitiesPage() {
  const { ready, isLoggedIn, user, openLogin, authFetch, saveProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [data, setData] = useState(null); // data from GET /patient/activities
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("all");
  const [localDrafts, setLocalDrafts] = useState([]);
  const [serverRow, setServerRow] = useState(null);
  const [draftTick, setDraftTick] = useState(0);
  const [open, setOpen] = useState(null); // { a, view } -> the booking popup

  // Resolves { data, serverDraft } or { error }, or null when the login popup took over.
  const fetchAll = useCallback(async () => {
    try {
      const [act, dr] = await Promise.all([authFetch(ACTIVITIES_PATH), authFetch(DRAFT_PATH).catch(() => null)]);
      return { data: act?.data || {}, serverDraft: dr?.data || null };
    } catch (e) {
      if (/log in/i.test(e?.message || "")) return null; // the login popup is already open
      return { error: e?.message || "Couldn't load your activities." };
    }
  }, [authFetch]);

  const apply = (r) => {
    if (!r) return;
    if (r.error) {
      setError(r.error);
      return;
    }
    setError("");
    setData(r.data);
    setServerRow(r.serverDraft);
  };

  useEffect(() => {
    if (!ready || !isLoggedIn) return;
    let cancelled = false;
    fetchAll().then((r) => !cancelled && apply(r));
    return () => {
      cancelled = true;
    };
  }, [ready, isLoggedIn, fetchAll]);

  // drafts saved in this browser; refresh whenever the booking popup saves or one is discarded
  useEffect(() => {
    if (!ready || !isLoggedIn) return;
    const sync = () => {
      setLocalDrafts(listDrafts(user));
      setDraftTick((n) => n + 1);
    };
    const t = setTimeout(sync, 0);
    const off = onDraftsChange(sync);
    return () => {
      clearTimeout(t);
      off();
    };
  }, [ready, isLoggedIn, user]);

  // the green "cancelled" message fades after a few seconds
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const load = () => {
    setLoading(true);
    fetchAll()
      .then(apply)
      .finally(() => setLoading(false));
  };

  // POST the cancellation. Resolves with the server's message (shown on the "cancelled" screen); throws on failure.
  // If your authFetch builds the request body itself, adjust this one call.
  const cancelBooking = useCallback(
    async (a, reason, note) => {
      if (SIMULATE_CANCEL) {
        await sleep(900);
        return "";
      }
      const res = await authFetch(cancelPath(a.bookingId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, note: note || null }),
      });
      if (res && res.status === false) throw new Error(res.message || "We couldn't cancel this booking.");
      return res?.message || "";
    },
    [authFetch]
  );

  // popup finished a cancellation: refresh the list and stats behind it
  const onCancelled = (a) => {
    setNotice(`Booking ${a.ref} has been cancelled.`);
    load();
  };

  const drafts = useMemo(
    () => mergeDrafts(localDrafts, draftFromServer(serverRow)),
    // draftTick: re-read after "Discard" hides a server draft
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localDrafts, serverRow, draftTick]
  );

  const items = useMemo(() => (Array.isArray(data?.activities) ? data.activities.map(fromApi) : []), [data]);

  // the soonest upcoming booking: its reference and details go on the "Next session" card
  // (next_session from the API has no reference of its own)
  const nextBooking = useMemo(() => {
    const up = items.filter((a) => a.status === "upcoming").sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    return up[0] || null;
  }, [items]);

  const grouped = useMemo(() => {
    if (filter === "drafts") return [];
    const list = items.filter((a) => filter === "all" || a.status === filter);
    // upcoming first (soonest first), then everything else by month (latest first)
    const up = list.filter((a) => a.status === "upcoming").sort((a, b) => a.date.localeCompare(b.date));
    const past = list.filter((a) => a.status !== "upcoming").sort((a, b) => b.date.localeCompare(a.date));
    const groups = [];
    if (up.length) groups.push({ key: "Coming up", rows: up });
    past.forEach((a) => {
      const g = groups.find((x) => x.key === a.monthYear);
      if (g) g.rows.push(a);
      else groups.push({ key: a.monthYear, rows: [a] });
    });
    return groups;
  }, [items, filter]);

  const header = data?.header || {};
  const st = data?.stats || {};
  const next = data?.next_session || null;
  const month = data?.this_month || {};
  const profile = data?.profile || {};
  const draftTotal = Math.max(Number(st.drafts?.total) || 0, drafts.length);
  const profileName = profile.name || user?.name || "";
  const profilePhone = profile.phone || user?.phone || "";
  const showDrafts = (filter === "all" || filter === "drafts") && drafts.length > 0;

  return (
    <div className="min-h-screen bg-[#f6f9f8] pb-12 pt-24 text-slate-900">
      {!ready ? (
        <Skeleton />
      ) : !isLoggedIn ? (
        <main className="mx-auto grid max-w-6xl place-items-center px-4 py-16">
          <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-teal-50 text-teal-700">
              <Icon d={I.calendar} className="h-7 w-7" />
            </span>
            <h1 className="mt-5 text-2xl font-bold tracking-tight">Your sessions and bookings</h1>
            <p className="mt-2 text-slate-500">Log in with your mobile number to see the sessions you&apos;ve completed and the ones coming up.</p>
            <button onClick={() => openLogin()} className="mt-6 w-full rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white transition hover:bg-teal-800">
              Log in with OTP
            </button>
          </div>
        </main>
      ) : !data && error ? (
        <main className="mx-auto grid max-w-6xl place-items-center px-4 py-16">
          <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-rose-50 text-rose-500">
              <Icon d={I.alert} className="h-5 w-5" />
            </span>
            <p className="mt-4 font-semibold text-slate-900">We couldn&apos;t load your activities</p>
            <p className="mt-1 text-sm text-slate-500">{error}</p>
            <button onClick={load} disabled={loading} className="mt-5 rounded-full bg-teal-700 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60">
              {loading ? "Trying…" : "Try again"}
            </button>
          </div>
        </main>
      ) : !data ? (
        <Skeleton />
      ) : (
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          {/* Greeting */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{header.title || "Your activities"}</h1>
              {header.subtitle && <p className="mt-1 text-slate-500">{header.subtitle}</p>}
            </div>
            <button
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
            >
              <Icon d={I.refresh} className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          {error && (
            <p className="flex items-center gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100">
              <Icon d={I.alert} className="h-4 w-4 shrink-0" />
              {error}
            </p>
          )}

          {notice && (
            <p role="status" className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-100">
              <span className="flex items-center gap-2">
                <Icon d={I.check} className="h-4 w-4 shrink-0" />
                {notice}
              </span>
              <button onClick={() => setNotice("")} aria-label="Dismiss" className="rounded-full p-1 transition hover:bg-emerald-100">
                <Icon d={I.close} className="h-3.5 w-3.5" />
              </button>
            </p>
          )}

          {/* Stats */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Sessions completed" value={st.sessions_completed?.total ?? 0} hint={st.sessions_completed?.this_month_text} icon={I.check} />
            <Stat label="Upcoming" value={st.upcoming?.total ?? 0} hint={st.upcoming?.next_text || "Nothing booked"} icon={I.calendar} />
            <Stat label="Time in therapy" value={st.time_in_therapy?.hours_text || "0 h"} hint={st.time_in_therapy?.minutes_text} icon={I.clock} />
            <Stat label="Drafts" value={draftTotal} hint={draftTotal ? "Waiting for payment" : st.drafts?.text || "No unfinished bookings"} icon={I.edit} />
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-3">
            {/* Activity list */}
            <Card
              className="order-2 lg:order-none lg:col-span-2"
              title="Session activity"
              action={
                <div className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-slate-100 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setFilter(f.id)}
                      className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                        filter === f.id ? "bg-white text-teal-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {f.label}
                      {f.id === "drafts" && drafts.length > 0 && <span className="ml-1 text-xs tabular-nums text-amber-600">{drafts.length}</span>}
                    </button>
                  ))}
                </div>
              }
            >
              {showDrafts && (
                <div className="mb-2">
                  <p className="py-2 text-sm font-semibold text-amber-700">Drafts: finish and pay to confirm the slot</p>
                  <ul className="divide-y divide-slate-100">
                    {drafts.map((dr) => (
                      <DraftItem key={dr.therapist?.id} dr={dr} onDiscard={() => dismissDraft(user, dr.therapist?.id, dr.serverId)} />
                    ))}
                  </ul>
                </div>
              )}

              {grouped.length === 0 && !showDrafts ? (
                <div className="grid place-items-center py-14 text-center">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                    <Icon d={I.calendar} className="h-6 w-6" />
                  </span>
                  <p className="mt-3 font-semibold text-slate-800">{filter === "drafts" ? "No unfinished bookings" : `No ${filter === "all" ? "" : `${filter} `}sessions yet`}</p>
                  <Link href="/doctors" className="mt-1 text-sm font-semibold text-teal-700 hover:underline">
                    Book a session
                  </Link>
                </div>
              ) : (
                <div className="space-y-2">
                  {grouped.map((g) => (
                    <div key={g.key}>
                      <p className="py-2 text-sm font-semibold text-slate-500">{g.key}</p>
                      <ul className="divide-y divide-slate-100">
                        {g.rows.map((a) => (
                          <ActivityItem key={a.id} a={a} onOpen={(row, view = "details") => setOpen({ a: row, view })} />
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Right column (on phones its cards join the main column: next session first, the rest after the list) */}
            <div className="contents lg:block lg:space-y-6">
              <section className="order-1 rounded-3xl bg-teal-700 p-6 text-white lg:order-none">
                <p className="text-sm font-semibold text-teal-100">Next session</p>
                {next ? (
                  <>
                    <p className="mt-2 text-2xl font-bold leading-tight">{next.therapist_name}</p>
                    {next.specialty && <p className="text-sm text-teal-100">{next.specialty}</p>}
                    <div className="mt-4 space-y-1.5 text-sm">
                      {next.date_text && (
                        <p className="flex items-center gap-2">
                          <Icon d={I.calendar} className="h-4 w-4 shrink-0 text-teal-200" />
                          {next.date_text}
                        </p>
                      )}
                      {next.time_slot && (
                        <p className="flex items-center gap-2 tabular-nums">
                          <Icon d={I.clock} className="h-4 w-4 shrink-0 text-teal-200" />
                          {next.time_slot}
                        </p>
                      )}
                      {next.mode && (
                        <p className="flex items-center gap-2">
                          <Icon d={modeIcon(next.mode)} className="h-4 w-4 shrink-0 text-teal-200" />
                          {next.mode}
                        </p>
                      )}
                    </div>

                    {nextBooking?.ref && (
                      <div className="mt-4 border-t border-white/20 pt-4">
                        <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-teal-100">Booking ID</p>
                        <RefChip code={nextBooking.ref} light />
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                          <button
                            type="button"
                            onClick={() => setOpen({ a: nextBooking, view: "details" })}
                            className="inline-flex items-center gap-1 rounded-full bg-white px-4 py-2 text-xs font-bold text-teal-800 transition hover:bg-teal-50"
                          >
                            View details <Icon d={I.next} className="h-3.5 w-3.5" />
                          </button>
                          {cancelState(nextBooking).can && (
                            <button type="button" onClick={() => setOpen({ a: nextBooking, view: "cancel" })} className="text-xs font-semibold text-teal-100 underline-offset-2 transition hover:text-white hover:underline">
                              Cancel booking
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-xl font-bold">Nothing booked yet</p>
                    <Link href="/doctors" className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-teal-800 transition hover:bg-teal-50">
                      Book a session <Icon d={I.arrow} className="h-4 w-4" />
                    </Link>
                  </>
                )}
              </section>

              <Card title="This month" className="order-3 lg:order-none">
                <dl className="grid grid-cols-2 gap-4">
                  <div>
                    <dt className="text-sm text-slate-500">Sessions done</dt>
                    <dd className="text-2xl font-bold tabular-nums">{month.sessions_done ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-slate-500">Minutes</dt>
                    <dd className="text-2xl font-bold tabular-nums">{month.minutes ?? 0}</dd>
                  </div>
                </dl>
                <p className="mt-4 flex items-start gap-2 rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">
                  <Icon d={I.heart} className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  Regular sessions help progress stick. Keep going at your own pace.
                </p>
              </Card>

              <Card
                className="order-4 lg:order-none"
                title="Your profile"
                action={
                  <button onClick={() => setEditing(true)} className="text-sm font-semibold text-teal-700 hover:underline">
                    Edit
                  </button>
                }
              >
                <div className="flex items-center gap-3">
                  <Avatar user={{ ...user, name: profileName }} size="md" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{profileName || "Add your name"}</p>
                    {profilePhone && <p className="truncate text-sm tabular-nums text-slate-500">+{String(profilePhone).replace(/^\+/, "")}</p>}
                    {user?.email && <p className="truncate text-sm text-slate-500">{user.email}</p>}
                    {(user?.city || user?.state) && <p className="truncate text-sm text-slate-500">{[user.city, user.state].filter(Boolean).join(", ")}</p>}
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </main>
      )}

      {open && <BookingDetails key={`${open.a.id}-${open.view}`} a={open.a} initialView={open.view} onClose={() => setOpen(null)} onCancel={cancelBooking} onCancelled={onCancelled} />}
      {editing && <ProfileEditor user={user} onSave={saveProfile} onClose={() => setEditing(false)} />}
    </div>
  );
}