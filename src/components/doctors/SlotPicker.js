"use client";

// src/components/doctors/SlotPicker.js
// Date + time picker. Booked slots are disabled and marked "Booked".

import { useMemo, useState } from "react";
import { keyOf, clock, hhmm, prettyDate } from "./BookingSteps";

const DAY_NAMES = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// hour ranges for each time-of-day group the therapist can offer
const PERIODS = {
  morning: { label: "Morning", from: 8, to: 12 },
  afternoon: { label: "Afternoon", from: 12, to: 17 },
  evening: { label: "Evening", from: 17, to: 21 },
};

// "17:00", "17:00:00" or "05:00 PM" -> minutes from midnight
function toMin(v) {
  const s = String(v || "").trim();
  let m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m) return +m[1] * 60 + +m[2];
  m = s.match(/^(\d{1,2}):(\d{2})\s*([AP]M)$/i);
  if (m) return ((+m[1] % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + +m[2];
  return null;
}

// true if [start, end) overlaps any booked slot on that date
function isBooked(booked, date, start, end) {
  const list = booked?.[date];
  if (!list?.length) return false;
  return list.some((b) => {
    const bs = toMin(b.start_time);
    const be = toMin(b.end_time);
    return bs != null && be != null && start < be && end > bs;
  });
}

export default function SlotPicker({ days = [], timeSlots = [], duration = 60, date, slot, onDate, onSlot, bookedSlots = {} }) {
  const todayKey = keyOf(new Date());
  const available = useMemo(() => new Set(days.filter((d) => d >= todayKey)), [days, todayKey]);

  // which periods to show (fallback: all)
  const periods = useMemo(() => {
    const picked = (timeSlots || []).map((t) => String(t).toLowerCase()).filter((t) => PERIODS[t]);
    return (picked.length ? picked : Object.keys(PERIODS)).map((k) => PERIODS[k]);
  }, [timeSlots]);

  // every slot of a day: [{ label, start, end, startLabel, endLabel, booked, period }]
  const slotsFor = (key) => {
    const now = new Date();
    const isToday = key === todayKey;
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const out = [];
    periods.forEach((p) => {
      for (let s = p.from * 60; s + duration <= p.to * 60; s += duration) {
        const e = s + duration;
        if (isToday && s <= nowMin) continue; // already started
        out.push({
          period: p.label,
          label: `${clock(s)} – ${clock(e)}`,
          start: hhmm(s),
          end: hhmm(e),
          startLabel: clock(s),
          endLabel: clock(e),
          booked: isBooked(bookedSlots, key, s, e),
        });
      }
    });
    return out;
  };

  // a date is pickable only if it still has at least one free slot
  const hasFree = (key) => slotsFor(key).some((s) => !s.booked);

  const first = date || [...available].sort()[0] || todayKey;
  const [view, setView] = useState(() => {
    const [y, m] = first.split("-").map(Number);
    return { y, m: m - 1 };
  });

  const cells = useMemo(() => {
    const lead = new Date(view.y, view.m, 1).getDay();
    const total = new Date(view.y, view.m + 1, 0).getDate();
    return [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  }, [view]);

  const shift = (n) =>
    setView((v) => {
      const d = new Date(v.y, v.m + n, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  const daySlots = date ? slotsFor(date) : [];
  const grouped = periods
    .map((p) => ({ label: p.label, items: daySlots.filter((s) => s.period === p.label) }))
    .filter((g) => g.items.length);

  return (
    <div className="mt-6 grid gap-6 md:grid-cols-[1fr_1px_1fr]">
      {/* calendar */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <p className="text-[15px] font-semibold text-slate-900">
            {MONTHS[view.m]} {view.y}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="grid h-9 w-9 place-items-center rounded-full text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50">
              ‹
            </button>
            <button type="button" onClick={() => shift(1)} aria-label="Next month" className="grid h-9 w-9 place-items-center rounded-full text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50">
              ›
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-y-1 text-center">
          {DAY_NAMES.map((d) => (
            <span key={d} className="pb-2 text-xs font-medium text-slate-400">
              {d}
            </span>
          ))}
          {cells.map((n, i) => {
            if (!n) return <span key={`e${i}`} />;
            const key = `${view.y}-${String(view.m + 1).padStart(2, "0")}-${String(n).padStart(2, "0")}`;
            const enabled = available.has(key) && hasFree(key);
            const selected = date === key;
            return (
              <div key={key} className="flex justify-center">
                <button
                  type="button"
                  disabled={!enabled}
                  onClick={() => {
                    onDate(key);
                    onSlot(null);
                  }}
                  className={`relative grid h-10 w-10 place-items-center rounded-xl text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    selected ? "bg-slate-900 text-white" : enabled ? "text-slate-900 hover:bg-slate-100" : "cursor-not-allowed text-slate-300"
                  }`}
                >
                  {n}
                  {enabled && !selected && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-primary-dark" />}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="hidden bg-slate-100 md:block" />

      {/* slots */}
      <div>
        {!date ? (
          <p className="pt-2 text-sm text-slate-500">Pick a date to see available times.</p>
        ) : (
          <>
            <p className="mb-4 text-[15px] font-semibold text-slate-900">{prettyDate(date)}</p>
            {grouped.length === 0 && <p className="text-sm text-slate-500">No times left on this day.</p>}
            {grouped.map((g) => (
              <div key={g.label} className="mb-5">
                <p className="mb-2 text-[13px] font-medium text-slate-400">{g.label}</p>
                <div className="grid grid-cols-2 gap-2.5">
                  {g.items.map((s) => {
                    const selected = !s.booked && slot === s.label;
                    return (
                      <button
                        key={s.label}
                        type="button"
                        disabled={s.booked}
                        aria-disabled={s.booked}
                        aria-pressed={selected}
                        onClick={() => !s.booked && onSlot(s)}
                        className={`rounded-xl px-3 py-3 text-center text-sm font-medium ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          s.booked
                            ? "cursor-not-allowed bg-slate-50 text-slate-300 ring-slate-100"
                            : selected
                            ? "bg-primary text-slate-900 ring-primary"
                            : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-400"
                        }`}
                      >
                        <span className={s.booked ? "line-through" : ""}>{s.label}</span>
                        {s.booked && (
                          <span className="mt-1 block text-[10px] font-semibold uppercase tracking-wide text-rose-400">Booked</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}