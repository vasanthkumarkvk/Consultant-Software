"use client";

// src/app/therapist/dashboard/DatePicker.js
// Multi-month calendar: pick the exact dates you are available inside from..to.
// Dates that already have a booking (lockedDates) are shown with a lock, can't be
// clicked, and are never removed by Select weekdays / Select all / Clear.
//
// Props:
//   from, to        "YYYY-MM-DD"
//   selected        array of "YYYY-MM-DD"
//   lockedDates     array of "YYYY-MM-DD" that have a booking
//   onChange(next)  receives the new selected array (locked dates are always included)

import { useMemo } from "react";

const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => new Date(`${s}T00:00:00`);
const short = (s) => parse(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

const LOCK = "M5 11h14a2 2 0 012 2v7a2 2 0 01-2 2H5a2 2 0 01-2-2v-7a2 2 0 012-2zM7 11V7a5 5 0 0110 0v4";

function rangeDays(from, to) {
  const out = [];
  if (!from || !to) return out;
  const end = parse(to);
  for (let d = parse(from); d <= end && out.length < 366; d.setDate(d.getDate() + 1)) out.push(ymd(d));
  return out;
}

export default function DatePicker({ from, to, selected = [], lockedDates = [], onChange }) {
  const today = ymd(new Date());
  const locked = useMemo(() => [...new Set(lockedDates)].sort(), [lockedDates]);
  const lockedSet = useMemo(() => new Set(locked), [locked]);
  const picked = useMemo(() => new Set(selected), [selected]);
  const inRange = useMemo(() => rangeDays(from, to), [from, to]);
  const allowed = useMemo(() => new Set(inRange), [inRange]);

  const months = useMemo(() => {
    const out = [];
    inRange.forEach((d) => {
      const key = d.slice(0, 7);
      if (!out.includes(key)) out.push(key);
    });
    return out;
  }, [inRange]);

  // Booked dates can never be dropped, whatever the user clicks.
  const commit = (next) => onChange([...new Set([...next, ...locked])].sort());

  const toggle = (d) => {
    if (lockedSet.has(d)) return;
    commit(picked.has(d) ? selected.filter((x) => x !== d) : [...selected, d]);
  };

  const future = inRange.filter((d) => d >= today);
  const weekdays = () => commit(future.filter((d) => ![0, 6].includes(parse(d).getDay())));
  const selectAll = () => commit(future);
  const clear = () => commit([]);

  if (!inRange.length) {
    return <p className="rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-400 ring-1 ring-slate-200/70">Pick a start and end date to see the calendar.</p>;
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-xs font-bold">
        <button type="button" onClick={weekdays} className="text-primary-dark hover:underline">
          Select weekdays
        </button>
        <button type="button" onClick={selectAll} className="text-primary-dark hover:underline">
          Select all
        </button>
        <button type="button" onClick={clear} className="text-slate-400 hover:underline">
          Clear
        </button>
        <span className="ml-auto rounded-full bg-primary-light px-3 py-1 text-primary-dark">{selected.length} selected</span>
      </div>

      {locked.length > 0 && (
        <div role="note" className="mb-4 flex items-start gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true">
            <path d={LOCK} />
          </svg>
          <p>
            <span className="font-bold">{locked.length === 1 ? "1 date is booked" : `${locked.length} dates are booked`}: </span>
            {locked.map(short).join(", ")}. A patient has paid for {locked.length === 1 ? "it" : "them"}, so {locked.length === 1 ? "it stays" : "they stay"} open.
          </p>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {months.map((m) => {
          const [y, mo] = m.split("-").map(Number);
          const first = new Date(y, mo - 1, 1);
          const count = new Date(y, mo, 0).getDate();
          const cells = [...Array(first.getDay()).fill(null), ...Array.from({ length: count }, (_, i) => `${m}-${pad(i + 1)}`)];
          return (
            <div key={m} className="rounded-3xl bg-slate-50 p-4 ring-1 ring-slate-200/70">
              <p className="mb-3 text-sm font-extrabold text-slate-900">{first.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</p>
              <div className="grid grid-cols-7 gap-1 text-center">
                {["S", "M", "T", "W", "T", "F", "S"].map((w, i) => (
                  <span key={i} className="pb-1 text-[11px] font-bold text-slate-400">
                    {w}
                  </span>
                ))}
                {cells.map((d, i) => {
                  if (!d) return <span key={`e${i}`} />;
                  const isLocked = lockedSet.has(d);
                  const on = picked.has(d);
                  const ok = allowed.has(d);
                  // past dates can only be un-selected, not added
                  const disabled = isLocked || !ok || (d < today && !on);
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={disabled}
                      aria-pressed={on}
                      aria-label={isLocked ? `${short(d)}, booked` : short(d)}
                      title={isLocked ? "A patient has booked this date, so it can't be changed" : undefined}
                      onClick={() => toggle(d)}
                      className={`relative aspect-square rounded-xl text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        isLocked
                          ? "cursor-not-allowed bg-amber-100 text-amber-900 ring-2 ring-amber-300"
                          : on
                          ? "bg-primary text-slate-900 shadow-[0_6px_14px_-8px_rgba(149,139,217,0.8)]"
                          : ok && d >= today
                          ? "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-primary-light"
                          : "cursor-not-allowed text-slate-300"
                      }`}
                    >
                      {Number(d.slice(8))}
                      {isLocked && (
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-white p-0.5 text-amber-700 ring-1 ring-amber-200"
                          aria-hidden="true"
                        >
                          <path d={LOCK} />
                        </svg>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}