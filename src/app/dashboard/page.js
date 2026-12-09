"use client";

// src/app/admin/(panel)/dashboard/page.js
// URL: /admin/dashboard
// Numbers below are sample data — swap them for your API responses later.

import { useEffect, useState } from "react";
import { appFont as inter } from "@/app/fonts";


const STATS = [
  { label: "Patients today", value: "1,284", change: "+8.2%", up: true },
  { label: "Appointments", value: "128", change: "+12%", up: true },
  { label: "Bed occupancy", value: "78%", change: "+3%", up: true },
  { label: "Revenue", value: "₹8.4L", change: "-2.1%", up: false },
];

const QUEUE = [
  { name: "Ananya R.", doctor: "Dr. Mehta · Cardiology", time: "10:30 AM", status: "In consult" },
  { name: "Karthik S.", doctor: "Dr. Iyer · Pediatrics", time: "10:45 AM", status: "Waiting" },
  { name: "Meera P.", doctor: "Dr. Rao · Orthopedics", time: "11:00 AM", status: "Checked in" },
  { name: "Rahul V.", doctor: "Dr. Nair · Radiology", time: "11:15 AM", status: "Completed" },
  { name: "Divya K.", doctor: "Dr. Sharma · Dermatology", time: "11:30 AM", status: "Booked" },
];

const WARDS = [
  { name: "Cardiology", pct: 85 },
  { name: "Pediatrics", pct: 62 },
  { name: "Orthopedics", pct: 74 },
  { name: "Neurology", pct: 48 },
];

const REVENUE = [
  { day: "Mon", value: 92 },
  { day: "Tue", value: 118 },
  { day: "Wed", value: 104 },
  { day: "Thu", value: 142 },
  { day: "Fri", value: 128 },
  { day: "Sat", value: 186 },
  { day: "Sun", value: 134 },
];

const APPOINTMENTS = [
  { id: "APT-1042", patient: "Sneha T.", doctor: "Dr. Menon", dept: "Gynecology", time: "12:00 PM", fee: "₹850", status: "Booked" },
  { id: "APT-1041", patient: "Vikram N.", doctor: "Dr. Das", dept: "ENT", time: "12:15 PM", fee: "₹600", status: "Waiting" },
  { id: "APT-1040", patient: "Lakshmi B.", doctor: "Dr. Kumar", dept: "General Medicine", time: "12:30 PM", fee: "₹500", status: "In consult" },
  { id: "APT-1039", patient: "Suresh G.", doctor: "Dr. Reddy", dept: "Cardiology", time: "12:45 PM", fee: "₹800", status: "Booked" },
  { id: "APT-1038", patient: "Pooja H.", doctor: "Dr. Iyer", dept: "Pediatrics", time: "01:00 PM", fee: "₹600", status: "Checked in" },
];

const STATUS_STYLES = {
  "In consult": "bg-primary-light text-primary-dark",
  Waiting: "bg-amber-50 text-amber-600",
  "Checked in": "bg-sky-50 text-sky-600",
  Completed: "bg-emerald-50 text-emerald-600",
  Booked: "bg-slate-100 text-slate-600",
};

export default function DashboardPage() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    const raw = localStorage.getItem("user") || sessionStorage.getItem("user");
    try {
      setUser(raw ? JSON.parse(raw) : null);
    } catch {
      setUser(null);
    }
  }, []);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const maxRevenue = Math.max(...REVENUE.map((r) => r.value));

  return (
    // Applied Inter font to the entire dashboard wrapper
    <div className={`${inter.className} mx-auto max-w-9xl space-y-6`}>
      {/* Heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-dark">
            Overview
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {greeting}, {user?.name || "Admin"} 👋
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Here&apos;s what&apos;s happening across your hospital today.
          </p>
        </div>
        <button className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-primary-dark hover:text-white">
          + New appointment
        </button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STATS.map((s) => (
          <div key={s.label} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{s.label}</p>
            <div className="mt-3 flex items-end justify-between">
              <p className="text-3xl font-extrabold tracking-tight text-slate-900">{s.value}</p>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  s.up ? "bg-primary-light text-primary-dark" : "bg-red-50 text-red-600"
                }`}
              >
                {s.change}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Queue + beds */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Patient queue"
          action={<a href="#" className="text-sm font-medium text-primary-dark hover:underline">View all</a>}
        >
          <ul className="divide-y divide-slate-100">
            {QUEUE.map((q) => (
              <li key={q.name} className="flex items-center gap-3 py-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">
                  {q.name[0]}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">{q.name}</p>
                  <p className="truncate text-xs text-slate-500">{q.doctor}</p>
                </div>
                <span className="hidden text-sm font-medium text-slate-700 sm:block">{q.time}</span>
                <StatusPill status={q.status} />
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Bed occupancy">
          <div className="flex items-center gap-5">
            <Ring pct={78} />
            <div className="text-sm">
              <p><span className="font-bold text-slate-900">156</span> <span className="text-slate-500">occupied</span></p>
              <p><span className="font-bold text-slate-900">44</span> <span className="text-slate-500">available</span></p>
            </div>
          </div>
          <div className="mt-6 space-y-4">
            {WARDS.map((w) => (
              <div key={w.name}>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="font-medium text-slate-700">{w.name}</span>
                  <span className="text-slate-500">{w.pct}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div className="h-2 rounded-full bg-primary" style={{ width: `${w.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Revenue chart */}
      <Card
        title="Weekly revenue"
        action={<span className="text-xs text-slate-500">Mon – Sun · ₹ in thousands</span>}
      >
        <div className="flex h-56 items-end gap-3 sm:gap-5">
          {REVENUE.map((r) => {
            const top = r.value === maxRevenue;
            return (
              <div key={r.day} className="group flex flex-1 flex-col items-center gap-2">
                <span className={`text-xs font-semibold ${top ? "text-primary-dark" : "text-slate-400 opacity-0 group-hover:opacity-100"}`}>
                  ₹{r.value}K
                </span>
                <div
                  className={`w-full rounded-t-lg transition ${
                    top ? "bg-primary" : "bg-primary-light group-hover:bg-primary/40"
                  }`}
                  style={{ height: `${(r.value / maxRevenue) * 170}px` }}
                />
                <span className="text-xs text-slate-500">{r.day}</span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Appointments table */}
      <Card
        title="Recent appointments"
        action={<a href="#" className="text-sm font-medium text-primary-dark hover:underline">See all</a>}
        noPad
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-y border-slate-100 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3 font-semibold">ID</th>
                <th className="px-5 py-3 font-semibold">Patient</th>
                <th className="px-5 py-3 font-semibold">Doctor</th>
                <th className="px-5 py-3 font-semibold">Department</th>
                <th className="px-5 py-3 font-semibold">Time</th>
                <th className="px-5 py-3 font-semibold">Fee</th>
                <th className="px-5 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {APPOINTMENTS.map((a) => (
                <tr key={a.id} className="transition hover:bg-slate-50/60">
                  <td className="px-5 py-3.5 font-medium text-slate-500">{a.id}</td>
                  <td className="px-5 py-3.5 font-semibold text-slate-900">{a.patient}</td>
                  <td className="px-5 py-3.5 text-slate-700">{a.doctor}</td>
                  <td className="px-5 py-3.5 text-slate-500">{a.dept}</td>
                  <td className="px-5 py-3.5 text-slate-700">{a.time}</td>
                  <td className="px-5 py-3.5 font-medium text-slate-900">{a.fee}</td>
                  <td className="px-5 py-3.5"><StatusPill status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Card({ title, action, children, className = "", noPad = false }) {
  return (
    <section className={`rounded-2xl border border-slate-100 bg-white shadow-sm ${className}`}>
      <div className="flex items-center justify-between px-5 pt-5 pb-3">
        <h2 className="text-base font-bold text-slate-900">{title}</h2>
        {action}
      </div>
      <div className={noPad ? "pb-2" : "px-5 pb-5"}>{children}</div>
    </section>
  );
}

function StatusPill({ status }) {
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[status] || STATUS_STYLES.Booked}`}>
      {status}
    </span>
  );
}

function Ring({ pct }) {
  const r = 38;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-24 w-24 shrink-0">
      <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#e2e8f0" strokeWidth="10" />
        <circle
          cx="50" cy="50" r={r} fill="none" stroke="var(--color-primary)" strokeWidth="10"
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (pct / 100) * c}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xl font-extrabold text-slate-900">
        {pct}%
      </span>
    </div>
  );
}