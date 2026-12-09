"use client";

// src/components/sections/AppointmentTicker.js
// Home page "Live · Latest appointments" strip: two moving rows, always 20 cards (10 + 10).
//
// Data: GET {API}/live-appointments  (no login needed)
//   stats: { total_booked_today, in_queue, active_departments }
//   data:  [{ booking_id, patient_name, patient_initial, therapist_name, department,
//             booking_date: "10 Dec 2026", time: "08:00 PM", status: "Booked", status_color }]
//
// Real bookings come first. Sample cards only fill the gaps up to 20, so with 3 real bookings
// you see 3 real + 17 samples; every new real booking replaces one sample, and at 20 real
// bookings no samples are left. Real cards alternate top row / bottom row, so both rows fill
// up evenly. The list refreshes every minute.

import { useEffect, useMemo, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";
const LIVE_PATH = "/live-appointments";
const TOTAL = 20;
const REFRESH_MS = 60_000;

// Sample cards (used only to fill the empty places)
const SAMPLES = [
  { name: "Ananya R.", doc: "Dr. Mehta", dept: "Cardiology", time: "10:30 AM", status: "In consult" },
  { name: "Sneha T.", doc: "Dr. Menon", dept: "Gynecology", time: "12:00 PM", status: "Booked" },
  { name: "Karthik S.", doc: "Dr. Iyer", dept: "Pediatrics", time: "10:45 AM", status: "Waiting" },
  { name: "Vikram N.", doc: "Dr. Das", dept: "ENT", time: "12:15 PM", status: "Waiting" },
  { name: "Meera P.", doc: "Dr. Rao", dept: "Orthopedics", time: "11:00 AM", status: "Checked in" },
  { name: "Lakshmi B.", doc: "Dr. Kumar", dept: "General Medicine", time: "12:30 PM", status: "In consult" },
  { name: "Rahul V.", doc: "Dr. Nair", dept: "Radiology", time: "11:15 AM", status: "Completed" },
  { name: "Suresh G.", doc: "Dr. Reddy", dept: "Cardiology", time: "12:45 PM", status: "Booked" },
  { name: "Divya K.", doc: "Dr. Sharma", dept: "Dermatology", time: "11:30 AM", status: "Booked" },
  { name: "Pooja H.", doc: "Dr. Iyer", dept: "Pediatrics", time: "01:00 PM", status: "Checked in" },
  { name: "Arjun M.", doc: "Dr. Pillai", dept: "Neurology", time: "11:45 AM", status: "Checked in" },
  { name: "Naveen C.", doc: "Dr. Rao", dept: "Orthopedics", time: "01:15 PM", status: "Completed" },
  { name: "Kavya S.", doc: "Dr. Joseph", dept: "Psychiatry", time: "02:00 PM", status: "Booked" },
  { name: "Harish P.", doc: "Dr. Varma", dept: "Psychology", time: "02:15 PM", status: "Waiting" },
  { name: "Nisha A.", doc: "Dr. Thomas", dept: "Counselling", time: "02:30 PM", status: "In consult" },
  { name: "Ramesh K.", doc: "Dr. Bose", dept: "Neurology", time: "02:45 PM", status: "Checked in" },
  { name: "Fathima Z.", doc: "Dr. Khan", dept: "Psychiatry", time: "03:00 PM", status: "Booked" },
  { name: "Gautham R.", doc: "Dr. Mehta", dept: "Cardiology", time: "03:15 PM", status: "Completed" },
  { name: "Priya D.", doc: "Dr. Nair", dept: "Counselling", time: "03:30 PM", status: "Waiting" },
  { name: "Ajay V.", doc: "Dr. Menon", dept: "General Medicine", time: "03:45 PM", status: "Booked" },
].map((a, i) => ({ ...a, id: `sample-${i}`, initial: a.name[0], when: "" }));

const SAMPLE_STATS = { booked: 128, queue: 42, departments: 6 };

// Status pill colours (matched to the site's teal theme). A status the site doesn't know
// falls back to the server's status_color.
const PILL = {
  booked: "bg-slate-100 text-slate-600",
  confirmed: "bg-slate-100 text-slate-600",
  "checked in": "bg-sky-50 text-sky-700",
  "in consult": "bg-primary-light text-primary-dark",
  completed: "bg-emerald-50 text-emerald-700",
  waiting: "bg-amber-50 text-amber-700",
  pending: "bg-amber-50 text-amber-700",
  draft: "bg-amber-50 text-amber-700",
  cancelled: "bg-rose-50 text-rose-600",
};

// Public page: show "Gokul R." instead of a full name (first name + first letter of the last name)
function shortName(full) {
  const parts = String(full || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Patient";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

// "10 Dec 2026" -> "Today" / "Tomorrow" / "10 Dec"
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
function dayLabel(s) {
  const m = String(s || "").match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (!m) return "";
  const mon = MONTHS.indexOf(m[2].toLowerCase());
  if (mon < 0) return "";
  const d = new Date(Number(m[3]), mon, Number(m[1]));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((d - today) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return `${Number(m[1])} ${m[2][0].toUpperCase()}${m[2].slice(1, 3).toLowerCase()}`;
}

function fromApi(a, i) {
  const doc = String(a.therapist_name || "").trim();
  return {
    id: `live-${a.booking_id ?? i}`,
    name: shortName(a.patient_name),
    initial: (a.patient_initial || a.patient_name || "P")[0].toUpperCase(),
    doc: doc ? (/^dr\.?\s/i.test(doc) ? doc : `Dr. ${doc}`) : "",
    dept: a.department || "",
    time: a.time || "",
    when: dayLabel(a.booking_date),
    status: a.status || "Booked",
    color: a.status_color || "",
  };
}

function ApptCard({ a }) {
  const pill = PILL[String(a.status).toLowerCase()];
  return (
    <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">{a.initial}</span>
      <div className="min-w-[9.5rem]">
        <p className="text-[14px] font-bold text-slate-800">{a.name}</p>
        <p className="text-xs text-slate-400">
          {[a.doc, a.dept].filter(Boolean).join(" · ")}
        </p>
      </div>
      <div className="text-right">
        <p className="whitespace-nowrap text-xs font-bold text-slate-700">
          {a.when && <span className="font-semibold text-slate-400">{a.when} · </span>}
          {a.time}
        </p>
        <span
          className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pill || "text-slate-700"}`}
          style={pill ? undefined : { backgroundColor: a.color || "#F3F4F6" }}
        >
          {a.status}
        </span>
      </div>
    </div>
  );
}

export default function AppointmentTicker() {
  const [live, setLive] = useState(null); // { stats, list } from the API, or null until loaded

  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.hidden) return; // don't poll from a background tab
      fetch(`${API}${LIVE_PATH}`, { headers: { Accept: "application/json" } })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (!alive || !j || j.status === false || j.status === "error") return;
          setLive({ stats: j.stats || {}, list: Array.isArray(j.data) ? j.data.map(fromApi) : [] });
        })
        .catch(() => {
          /* keep showing what we have */
        });
    };
    load();
    const id = setInterval(load, REFRESH_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  // 20 cards: real ones first, samples only for the remaining places
  const [rowA, rowB] = useMemo(() => {
    const real = (live?.list || []).slice(0, TOTAL);
    const cards = [...real, ...SAMPLES.slice(0, TOTAL - real.length)];
    // alternate top / bottom so each new real booking lands in the next free place
    return [cards.filter((_, i) => i % 2 === 0), cards.filter((_, i) => i % 2 === 1)];
  }, [live]);

  const s = live?.stats;
  const stats = s
    ? { booked: s.total_booked_today ?? 0, queue: s.in_queue ?? 0, departments: s.active_departments ?? 0 }
    : SAMPLE_STATS;

  return (
    <section className="relative mt-20 border-y border-slate-200 bg-white/70 py-10">
      <div className="mx-auto mb-7 flex max-w-6xl flex-col items-center gap-2 px-5 text-center">
        <span className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.2em] text-slate-500">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-primary-dark" />
          </span>
          Live · Latest appointments across your hospital
        </span>
        <p className="text-sm text-slate-400">
          <b className="text-slate-700 tabular-nums">{stats.booked}</b> booked today · <b className="text-slate-700 tabular-nums">{stats.queue}</b> in queue ·{" "}
          <b className="text-slate-700 tabular-nums">{stats.departments}</b> {stats.departments === 1 ? "department" : "departments"} active
        </p>
      </div>

      <div className="marquee-pause space-y-4 overflow-hidden">
        <div className="flex w-max animate-marquee gap-4">
          {[...rowA, ...rowA].map((a, i) => (
            <ApptCard key={`a-${a.id}-${i}`} a={a} />
          ))}
        </div>
        <div className="flex w-max animate-marquee-rev gap-4">
          {[...rowB, ...rowB].map((a, i) => (
            <ApptCard key={`b-${a.id}-${i}`} a={a} />
          ))}
        </div>
      </div>
    </section>
  );
}