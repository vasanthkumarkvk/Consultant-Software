"use client";

// src/components/doctors/BookingSteps.js
// Pieces of the booking popup: step list, slot calendar, form fields and date/time helpers.

import { useMemo, useState } from "react";
import Icon from "@/components/ui/Icon";
import { API, ICONS, listOf, num, hours } from "./shared";

/* ====================================================================== */
/* BOOKING FLOW                                                           */
/* Loads GET {API}/patient/therapists/{id} when opened, then walks through: */
/* Session type -> Mode -> Date & time -> Plan -> About you -> Review & pay */
/*                                                                        */
/* Draft API (same URL every time, the body changes per step):            */
/*   open        POST /patient/booking/save  { therapist_id }             */
/*   Mode        POST /patient/booking/save  { mode_of_session, plan_type } */
/*   Date & time POST /patient/booking/save  { booking_date }             */
/*               POST /patient/booking/save  { start_time, end_time }     */
/*   About you   POST /patient/booking/save  { patient_name, patient_email, */
/*                                             patient_phone, patient_gender } */
/*   Review      GET  /patient/booking/draft                              */
/* Every call carries Authorization: Bearer <patient_token>.              */
/* ====================================================================== */

export const STEPS = [
  { id: "session", label: "Session" },
  { id: "mode", label: "Mode" },
  { id: "slot", label: "Date & time" },
  { id: "plan", label: "Plan" },
  { id: "about", label: "About you" },
  { id: "review", label: "Review" },
];

export const SESSION_NOTES = {
  Individual: "One-to-one with your therapist",
  Couple: "For you and your partner",
  Family: "Together with family members",
  Group: "A small group session",
};

export const GENDERS = ["Male", "Female", "Transgender", "Other"];
export const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Time-of-day windows in minutes from midnight. A therapist's `time_slots` picks which ones apply.
// TODO(api): replace with exact working hours when the backend provides them.
export const WINDOWS = [
  { id: "morning", label: "Morning", start: 9 * 60, end: 12 * 60 },
  { id: "afternoon", label: "Afternoon", start: 12 * 60, end: 17 * 60 },
  { id: "evening", label: "Evening", start: 17 * 60, end: 21 * 60 },
];

export const pad = (n) => String(n).padStart(2, "0");
export const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const money = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
export const feeNumber = (v) => {
  const n = num(v);
  return Number.isNaN(n) ? 0 : n;
};
export const prettyDate = (k) => {
  if (!k) return "";
  const [y, m, d] = k.split("-").map(Number);
  return `${pad(d)} ${MONTHS[m - 1].slice(0, 3)}, ${y}`;
};
export const clock = (mins) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${pad(h % 12 === 0 ? 12 : h % 12)}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
};
export const hhmm = (mins) => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;

// Builds the bookable slots for one day from the therapist's time_slots + session_duration.
// startLabel/endLabel are the "10:00 AM" strings the booking API expects.
// TODO(api): remove slots that are already booked for this therapist + date.
export function buildSlots(dateKey, timeSlots, duration) {
  const wanted = listOf(timeSlots).map((s) => String(s).toLowerCase());
  const windows = wanted.length ? WINDOWS.filter((w) => wanted.includes(w.id)) : WINDOWS;
  const step = duration > 0 ? duration : 60;
  const now = new Date();
  const isToday = dateKey === keyOf(now);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const out = [];
  windows.forEach((w) => {
    for (let s = w.start; s + step <= w.end; s += step) {
      if (isToday && s <= nowMins) continue;
      out.push({
        group: w.label,
        label: `${clock(s)} – ${clock(s + step)}`,
        start: hhmm(s),
        end: hhmm(s + step),
        startLabel: clock(s),
        endLabel: clock(s + step),
      });
    }
  });
  return out;
}

// "13-17", "51+" -> true when the age fits any group (no groups means no restriction)
export function ageAllowed(age, groups) {
  const g = listOf(groups);
  if (!g.length || age === null) return true;
  return g.some((x) => {
    const s = String(x).trim();
    if (/^\d+\+$/.test(s)) return age >= parseInt(s, 10);
    const m = s.match(/^(\d+)\s*-\s*(\d+)$/);
    return m ? age >= +m[1] && age <= +m[2] : true;
  });
}

// "Online" -> Audio + Video, "In-Person" -> In-person
export function buildModes(modes) {
  const list = listOf(modes).map((m) => String(m).toLowerCase());
  const online = !list.length || list.some((m) => m.includes("online"));
  const inPerson = list.some((m) => m.replace(/[\s_]/g, "-").includes("in-person"));
  const out = [];
  if (online) {
    out.push({ id: "Audio", label: "Audio", note: "Voice call", icon: ICONS.phone });
    out.push({ id: "Video", label: "Video", note: "Face to face on screen", icon: ICONS.video });
  }
  if (inPerson) out.push({ id: "In-Person", label: "In-person", note: "Meet at the clinic", icon: ICONS.pin });
  return out;
}

export function Heading({ title, hint }) {
  return (
    <div className="mb-7">
      <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-[28px]">{title}</h2>
      {hint && <p className="mt-1.5 text-sm text-slate-500">{hint}</p>}
    </div>
  );
}

export function Choice({ label, note, icon, selected, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex w-full items-center gap-4 rounded-2xl px-5 py-4 text-left ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        selected ? "bg-primary-light/70 ring-2 ring-primary" : "bg-white ring-slate-200 hover:bg-slate-50 hover:ring-slate-300"
      }`}
    >
      {icon && (
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${selected ? "bg-primary text-slate-900" : "bg-slate-100 text-slate-700"}`}>
          <Icon d={icon} className="h-[18px] w-[18px]" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold text-slate-900">{label}</span>
        {note && <span className="mt-0.5 block text-[14px] text-slate-500">{note}</span>}
      </span>
      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${selected ? "bg-primary text-slate-900" : "ring-1 ring-slate-300"}`}>
        {selected && <Icon d={ICONS.check} className="h-3 w-3" />}
      </span>
    </button>
  );
}

export function Field({ label, error, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[14px] font-medium text-slate-700">{label}</span>
      {children}
      {error && <span className="mt-1.5 block text-xs text-rose-600">{error}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-xl bg-white px-4 py-3.5 text-[16px] text-slate-900 outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:ring-2 focus:ring-primary";

export function SlotStep({ days, timeSlots, duration, date, slot, onDate, onSlot }) {
  const todayKey = keyOf(new Date());
  // only future (or today) dates from the therapist's available_days
  const open = useMemo(() => new Set(days.filter((d) => d >= todayKey)), [days, todayKey]);
  const sorted = useMemo(() => [...open].sort(), [open]);

  const [cursor, setCursor] = useState(() => {
    const first = sorted[0];
    if (first) {
      const [y, m] = first.split("-").map(Number);
      return new Date(y, m - 1, 1);
    }
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });

  const slots = useMemo(() => (date ? buildSlots(date, timeSlots, duration) : []), [date, timeSlots, duration]);
  const groupNames = [...new Set(slots.map((s) => s.group))];

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const lead = new Date(year, month, 1).getDay();
  const count = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => new Date(year, month, i + 1))];

  const monthKey = (y, m) => `${y}-${pad(m + 1)}`;
  const firstMonth = sorted[0]?.slice(0, 7);
  const lastMonth = sorted[sorted.length - 1]?.slice(0, 7);
  const canPrev = firstMonth && monthKey(year, month) > firstMonth;
  const canNext = lastMonth && monthKey(year, month) < lastMonth;

  if (!sorted.length) {
    return (
      <div className="rounded-2xl bg-slate-50 px-6 py-12 text-center ring-1 ring-slate-200/70">
        <p className="text-base font-semibold text-slate-900">No open dates right now</p>
        <p className="mt-1 text-sm text-slate-500">This therapist hasn&apos;t opened new dates yet. Please check back soon.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[16px] font-semibold text-slate-900">
            {MONTHS[month]} {year}
          </p>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={!canPrev}
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              aria-label="Previous month"
              className="grid h-8 w-8 place-items-center rounded-full text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <Icon d={ICONS.left} className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!canNext}
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              aria-label="Next month"
              className="grid h-8 w-8 place-items-center rounded-full text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <Icon d={ICONS.right} className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAYS.map((w) => (
            <span key={w} className="py-2 text-[12px] font-medium text-slate-400">
              {w}
            </span>
          ))}
          {cells.map((d, i) => {
            if (!d) return <span key={`b${i}`} />;
            const k = keyOf(d);
            const off = !open.has(k);
            const sel = date === k;
            return (
              <button
                key={k}
                type="button"
                disabled={off}
                onClick={() => {
                  onDate(k);
                  onSlot(null);
                }}
                aria-pressed={sel}
                className={`relative grid aspect-square place-items-center rounded-xl text-sm tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  sel ? "bg-slate-900 font-semibold text-white" : off ? "text-slate-300" : "font-medium text-slate-800 hover:bg-primary-light"
                }`}
              >
                {d.getDate()}
                {!off && !sel && <span className="absolute bottom-1.5 h-[3px] w-[3px] rounded-full bg-primary-dark" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-h-[200px] md:border-l md:border-slate-100 md:pl-8">
        {!date ? (
          <p className="pt-2 text-sm text-slate-400">Pick a date to see open slots.</p>
        ) : slots.length === 0 ? (
          <p className="pt-2 text-sm text-slate-500">No slots left on this day. Try another date.</p>
        ) : (
          <>
            <p className="mb-4 text-sm font-semibold text-slate-900">{prettyDate(date)}</p>
            <div className="space-y-5">
              {groupNames.map((g) => (
                <div key={g}>
                  <p className="mb-2 text-xs font-medium text-slate-400">{g}</p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {slots
                      .filter((s) => s.group === g)
                      .map((s) => (
                        <button
                          key={s.label}
                          type="button"
                          onClick={() => onSlot(s)}
                          aria-pressed={slot === s.label}
                          className={`rounded-xl px-3 py-3 text-[14px] font-medium tabular-nums ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                            slot === s.label ? "bg-primary text-slate-900 ring-primary" : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-400"
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function BookingSkeleton() {
  return (
    <div className="max-w-xl animate-pulse space-y-4">
      <div className="h-8 w-3/4 rounded-lg bg-slate-100" />
      <div className="h-[74px] rounded-2xl bg-slate-100" />
      <div className="h-[74px] rounded-2xl bg-slate-100" />
    </div>
  );
}
