"use client";

// src/app/therapist/dashboard/extras.js
// Extra tabs for the therapist dashboard: recent activity, Earnings and Messages.
// All three use SAMPLE data for now (no endpoints for them yet). Swap the
// sample builders below for API calls when the backend is ready.

import { useEffect, useMemo, useRef, useState } from "react";

const P = {
  check: "M5 13l4 4L19 7",
  close: "M6 6l12 12M18 6L6 18",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
  clock: "M12 6v6l4 2M12 22a10 10 0 100-20 10 10 0 000 20z",
  video: "M3 7a2 2 0 012-2h9a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM16 10l5-3v10l-5-3",
  pin: "M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z",
  send: "M22 2L11 13M22 2l-7 20-4-9-9-4z",
  info: "M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-4M12 8h.01",
  back: "M15 18l-6-6 6-6",
};

function Ico({ d, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function Card({ title, action, children, className = "" }) {
  return (
    <section className={`min-w-0 rounded-3xl bg-white p-6 ring-1 ring-slate-200/70 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h3 className="text-lg font-bold tracking-tight text-slate-900">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function SampleNote({ children = "Sample data. Real sessions will show here once the bookings API is connected." }) {
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-100">
      <Ico d={P.info} className="mt-0.5 h-4 w-4 shrink-0" />
      {children}
    </p>
  );
}

/* ------------------------------ helpers + sample data ------------------------------ */

const pad = (n) => String(n).padStart(2, "0");
const ymdOffset = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const asDate = (s) => new Date(`${s}T00:00:00`);
const longDate = (s) => asDate(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const rupee = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
const initials = (name) => {
  const p = String(name || "?").trim().split(/\s+/);
  return `${p[0]?.[0] || "?"}${p.length > 1 ? p[p.length - 1][0] : ""}`.toUpperCase();
};
const feeOf = (t) => {
  const n = Number(String(t?.session_fee ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : 1000;
};

// Sessions this therapist has had with patients (sample, dated relative to today).
export function sampleSessions(t) {
  const fee = feeOf(t);
  const rows = [
    { o: -1, n: "Aravind Kumar", c: "Anxiety and stress", s: "06:00 PM", d: 45, m: "Online", st: "completed", paid: false },
    { o: -2, n: "Meera Subramanian", c: "Relationship challenges", s: "10:30 AM", d: 60, m: "In-Person", st: "completed", paid: false },
    { o: -3, n: "Karthik Raja", c: "Sleep problems", s: "08:00 PM", d: 45, m: "Online", st: "no-show", paid: false },
    { o: -5, n: "Divya Lakshmi", c: "Work burnout", s: "11:00 AM", d: 45, m: "Online", st: "completed", paid: true },
    { o: -8, n: "Aravind Kumar", c: "Anxiety and stress", s: "06:00 PM", d: 45, m: "Online", st: "completed", paid: true },
    { o: -9, n: "Sanjay Prakash", c: "Grief and loss", s: "05:00 PM", d: 60, m: "In-Person", st: "completed", paid: true },
    { o: -12, n: "Nandhini Ravi", c: "Self-esteem", s: "07:00 PM", d: 45, m: "Online", st: "completed", paid: true },
    { o: -15, n: "Aravind Kumar", c: "Anxiety and stress", s: "06:00 PM", d: 45, m: "Online", st: "completed", paid: true },
    { o: -19, n: "Meera Subramanian", c: "Relationship challenges", s: "10:30 AM", d: 60, m: "In-Person", st: "completed", paid: true },
    { o: -26, n: "Divya Lakshmi", c: "Work burnout", s: "11:00 AM", d: 45, m: "Online", st: "completed", paid: true },
    { o: -34, n: "Rohit Shankar", c: "Exam stress", s: "04:00 PM", d: 45, m: "Online", st: "completed", paid: true },
    { o: -41, n: "Nandhini Ravi", c: "Self-esteem", s: "07:00 PM", d: 45, m: "Online", st: "completed", paid: true },
  ];
  return rows.map((r, i) => ({
    id: i + 1,
    patient: r.n,
    concern: r.c,
    date: ymdOffset(r.o),
    start: r.s,
    duration: r.d,
    mode: r.m,
    status: r.st,
    amount: r.st === "completed" ? fee : 0,
    paid: r.st === "completed", // patients pay before the session is confirmed
  }));
}

/* ------------------------------ Recent activity (dashboard tab) ------------------------------ */

export function ActivityCard({ t, onSeeAll }) {
  const rows = useMemo(() => sampleSessions(t).slice(0, 6), [t]);
  const done = sampleSessions(t).filter((s) => s.status === "completed");
  const monthPrefix = ymdOffset(0).slice(0, 7);
  return (
    <Card
      title="Recent activity"
      action={
        onSeeAll && (
          <button onClick={onSeeAll} className="text-sm font-bold text-primary-dark hover:underline">
            See all sessions
          </button>
        )
      }
    >
      <div className="mb-5 grid grid-cols-3 gap-3">
        {[
          ["Sessions done", done.length],
          ["This month", done.filter((s) => s.date.startsWith(monthPrefix)).length],
          ["Patients seen", new Set(done.map((s) => s.patient)).size],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-slate-200/60">
            <p className="text-xs font-medium text-slate-500">{k}</p>
            <p className="text-2xl font-bold tabular-nums text-slate-900">{v}</p>
          </div>
        ))}
      </div>
      <ol className="relative space-y-5 border-l-2 border-slate-100 pl-6">
        {rows.map((s) => {
          const ok = s.status === "completed";
          return (
            <li key={s.id} className="relative">
              <span className={`absolute -left-[33px] top-0.5 grid h-5 w-5 place-items-center rounded-full ring-4 ring-white ${ok ? "bg-emerald-500 text-white" : "bg-rose-100 text-rose-600"}`}>
                <Ico d={ok ? P.check : P.close} className="h-3 w-3" />
              </span>
              <p className="text-sm text-slate-500">{ok ? "Session completed with" : "Missed session (no-show) with"}</p>
              <p className="font-bold text-slate-900">{s.patient}</p>
              <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <Ico d={P.calendar} className="h-4 w-4 text-slate-400" />
                  {longDate(s.date)}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Ico d={P.clock} className="h-4 w-4 text-slate-400" />
                  {s.start} · {s.duration} min
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Ico d={/person/i.test(s.mode) ? P.pin : P.video} className="h-4 w-4 text-slate-400" />
                  {s.mode.replace("-", " ")}
                </span>
              </p>
            </li>
          );
        })}
      </ol>
      <p className="mt-5 text-xs text-slate-400">Sample data until the bookings API is connected.</p>
    </Card>
  );
}

/* ------------------------------ Earnings tab ------------------------------ */

export function EarningsView({ t }) {
  const sessions = useMemo(() => sampleSessions(t), [t]);
  const [filter, setFilter] = useState("all");
  const done = sessions.filter((s) => s.status === "completed");
  const monthPrefix = ymdOffset(0).slice(0, 7);
  const thisMonth = done.filter((s) => s.date.startsWith(monthPrefix)).reduce((a, s) => a + s.amount, 0);
  const total = done.reduce((a, s) => a + s.amount, 0);
  const avg = done.length ? Math.round(total / done.length) : 0;
  const rows = done.filter((s) => filter === "all" || (filter === "month" ? s.date.startsWith(monthPrefix) : true));

  // last 6 weeks of earnings for the mini chart
  const weeks = Array.from({ length: 6 }, (_, i) => {
    const from = ymdOffset(-(6 - i) * 7);
    const to = ymdOffset(-(5 - i) * 7);
    const v = done.filter((s) => s.date > from && s.date <= to).reduce((a, s) => a + s.amount, 0);
    return { label: asDate(to).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), v };
  });
  const max = Math.max(1, ...weeks.map((w) => w.v));

  return (
    <div className="space-y-6">
      <SampleNote>Sample earnings, worked out from your session fee ({rupee(feeOf(t))}). Real numbers will show once the bookings API is connected.</SampleNote>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["This month", rupee(thisMonth)],
          ["Total earned", rupee(total)],
          ["Average per session", rupee(avg)],
          ["Paid sessions", done.length],
        ].map(([k, v]) => (
          <div key={k} className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/70">
            <p className="text-sm font-medium text-slate-500">{k}</p>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-slate-900">{v}</p>
          </div>
        ))}
      </div>

      <Card title="Weekly earnings">
        <div className="flex h-44 items-end gap-3 sm:gap-6">
          {weeks.map((w, i) => (
            <div key={w.label} className="group flex flex-1 flex-col items-center gap-2">
              <span className={`text-xs font-semibold tabular-nums ${i === weeks.length - 1 ? "text-primary-dark" : "text-slate-400 opacity-0 group-hover:opacity-100"}`}>{rupee(w.v)}</span>
              <div className={`w-full rounded-t-xl ${i === weeks.length - 1 ? "bg-primary" : "bg-primary-light group-hover:bg-primary/40"}`} style={{ height: `${Math.max(4, (w.v / max) * 130)}px` }} />
              <span className="text-xs text-slate-500">{w.label}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card
        title="Session payments"
        action={
          <div className="flex gap-1 rounded-full bg-slate-100 p-1">
            {["all", "month"].map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${filter === f ? "bg-white text-primary-dark shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
                {f === "all" ? "All" : "This month"}
              </button>
            ))}
          </div>
        }
      >
        <ul className="divide-y divide-slate-100">
          {rows.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-3.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary-light text-sm font-bold text-primary-dark">{initials(s.patient)}</span>
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate font-semibold text-slate-900">{s.patient}</p>
                <p className="truncate text-sm text-slate-500">
                  {longDate(s.date)} · {s.start} · {s.duration} min
                </p>
              </div>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">Paid</span>
              <span className="w-24 text-right font-bold tabular-nums text-slate-900">{rupee(s.amount)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/* ------------------------------ Messages tab ------------------------------ */

function sampleThreads() {
  const at = (mins) => new Date(Date.now() - mins * 60000).toISOString();
  return [
    {
      id: 1,
      name: "Aravind Kumar",
      unread: 2,
      messages: [
        { me: false, text: "Hi, thank you for yesterday's session. It really helped.", at: at(190) },
        { me: true, text: "Glad to hear that, Aravind. Try the breathing exercise we practised before bed.", at: at(150) },
        { me: false, text: "Will do. Can we keep the same time next week?", at: at(40) },
        { me: false, text: "6 PM on Thursday works best for me.", at: at(38) },
      ],
    },
    {
      id: 2,
      name: "Meera Subramanian",
      unread: 0,
      messages: [
        { me: false, text: "Should my partner join the next session too?", at: at(1500) },
        { me: true, text: "Yes, that would be helpful. Please book a couple session for the two of you.", at: at(1440) },
      ],
    },
    {
      id: 3,
      name: "Divya Lakshmi",
      unread: 1,
      messages: [{ me: false, text: "I might be 10 minutes late on Saturday, is that okay?", at: at(300) }],
    },
  ];
}

const timeLabel = (iso) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

export function MessagesView() {
  const [threads, setThreads] = useState(sampleThreads);
  const [activeId, setActiveId] = useState(null); // null = list view on mobile
  const [draft, setDraft] = useState("");
  const endRef = useRef(null);
  const active = threads.find((x) => x.id === activeId) || null;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [activeId, active?.messages.length]);

  const open = (id) => {
    setActiveId(id);
    setThreads((l) => l.map((x) => (x.id === id ? { ...x, unread: 0 } : x)));
  };

  const send = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !active) return;
    setThreads((l) => l.map((x) => (x.id === active.id ? { ...x, messages: [...x.messages, { me: true, text, at: new Date().toISOString() }] } : x)));
    setDraft("");
  };

  return (
    <div className="space-y-4">
      <SampleNote>Sample conversations. Messages you send here are not delivered yet; they will go to patients once messaging is connected.</SampleNote>
      <section className="grid h-[600px] min-h-0 overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200/70 md:grid-cols-[280px_1fr]">
        {/* Thread list */}
        <ul className={`min-h-0 overflow-y-auto border-r border-slate-100 ${active ? "hidden md:block" : ""}`}>
          {threads.map((x) => {
            const last = x.messages.at(-1);
            return (
              <li key={x.id}>
                <button onClick={() => open(x.id)} className={`flex w-full items-start gap-3 px-4 py-4 text-left transition hover:bg-slate-50 ${activeId === x.id ? "bg-primary-light/70" : ""}`}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-primary-light text-sm font-bold text-primary-dark">{initials(x.name)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-slate-900">{x.name}</span>
                      <span className="shrink-0 text-xs text-slate-400">{timeLabel(last.at)}</span>
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm text-slate-500">
                        {last.me ? "You: " : ""}
                        {last.text}
                      </span>
                      {x.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-slate-900">{x.unread}</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Conversation */}
        <div className={`min-h-0 flex-col ${active ? "flex" : "hidden md:flex"}`}>
          {active ? (
            <>
              <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-3.5">
                <button onClick={() => setActiveId(null)} aria-label="Back" className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100 md:hidden">
                  <Ico d={P.back} />
                </button>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-primary-light text-sm font-bold text-primary-dark">{initials(active.name)}</span>
                <p className="font-bold text-slate-900">{active.name}</p>
              </div>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50/60 px-5 py-5">
                {active.messages.map((m, i) => (
                  <div key={i} className={`flex ${m.me ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${m.me ? "rounded-br-md bg-primary text-slate-900" : "rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200"}`}>
                      <p className="whitespace-pre-line [overflow-wrap:anywhere]">{m.text}</p>
                      <p className={`mt-1 text-right text-[11px] ${m.me ? "text-slate-800" : "text-slate-400"}`}>{timeLabel(m.at)}</p>
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
              <form onSubmit={send} className="flex items-center gap-2 border-t border-slate-100 p-3">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Message ${active.name.split(" ")[0]}…`}
                  className="w-full rounded-full bg-slate-50 px-4 py-2.5 text-sm outline-none ring-1 ring-slate-200 focus:bg-white focus:ring-2 focus:ring-primary"
                />
                <button type="submit" disabled={!draft.trim()} aria-label="Send" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:opacity-50">
                  <Ico d={P.send} />
                </button>
              </form>
            </>
          ) : (
            <div className="grid flex-1 place-items-center p-6 text-center text-slate-500">
              <p>Pick a conversation to read it.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
