"use client";

// src/app/admin/(panel)/reports/page.js
// URL: /admin/reports — monthly trends, department split and downloadable reports (CSV).
// Sample data below; replace with your API response later.

import { useState } from "react";
import { FONT, ICONS, Card, PageHeader, GhostButton, SampleNote, Stats, Svg, Tabs, downloadCsv, inr } from "../_components/ui";

// Last 6 months, newest last.
const MONTHS = (() => {
  const out = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push(d.toLocaleDateString("en-IN", { month: "short" }));
  }
  return out;
})();

const SERIES = {
  revenue: { label: "Revenue", unit: "₹ lakh", values: [21.4, 23.8, 22.1, 26.5, 28.9, 31.2], fmt: (v) => `₹${v}L` },
  patients: { label: "Patients", unit: "visits", values: [3120, 3340, 3210, 3680, 3905, 4120], fmt: (v) => v.toLocaleString("en-IN") },
  admissions: { label: "Admissions", unit: "IPD", values: [212, 236, 228, 251, 266, 281], fmt: (v) => v },
};

const DEPTS = [
  { name: "Cardiology", patients: 820, revenue: 940000 },
  { name: "General Medicine", patients: 1140, revenue: 520000 },
  { name: "Orthopedics", patients: 540, revenue: 610000 },
  { name: "Pediatrics", patients: 690, revenue: 330000 },
  { name: "Gynecology", patients: 470, revenue: 420000 },
  { name: "Radiology", patients: 460, revenue: 300000 },
];

const REPORTS = [
  { name: "Daily collection summary", desc: "Cash, UPI, card and insurance by day", file: "daily-collection.csv", rows: () => MONTHS.map((m, i) => ({ month: m, revenue_lakh: SERIES.revenue.values[i] })) },
  { name: "Department performance", desc: "Patients and revenue per department", file: "department-performance.csv", rows: () => DEPTS },
  { name: "Patient footfall", desc: "OPD visits per month", file: "patient-footfall.csv", rows: () => MONTHS.map((m, i) => ({ month: m, visits: SERIES.patients.values[i] })) },
  { name: "Admissions & discharges", desc: "IPD admissions per month", file: "admissions.csv", rows: () => MONTHS.map((m, i) => ({ month: m, admissions: SERIES.admissions.values[i] })) },
];

export default function ReportsPage() {
  const [metric, setMetric] = useState("revenue");
  const s = SERIES[metric];
  const max = Math.max(...s.values);
  const last = s.values.at(-1);
  const prev = s.values.at(-2);
  const change = (((last - prev) / prev) * 100).toFixed(1);
  const deptMax = Math.max(...DEPTS.map((d) => d.revenue));
  const deptTotal = DEPTS.reduce((t, d) => t + d.revenue, 0);

  return (
    <div className={`${FONT} mx-auto space-y-6`}>
      <PageHeader
        eyebrow="Reports"
        title="Reports & trends"
        sub="How the hospital is doing month over month."
        action={
          <GhostButton icon={ICONS.download} onClick={() => downloadCsv("monthly-summary.csv", MONTHS.map((m, i) => ({ month: m, revenue_lakh: SERIES.revenue.values[i], patients: SERIES.patients.values[i], admissions: SERIES.admissions.values[i] })))}>
            Export summary
          </GhostButton>
        }
      />

      <Stats
        items={[
          { label: "Revenue this month", value: `₹${SERIES.revenue.values.at(-1)}L`, note: `+${(((31.2 - 28.9) / 28.9) * 100).toFixed(1)}%` },
          { label: "Patient visits", value: SERIES.patients.values.at(-1).toLocaleString("en-IN"), note: "+5.5%" },
          { label: "Admissions", value: SERIES.admissions.values.at(-1), note: "+5.6%" },
          { label: "Avg. stay", value: "3.8 days", note: "-0.3 days" },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Monthly trend" action={<Tabs value={metric} onChange={setMetric} tabs={Object.entries(SERIES).map(([id, v]) => ({ id, label: v.label }))} />}>
          <p className="text-sm text-slate-500">
            {s.label} this month: <b className="text-slate-900">{s.fmt(last)}</b>{" "}
            <span className={Number(change) >= 0 ? "font-semibold text-primary-dark" : "font-semibold text-red-600"}>
              ({Number(change) >= 0 ? "+" : ""}
              {change}% vs last month)
            </span>
          </p>
          <div className="mt-6 flex h-56 items-end gap-3 sm:gap-6">
            {s.values.map((v, i) => {
              const isLast = i === s.values.length - 1;
              return (
                <div key={MONTHS[i]} className="group flex flex-1 flex-col items-center gap-2">
                  <span className={`text-xs font-semibold tabular-nums ${isLast ? "text-primary-dark" : "text-slate-400 opacity-0 group-hover:opacity-100"}`}>{s.fmt(v)}</span>
                  <div className={`w-full rounded-t-lg transition ${isLast ? "bg-primary" : "bg-primary-light group-hover:bg-primary/40"}`} style={{ height: `${(v / max) * 170}px` }} />
                  <span className="text-xs text-slate-500">{MONTHS[i]}</span>
                </div>
              );
            })}
          </div>
        </Card>

        <Card title="Revenue by department">
          <ul className="space-y-4">
            {DEPTS.map((d) => (
              <li key={d.name}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="font-medium text-slate-700">{d.name}</span>
                  <span className="tabular-nums text-slate-500">{Math.round((d.revenue / deptTotal) * 100)}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div className="h-2 rounded-full bg-primary" style={{ width: `${(d.revenue / deptMax) * 100}%` }} />
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {inr(d.revenue)} · {d.patients} patients
                </p>
              </li>
            ))}
          </ul>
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
        <div className="mt-4">
          <SampleNote />
        </div>
      </Card>
    </div>
  );
}
