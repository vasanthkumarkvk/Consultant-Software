"use client";

// src/app/admin/(panel)/reports/page.js
// URL: /admin/reports: monthly trends, specialty split and downloadable reports (CSV).
// Data: GET /admin/reports/overview

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FONT, ICONS, Card, PageHeader, GhostButton, Stats, Svg, Tabs, downloadCsv, inr } from "../_components/ui";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://api.crazystory.in/api";

const num = (v) => (v == null || v === "" || isNaN(Number(v)) ? 0 : Number(v));

// ₹6.3K / ₹2.4L style label for chart bars
const compactInr = (v) => {
  const n = num(v);
  if (n >= 10000000) return `₹${+(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000) return `₹${+(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${+(n / 1000).toFixed(1)}K`;
  return `₹${n}`;
};

const plain = (v) => num(v).toLocaleString("en-IN");

const pct = (v) => {
  const n = num(v);
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
};

// metric id -> label + how to show the value
const METRICS = {
  revenue: { label: "Revenue", fmt: compactInr },
  sessions: { label: "Sessions", fmt: plain },
  patients: { label: "Patients", fmt: plain },
};

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token") || sessionStorage.getItem("token");
}

export default function ReportsPage() {
  const router = useRouter();

  const [metric, setMetric] = useState("revenue");
  const [data, setData] = useState(null); // { stats, trend, specialties }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // GET /admin/reports/overview
  const load = useCallback(async () => {
    const token = getToken();
    if (!token) {
      router.replace("/admin/login");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/admin/reports/overview`, {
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
        trend: Array.isArray(json?.trend) ? json.trend : [],
        specialties: Array.isArray(json?.specialties) ? json.specialties : [],
      });
    } catch (e) {
      setError(e?.message || "Couldn't load reports.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  /* ---------- loading / error ---------- */
  if (loading && !data) {
    return (
      <div className={`${FONT} mx-auto space-y-6`}>
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className={`${FONT} mx-auto max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center`}>
        <p className="font-semibold text-slate-900">Couldn&apos;t load reports</p>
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

  const { stats, trend, specialties } = data;

  const m = METRICS[metric];
  const labels = trend.map((t) => t.month);
  const values = trend.map((t) => num(t[metric]));
  const max = Math.max(0, ...values);
  const last = values.at(-1) ?? 0;
  const change = num(stats[`${metric}_change`]);

  const specMax = Math.max(0, ...specialties.map((s) => num(s.revenue)));
  const topSpecialty = specialties[0]?.specialty;

  // CSV exports
  const trendRows = trend.map((t) => ({ month: t.month, year: t.year, revenue: num(t.revenue), sessions: num(t.sessions), patients: num(t.patients) }));
  const specialtyRows = specialties.map((s) => ({ specialty: s.specialty, revenue: num(s.revenue), sessions: num(s.sessions), percentage: num(s.percentage) }));

  const REPORTS = [
    { name: "Monthly summary", desc: "Revenue, sessions and patients per month", file: "monthly-summary.csv", rows: () => trendRows },
    { name: "Specialty performance", desc: "Revenue and sessions per specialty", file: "specialty-performance.csv", rows: () => specialtyRows },
    { name: "Revenue trend", desc: "Revenue per month", file: "revenue-trend.csv", rows: () => trend.map((t) => ({ month: t.month, year: t.year, revenue: num(t.revenue) })) },
    { name: "Sessions & patients", desc: "Sessions and unique patients per month", file: "sessions-patients.csv", rows: () => trend.map((t) => ({ month: t.month, year: t.year, sessions: num(t.sessions), patients: num(t.patients) })) },
  ];

  return (
    <div className={`${FONT} mx-auto space-y-6`}>
      <PageHeader
        eyebrow="Reports"
        title="Reports & trends"
        sub="How the platform is doing month over month."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <GhostButton onClick={load}>{loading ? "Refreshing…" : "Refresh"}</GhostButton>
            <GhostButton icon={ICONS.download} onClick={() => downloadCsv("monthly-summary.csv", trendRows)}>
              Export summary
            </GhostButton>
          </div>
        }
      />

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <Stats
        items={[
          { label: "Revenue this month", value: inr(num(stats.revenue)), note: pct(stats.revenue_change) },
          { label: "Patients", value: plain(stats.patients), note: pct(stats.patients_change) },
          { label: "Sessions", value: plain(stats.sessions), note: pct(stats.sessions_change) },
          { label: "Top specialty", value: topSpecialty || "-", note: specialties[0] ? `${num(specialties[0].percentage)}% of revenue` : "No data yet" },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Monthly trend"
          action={<Tabs value={metric} onChange={setMetric} tabs={Object.entries(METRICS).map(([id, v]) => ({ id, label: v.label }))} />}
        >
          <p className="text-sm text-slate-500">
            {m.label} this month: <b className="text-slate-900">{m.fmt(last)}</b>{" "}
            <span className={change >= 0 ? "font-semibold text-primary-dark" : "font-semibold text-red-600"}>({pct(change)} vs last month)</span>
          </p>

          {trend.length === 0 ? (
            <p className="mt-6 py-16 text-center text-sm text-slate-400">No trend data yet.</p>
          ) : (
            <div className="mt-6 flex h-56 items-end gap-3 sm:gap-6">
              {values.map((v, i) => {
                const isLast = i === values.length - 1;
                const h = max > 0 ? Math.max((v / max) * 170, v > 0 ? 6 : 3) : 3;
                return (
                  <div key={`${trend[i].month}-${trend[i].year}`} className="group flex flex-1 flex-col items-center gap-2">
                    <span className={`text-xs font-semibold tabular-nums ${isLast ? "text-primary-dark" : "text-slate-400 opacity-0 group-hover:opacity-100"}`}>{m.fmt(v)}</span>
                    <div className={`w-full rounded-t-lg transition ${isLast ? "bg-primary" : "bg-primary-light group-hover:bg-primary/40"}`} style={{ height: `${h}px` }} />
                    <span className="text-xs text-slate-500">{labels[i]}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card title="Revenue by specialty">
          {specialties.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">No specialty data yet.</p>
          ) : (
            <ul className="space-y-4">
              {specialties.map((d) => (
                <li key={d.specialty}>
                  <div className="mb-1.5 flex justify-between gap-3 text-sm">
                    <span className="font-medium text-slate-700">{d.specialty}</span>
                    <span className="tabular-nums text-slate-500">{num(d.percentage)}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100">
                    <div className="h-2 rounded-full bg-primary" style={{ width: `${specMax > 0 ? (num(d.revenue) / specMax) * 100 : 0}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {inr(num(d.revenue))} · {num(d.sessions)} {num(d.sessions) === 1 ? "session" : "sessions"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Download reports">
        <ul className="grid gap-3 md:grid-cols-2">
          {REPORTS.map((r) => (
            <li key={r.name} className="flex items-center gap-4 rounded-xl border border-slate-100 p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark">
                <Svg d={ICONS.file} className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-900">{r.name}</p>
                <p className="truncate text-sm text-slate-500">{r.desc}</p>
              </div>
              <button
                onClick={() => downloadCsv(r.file, r.rows())}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-primary-dark transition hover:bg-primary-light"
              >
                <Svg d={ICONS.download} /> CSV
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}