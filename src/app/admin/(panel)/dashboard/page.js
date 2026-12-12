"use client";

// src/app/admin/(panel)/dashboard/page.js
// URL: /admin/dashboard
// Data: GET /admin/dashboard

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { appFont as inter } from "@/app/fonts";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://api.crazystory.in/api";

const num = (v) => (v == null || v === "" || isNaN(Number(v)) ? 0 : Number(v));

// 840000 -> ₹8.4L, 9000 -> ₹9K
const compactInr = (v) => {
  const n = num(v);
  if (n >= 10000000) return `₹${+(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000) return `₹${+(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${+(n / 1000).toFixed(1)}K`;
  return `₹${n}`;
};

const inr = (v) => "₹" + num(v).toLocaleString("en-IN", { maximumFractionDigits: 2 });

const pct = (v) => {
  const n = num(v);
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
};

const signed = (v) => {
  const n = num(v);
  return `${n >= 0 ? "+" : ""}${n}`;
};

// "10:30:00" -> "10:30 AM"
const fmtTime = (t) => {
  if (!t) return "-";
  const [hh, mm] = String(t).split(":");
  const h = Number(hh);
  if (isNaN(h)) return String(t);
  return `${String(h % 12 || 12).padStart(2, "0")}:${mm || "00"} ${h >= 12 ? "PM" : "AM"}`;
};

// backend status -> label shown in the UI
const STATUS_LABELS = {
  confirmed: "Confirmed",
  pending: "Pending",
  pending_approval: "Awaiting approval",
  disputed: "Disputed",
  completed: "Completed",
  cancelled: "Cancelled",
};

const STATUS_STYLES = {
  confirmed: "bg-primary-light text-primary-dark",
  pending: "bg-amber-50 text-amber-600",
  pending_approval: "bg-sky-50 text-sky-600",
  disputed: "bg-red-50 text-red-600",
  completed: "bg-emerald-50 text-emerald-600",
  cancelled: "bg-slate-100 text-slate-500",
};

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token") || sessionStorage.getItem("token");
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null); // { stats, queue, weekly, recent }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const raw = localStorage.getItem("user") || sessionStorage.getItem("user");
    try {
      setUser(raw ? JSON.parse(raw) : null);
    } catch {
      setUser(null);
    }
  }, []);

  // GET /admin/dashboard
  const load = useCallback(async () => {
    const token = getToken();
    if (!token) {
      router.replace("/admin/login");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/admin/dashboard`, {
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        router.replace("/admin/login");
        return;
      }
      let json = null;
      try {
        json = await res.json();
      } catch {
        /* non-JSON response */
      }
      if (!res.ok || json?.status === false) throw new Error(json?.message || `Request failed (${res.status})`);
      setData({
        stats: json?.stats || {},
        queue: Array.isArray(json?.patient_queue) ? json.patient_queue : [],
        weekly: Array.isArray(json?.weekly_revenue) ? json.weekly_revenue : [],
        recent: Array.isArray(json?.recent_appointments) ? json.recent_appointments : [],
      });
    } catch (e) {
      setError(e?.message || "Couldn't load the dashboard.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  /* ---------- loading / error ---------- */
  if (loading && !data) {
    return (
      <div className={`${inter.className} mx-auto max-w-9xl space-y-6`}>
        <div className="h-10 w-72 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white ring-1 ring-slate-100" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl bg-white ring-1 ring-slate-100" />
        <div className="h-72 animate-pulse rounded-2xl bg-white ring-1 ring-slate-100" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className={`${inter.className} mx-auto max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center`}>
        <p className="font-semibold text-slate-900">Couldn&apos;t load the dashboard</p>
        <p className="mt-1 text-sm text-slate-500">{error}</p>
        <button
          type="button"
          onClick={load}
          className="mt-5 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white"
        >
          Try again
        </button>
      </div>
    );
  }

  const { stats, queue, weekly, recent } = data;

  const STATS = [
    { label: "Patients today", value: num(stats.patients_today).toLocaleString("en-IN"), change: pct(stats.patients_change), up: num(stats.patients_change) >= 0 },
    { label: "Appointments", value: num(stats.appointments).toLocaleString("en-IN"), change: pct(stats.appointments_change), up: num(stats.appointments_change) >= 0 },
    { label: "Doctors on duty", value: num(stats.doctors_on_duty).toLocaleString("en-IN"), change: signed(stats.doctors_change), up: num(stats.doctors_change) >= 0 },
    { label: "Revenue", value: compactInr(stats.revenue), change: pct(stats.revenue_change), up: num(stats.revenue_change) >= 0 },
  ];

  const maxRevenue = Math.max(0, ...weekly.map((r) => num(r.revenue)));

  return (
    <div className={`${inter.className} mx-auto max-w-9xl space-y-6`}>
      {/* Heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-dark">Overview</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {greeting}, {user?.name || "Admin"} 👋
          </h1>
          <p className="mt-1 text-sm text-slate-500">Here&apos;s what&apos;s happening across your platform today.</p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-primary-dark hover:text-white disabled:opacity-60"
        >
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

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

      {/* Patient queue */}
      <div className="grid grid-cols-1 gap-4">
        <Card title="Patient queue" action={<a href="#" className="text-sm font-medium text-primary-dark hover:underline">View all</a>}>
          {queue.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">No patients in the queue.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {queue.map((q) => (
                <li key={q.id} className="flex items-center gap-3 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">
                    {(q.patient_name || "?")[0]}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{q.patient_name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {q.therapist_name}
                      {q.specialty ? ` · ${q.specialty}` : ""}
                    </p>
                  </div>
                  <span className="hidden text-sm font-medium text-slate-700 sm:block">{fmtTime(q.start_time)}</span>
                  <StatusPill status={q.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Revenue chart */}
      <Card title="Weekly revenue" action={<span className="text-xs text-slate-500">Mon – Sun</span>}>
        {weekly.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-400">No revenue data yet.</p>
        ) : (
          <div className="flex h-56 items-end gap-3 sm:gap-5">
            {weekly.map((r) => {
              const v = num(r.revenue);
              const top = maxRevenue > 0 && v === maxRevenue;
              const h = maxRevenue > 0 ? Math.max((v / maxRevenue) * 170, v > 0 ? 6 : 3) : 3;
              return (
                <div key={r.date || r.day} className="group flex flex-1 flex-col items-center gap-2">
                  <span className={`text-xs font-semibold ${top ? "text-primary-dark" : "text-slate-400 opacity-0 group-hover:opacity-100"}`}>
                    {compactInr(v)}
                  </span>
                  <div
                    className={`w-full rounded-t-lg transition ${top ? "bg-primary" : "bg-primary-light group-hover:bg-primary/40"}`}
                    style={{ height: `${h}px` }}
                  />
                  <span className="text-xs text-slate-500">{r.day}</span>
                </div>
              );
            })}
          </div>
        )}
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
                <th className="px-5 py-3 font-semibold">Specialty</th>
                <th className="px-5 py-3 font-semibold">Time</th>
                <th className="px-5 py-3 font-semibold">Fee</th>
                <th className="px-5 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recent.map((a) => (
                <tr key={a.booking_id} className="transition hover:bg-slate-50/60">
                  <td className="px-5 py-3.5 font-medium text-slate-500">{a.booking_reference}</td>
                  <td className="px-5 py-3.5 font-semibold text-slate-900">{a.patient_name}</td>
                  <td className="px-5 py-3.5 text-slate-700">{a.therapist_name}</td>
                  <td className="px-5 py-3.5 text-slate-500">{a.specialty || "-"}</td>
                  <td className="px-5 py-3.5 text-slate-700">{fmtTime(a.start_time)}</td>
                  <td className="px-5 py-3.5 font-medium text-slate-900">{inr(a.fee)}</td>
                  <td className="px-5 py-3.5">
                    <StatusPill status={a.status} />
                  </td>
                </tr>
              ))}
              {recent.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                    No recent appointments.
                  </td>
                </tr>
              )}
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
  const key = String(status || "").toLowerCase();
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[key] || "bg-slate-100 text-slate-600"}`}>
      {STATUS_LABELS[key] || status || "-"}
    </span>
  );
}