"use client";

// src/app/therapist/dashboard/bookings.js
// The doctor's real bookings: patients who booked AND paid (a booking only exists after payment).
//
// Data: GET {API}/therapist/booked-patients   (Bearer therapist_token)
//   stats: { total_unique_patients, upcoming_sessions, completed_sessions, total_earnings }
//   data:  [{ booking_id, patient_details{...}, session_details{...}, payment{...}, booking_status, booked_on }]
//
// Used by the dashboard page for: the Sessions tab list, the "Recent bookings" card on the
// Dashboard tab, the Earnings tab, the "upcoming sessions" card in the sidebar,
// the next-session reminder card, and the booked-date lock in the availability editor.

import { useCallback, useEffect, useMemo, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";
const BOOKED_PATH = "/therapist/booked-patients";
const TOKEN_KEY = "therapist_token";

const P = {
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
  clock: "M12 6v6l4 2M12 22a10 10 0 100-20 10 10 0 000 20z",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  video: "M3 7a2 2 0 012-2h9a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM16 10l5-3v10l-5-3",
  pin: "M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z",
  mail: "M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zM22 6l-10 7L2 6",
  refresh: "M3 12a9 9 0 019-9 9.8 9.8 0 016.7 2.8L21 8M21 3v5h-5M21 12a9 9 0 01-9 9 9.8 9.8 0 01-6.7-2.8L3 16M3 21v-5h5",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  next: "M9 6l6 6-6 6",
  users: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75",
  bell: "M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0",
  lock: "M5 11h14a2 2 0 012 2v7a2 2 0 01-2 2H5a2 2 0 01-2-2v-7a2 2 0 012-2zM7 11V7a5 5 0 0110 0v4",
};

function Ico({ d, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/* ------------------------------ data ------------------------------ */

const toNumber = (v) => {
  const n = Number(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
export const rupee = (v) => `₹${toNumber(v).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const initials = (name) => {
  const p = String(name || "?").trim().split(/\s+/);
  return `${p[0]?.[0] || "?"}${p.length > 1 ? p[p.length - 1][0] : ""}`.toUpperCase();
};
const modeIcon = (m) => (/person/i.test(m) ? P.pin : /audio|call|phone/i.test(m) ? P.phone : P.video);

function statusKey(s) {
  const v = String(s || "").toLowerCase();
  if (/complete|done|attended/.test(v)) return "completed";
  if (/cancel|refund|reject|no.?show/.test(v)) return "cancelled";
  if (/upcoming|confirm|booked|scheduled/.test(v)) return "upcoming";
  return "other";
}

// One row of the API -> what the screens use
function fromApi(b, i) {
  const p = b.patient_details || {};
  const s = b.session_details || {};
  const pay = b.payment || {};
  return {
    id: b.booking_id ?? `row-${i}`,
    name: p.name || "Patient",
    email: p.email || "",
    phone: p.phone ? `+${String(p.phone).replace(/^\+/, "")}` : "",
    gender: p.gender || "",
    date: s.date_raw || "",
    dateText: s.formatted_date || s.date_raw || "",
    time: s.time_slot || "",
    duration: s.duration_text || "",
    mode: s.mode || "",
    plan: s.plan_type || "",
    amount: pay.amount,
    paid: String(pay.status || "").toLowerCase() === "paid",
    paymentId: pay.payment_id || "",
    status: statusKey(b.booking_status),
    statusLabel: b.booking_status || "",
    bookedOn: b.booked_on || "",
  };
}

/* ------------------------------ booked-date lock helpers ------------------------------ */

// Always compare dates as "YYYY-MM-DD" strings. Never go through new Date(...).toISOString():
// IST dates shift by a day in UTC (e.g. available_from "2026-11-26T18:30:00Z" is 27 Nov in IST).

/** profile API `booked_slots` ({ "2026-12-06": [{start_time,end_time}] }) -> ["2026-12-06", ...] */
export function bookedSlotsToDates(bookedSlots) {
  return Object.keys(bookedSlots || {}).filter((d) => (Array.isArray(bookedSlots[d]) ? bookedSlots[d].length > 0 : true));
}

/** true when the date has a booking, so it must not be edited or removed */
export function isDateLocked(lockedDates, ymd) {
  if (!ymd) return false;
  return (lockedDates || []).includes(String(ymd).slice(0, 10));
}

/**
 * Loads the doctor's booked patients once `enabled` is true (the profile is approved).
 * Returns { stats, list, loading, error, reload, lockedDates }.
 * lockedDates = dates that still have an upcoming booking (these can't be edited in availability).
 */
export function useBookedPatients(enabled, onUnauthorized) {
  const [state, setState] = useState({ stats: null, list: [], loading: false, error: "", loaded: false });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!enabled) return;
    const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
    if (!token) return;
    const ctrl = new AbortController();
    const start = setTimeout(() => setState((s) => ({ ...s, loading: true, error: "" })), 0);

    fetch(`${API}${BOOKED_PATH}`, { headers: { Accept: "application/json", Authorization: `Bearer ${token}` }, signal: ctrl.signal })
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
        setState((s) => ({ ...s, loading: false, error: e.message || "Couldn't load your bookings." }));
      });

    return () => {
      clearTimeout(start);
      ctrl.abort();
    };
  }, [enabled, tick, onUnauthorized]);

  const lockedDates = useMemo(
    () => [...new Set(state.list.filter((b) => b.status === "upcoming" && b.date).map((b) => String(b.date).slice(0, 10)))],
    [state.list]
  );

  return { ...state, lockedDates, reload };
}

/* ------------------------------ shared bits ------------------------------ */

const PILL = {
  upcoming: "bg-sky-50 text-sky-700 ring-sky-100",
  completed: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  cancelled: "bg-rose-50 text-rose-700 ring-rose-100",
  other: "bg-slate-100 text-slate-600 ring-slate-200",
};

function StatusPill({ b }) {
  if (!b.statusLabel) return null;
  return <span className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${PILL[b.status] || PILL.other}`}>{b.statusLabel}</span>;
}

function Loading() {
  return (
    <div className="space-y-3">
      {[0, 1].map((i) => (
        <div key={i} className="h-28 animate-pulse rounded-3xl bg-slate-100" />
      ))}
    </div>
  );
}

function ErrorBox({ error, onRetry }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100">
      <Ico d={P.alert} className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1">{error}</span>
      <button onClick={onRetry} className="font-bold underline-offset-2 hover:underline">
        Try again
      </button>
    </div>
  );
}

function Empty({ title, text }) {
  return (
    <div className="grid place-items-center py-10 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary-light text-primary-dark ring-1 ring-primary/20">
        <Ico d={P.calendar} className="h-6 w-6" />
      </span>
      <p className="mt-4 text-base font-bold text-slate-900">{title}</p>
      <p className="mt-1 text-sm text-slate-500">{text}</p>
    </div>
  );
}

// upcoming first (soonest first), then the rest (latest first)
const ordered = (list) => [
  ...list.filter((b) => b.status === "upcoming").sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
  ...list.filter((b) => b.status !== "upcoming").sort((a, b) => b.date.localeCompare(a.date)),
];

/* ------------------------------ Reminder ------------------------------ */

/**
 * Next-session reminder. Pass the `reminder` object from the therapist profile API:
 * { session_date, start_time, patient_name, days_left, is_upcoming_today, reminder_text }
 * Renders nothing when there is no reminder. Pass onClick to make the whole card tappable.
 */
export function ReminderCard({ reminder, onClick }) {
  if (!reminder || !reminder.session_date) return null;
  const today = !!reminder.is_upcoming_today || Number(reminder.days_left) === 0;
  const days = Number(reminder.days_left);
  const chip = today ? "Today" : days === 1 ? "Tomorrow" : Number.isFinite(days) ? `In ${days} days` : "Upcoming";
  const Tag = onClick ? "button" : "div";

  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`relative block w-full overflow-hidden rounded-3xl p-5 text-left shadow-sm sm:p-6 ${
        today ? "bg-gradient-to-br from-amber-500 to-orange-600 text-white" : "bg-primary text-slate-900"
      } ${onClick ? "transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30" : ""}`}
    >
      <span className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full bg-white/20" />
      <span className="pointer-events-none absolute -bottom-10 right-16 h-24 w-24 rounded-full bg-white/20" />

      <div className="relative flex items-start justify-between gap-3">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${today ? "bg-white/20 ring-white/30" : "bg-white/50 text-slate-900 ring-white/60"}`}>
          <Ico d={P.bell} className="h-3 w-3" /> Next session
        </span>
        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-extrabold text-slate-900">{chip}</span>
      </div>

      <p className="relative mt-4 text-2xl font-extrabold tracking-tight">{reminder.patient_name || "Patient"}</p>

      <div className={`relative mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold ${today ? "text-white/90" : "text-slate-800"}`}>
        <span className="inline-flex items-center gap-1.5">
          <Ico d={P.calendar} className="h-4 w-4" />
          {reminder.session_date}
        </span>
        {reminder.start_time && (
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Ico d={P.clock} className="h-4 w-4" />
            {reminder.start_time}
          </span>
        )}
      </div>

      {onClick && (
        <span className={`relative mt-4 inline-flex items-center gap-1 text-xs font-bold ${today ? "text-white/95" : "text-slate-900"}`}>
          View booking <Ico d={P.next} className="h-3.5 w-3.5" />
        </span>
      )}
    </Tag>
  );
}

/** Small "can't edit" note to show next to a locked date */
export function LockedBadge({ className = "" }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-500 ring-1 ring-slate-200 ${className}`}>
      <Ico d={P.lock} className="h-3 w-3" /> Booked
    </span>
  );
}

/* ------------------------------ Sessions tab ------------------------------ */

function BookingCard({ b }) {
  return (
    <li className="rounded-3xl bg-white p-4 ring-1 ring-slate-200/80 sm:p-5">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary-light text-sm font-extrabold text-primary-dark">{initials(b.name)}</span>
        <div className="min-w-0 flex-1 basis-40">
          <p className="truncate text-base font-extrabold text-slate-900">{b.name}</p>
          <p className="truncate text-sm text-slate-500">{[b.gender, b.plan && `${b.plan} session`].filter(Boolean).join(" · ")}</p>
        </div>
        <StatusPill b={b} />
      </div>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-700 [&>*]:whitespace-nowrap">
        <span className="inline-flex items-center gap-2">
          <Ico d={P.calendar} className="h-4 w-4 shrink-0 text-slate-400" />
          {b.dateText}
        </span>
        <span className="inline-flex items-center gap-2 tabular-nums">
          <Ico d={P.clock} className="h-4 w-4 shrink-0 text-slate-400" />
          {b.time}
          {b.duration && <span className="text-slate-400">· {b.duration}</span>}
        </span>
        {b.mode && (
          <span className="inline-flex items-center gap-2">
            <Ico d={modeIcon(b.mode)} className="h-4 w-4 shrink-0 text-slate-400" />
            {b.mode} session
          </span>
        )}
        {b.phone && (
          <a href={`tel:${b.phone}`} className="inline-flex items-center gap-2 tabular-nums hover:text-primary-dark">
            <Ico d={P.phone} className="h-4 w-4 shrink-0 text-slate-400" />
            {b.phone}
          </a>
        )}
        {b.email && (
          <a href={`mailto:${b.email}`} className="inline-flex min-w-0 max-w-full items-center gap-2 hover:text-primary-dark">
            <Ico d={P.mail} className="h-4 w-4 shrink-0 text-slate-400" />
            <span className="truncate">{b.email}</span>
          </a>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm">
        <span className="text-slate-500">Booked {b.bookedOn}</span>
        <span className="font-bold tabular-nums text-slate-900">
          {rupee(b.amount)}
          {b.paid && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">Paid</span>}
        </span>
      </div>
    </li>
  );
}

const TABS = [
  { id: "upcoming", label: "Upcoming" },
  { id: "completed", label: "Completed" },
  { id: "all", label: "All" },
];

export function BookedPatientsSection({ booked }) {
  const { stats, list, loading, error, loaded, reload } = booked;
  const [tab, setTab] = useState("upcoming");
  const rows = useMemo(() => ordered(list.filter((b) => tab === "all" || b.status === tab)), [list, tab]);
  const count = (k) => list.filter((b) => b.status === k).length;

  return (
    <section className="overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200/70">
      <div className="border-b border-slate-200/70 bg-primary-light px-6 py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-extrabold tracking-tight text-slate-900">Booked patients</h3>
            <p className="text-sm text-slate-600">Patients who have booked and paid for a session with you.</p>
          </div>
          <button onClick={reload} disabled={loading} className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-xs font-bold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60">
            <Ico d={P.refresh} className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Patients", stats?.total_unique_patients ?? 0],
            ["Upcoming", stats?.upcoming_sessions ?? 0],
            ["Completed", stats?.completed_sessions ?? 0],
            ["Earned", rupee(stats?.total_earnings ?? 0)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200/70">
              <dt className="text-xs font-semibold text-slate-500">{k}</dt>
              <dd className="text-xl font-extrabold tabular-nums text-slate-900">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="p-4 sm:p-6">
        {error && <ErrorBox error={error} onRetry={reload} />}
        {!loaded && loading ? (
          <Loading />
        ) : (
          <>
            <div className="mb-4 flex w-fit gap-1 rounded-full bg-slate-100 p-1">
              {TABS.map((x) => (
                <button
                  key={x.id}
                  onClick={() => setTab(x.id)}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-bold transition ${tab === x.id ? "bg-white text-primary-dark shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                >
                  {x.label}
                  <span className="ml-1 text-xs tabular-nums text-slate-400">{x.id === "all" ? list.length : count(x.id)}</span>
                </button>
              ))}
            </div>
            {rows.length === 0 ? (
              <Empty
                title={tab === "completed" ? "No completed sessions yet" : tab === "upcoming" ? "No upcoming sessions" : "No bookings yet"}
                text="New bookings show up here as soon as a patient pays."
              />
            ) : (
              <ul className="grid gap-3 xl:grid-cols-2">
                {rows.map((b) => (
                  <BookingCard key={b.id} b={b} />
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/* ------------------------------ Dashboard tab ------------------------------ */

export function RecentBookingsCard({ booked, onSeeAll }) {
  const { stats, list, loading, loaded, error, reload } = booked;
  const rows = ordered(list).slice(0, 4);
  return (
    <section className="min-w-0 rounded-3xl bg-white p-6 ring-1 ring-slate-200/70">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold tracking-tight text-slate-900">Your bookings</h3>
        <button onClick={onSeeAll} className="text-sm font-bold text-primary-dark hover:underline">
          See all
        </button>
      </div>
      <div className="mb-5 grid grid-cols-3 gap-3">
        {[
          ["Patients", stats?.total_unique_patients ?? 0],
          ["Upcoming", stats?.upcoming_sessions ?? 0],
          ["Completed", stats?.completed_sessions ?? 0],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200/60">
            <p className="text-xs font-medium text-slate-500">{k}</p>
            <p className="text-2xl font-bold tabular-nums text-slate-900">{v}</p>
          </div>
        ))}
      </div>
      {error && <ErrorBox error={error} onRetry={reload} />}
      {!loaded && loading ? (
        <Loading />
      ) : rows.length === 0 ? (
        <Empty title="No bookings yet" text="When a patient books and pays, you'll see them here." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary-light text-sm font-bold text-primary-dark">{initials(b.name)}</span>
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate font-semibold text-slate-900">{b.name}</p>
                <p className="truncate text-sm text-slate-500">
                  {b.dateText} · {b.time} · {b.mode}
                </p>
              </div>
              <StatusPill b={b} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------ Earnings tab ------------------------------ */

export function EarningsFromBookings({ booked }) {
  const { stats, list, loading, loaded, error, reload } = booked;
  const paid = list.filter((b) => b.paid);
  const collected = paid.reduce((s, b) => s + toNumber(b.amount), 0);
  const avg = paid.length ? collected / paid.length : 0;

  return (
    <div className="space-y-6">
      {error && <ErrorBox error={error} onRetry={reload} />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Earned (completed sessions)", rupee(stats?.total_earnings ?? 0)],
          ["Paid by patients", rupee(collected)],
          ["Paid bookings", paid.length],
          ["Average per session", rupee(avg)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/70">
            <p className="text-sm font-medium text-slate-500">{k}</p>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-slate-900">{v}</p>
          </div>
        ))}
      </div>

      <section className="min-w-0 rounded-3xl bg-white p-6 ring-1 ring-slate-200/70">
        <h3 className="mb-1 text-lg font-bold tracking-tight text-slate-900">Payments</h3>
        <p className="mb-4 text-sm text-slate-500">Every session a patient has paid for. Earnings count once the session is completed.</p>
        {!loaded && loading ? (
          <Loading />
        ) : paid.length === 0 ? (
          <Empty title="No payments yet" text="Payments show up here as soon as a patient books you." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {ordered(paid).map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 py-3.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary-light text-sm font-bold text-primary-dark">{initials(b.name)}</span>
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate font-semibold text-slate-900">{b.name}</p>
                  <p className="truncate text-sm text-slate-500">
                    {b.dateText} · {b.time}
                    {b.paymentId && <span className="text-slate-400"> · {b.paymentId}</span>}
                  </p>
                </div>
                <StatusPill b={b} />
                <span className="w-24 text-right font-bold tabular-nums text-slate-900">{rupee(b.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ------------------------------ sidebar ------------------------------ */

export function UpcomingCard({ count, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group w-full rounded-2xl bg-primary p-4 text-left text-slate-900 transition hover:bg-primary-dark hover:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30"
    >
      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/40 px-2.5 py-1 text-[11px] font-bold ring-1 ring-white/50 group-hover:bg-white/15 group-hover:ring-white/25">
        <Ico d={P.users} className="h-3 w-3" /> Booked
      </span>
      <p className="mt-3 text-2xl font-extrabold leading-none tabular-nums">
        {count}
        <span className="ml-1.5 text-sm font-bold text-slate-800 group-hover:text-primary-light">upcoming {count === 1 ? "session" : "sessions"}</span>
      </p>
      <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold">
        View patients <Ico d={P.next} className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
      </span>
    </button>
  );
}