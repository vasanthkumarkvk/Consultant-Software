"use client";

// Shared building blocks for the admin pages (Patients, Billing, Pharmacy, Beds, Reports).
// Same look as /admin/dashboard: white cards, slate text, MediCore teal (#00786f).
// The underscore folder keeps this out of the URL routes.

import { appFont } from "@/app/fonts";

export const FONT = appFont.className;
export const TEAL = "var(--color-primary)";

export const ICONS = {
  search: "M21 21l-4.3-4.3M11 19a8 8 0 100-16 8 8 0 000 16z",
  download: "M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  file: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M9 13h6M9 17h6",
};

export function Svg({ d, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function PageHeader({ eyebrow, title, sub, action }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-sm font-semibold text-primary-dark">{eyebrow}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function PrimaryButton({ children, onClick, icon = ICONS.plus }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-primary-dark hover:text-white"
    >
      {icon && <Svg d={icon} />}
      {children}
    </button>
  );
}

export function GhostButton({ children, onClick, icon }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-primary/40 hover:bg-primary-light hover:text-primary-dark"
    >
      {icon && <Svg d={icon} />}
      {children}
    </button>
  );
}

export function Stats({ items }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {items.map((s) => (
        <div key={s.label} className="min-w-0 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
          <p className="text-sm text-slate-500">{s.label}</p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-x-2 gap-y-1 sm:mt-3">
            <p className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 sm:text-3xl">{s.value}</p>
            {s.note && (
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.bad ? "bg-red-50 text-red-600" : "bg-primary-light text-primary-dark"}`}>{s.note}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Card({ title, action, children, className = "", noPad = false }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-slate-100 bg-white shadow-sm ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5">
          {title && <h2 className="text-base font-bold text-slate-900">{title}</h2>}
          {action}
        </div>
      )}
      <div className={noPad ? "pb-2" : "px-5 pb-5"}>{children}</div>
    </section>
  );
}

const TONES = {
  teal: "bg-primary-light text-primary-dark",
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-600",
  sky: "bg-sky-50 text-sky-700",
  slate: "bg-slate-100 text-slate-600",
  violet: "bg-violet-50 text-violet-700",
};

export function Pill({ tone = "slate", children }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[tone] || TONES.slate}`}>{children}</span>;
}

export function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="relative w-full sm:w-72">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
        <Svg d={ICONS.search} />
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15"
      />
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${value === t.id ? "bg-white text-primary-dark shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
        >
          {t.label}
          {t.count != null && <span className="ml-1.5 text-xs tabular-nums text-slate-400">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

// columns: [{ key, label, render?(row), className? }]
export function Table({ columns, rows, empty = "Nothing to show", minW = "min-w-[720px]" }) {
  return (
    <div className="overflow-x-auto">
      <table className={`w-full ${minW} text-left text-sm`}>
        <thead>
          <tr className="border-y border-slate-100 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            {columns.map((c) => (
              <th key={c.key} className={`px-5 py-3 font-semibold ${c.className || ""}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-5 py-12 text-center text-slate-400">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r, i) => (
              <tr key={r.id ?? i} className="transition hover:bg-slate-50/60">
                {columns.map((c) => (
                  <td key={c.key} className={`px-5 py-3.5 text-slate-700 ${c.className || ""}`}>
                    {c.render ? c.render(r) : r[c.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function SampleNote() {
  return <p className="text-xs text-slate-400">Sample data. Connect this page to your API when the endpoint is ready.</p>;
}

// Download any list of objects as a CSV file (used by the Export buttons).
export function downloadCsv(filename, rows) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [keys.join(","), ...rows.map((r) => keys.map((k) => esc(r[k])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
export const shortDate = (s) => new Date(`${s}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
export const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};