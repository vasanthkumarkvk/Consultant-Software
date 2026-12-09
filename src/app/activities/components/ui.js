"use client";

import { useState } from "react";
import Icon from "@/components/ui/Icon";
import { FULL_REFUND_HOURS, I } from "../config";
import { money, copyText, STATUS } from "../helpers";

/* ------------------------------ small pieces ------------------------------ */

export function RefChip({ code, light = false, size = "sm" }) {
  const [done, setDone] = useState(false);
  const value = String(code || "").trim();
  if (!value) return null;

  const onCopy = async (ev) => {
    ev.stopPropagation();
    ev.preventDefault();
    if (await copyText(value)) {
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    }
  };

  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-2">
      <span className={`break-all font-mono font-extrabold tracking-wide ${size === "lg" ? "text-lg" : "text-[13px]"} ${light ? "text-white" : "text-slate-900"}`}>{value}</span>
      <button
        type="button"
        onClick={onCopy}
        aria-label={done ? "Copied" : `Copy booking reference ${value}`}
        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 transition ${
          done
            ? light
              ? "bg-white text-primary-dark ring-white"
              : "bg-emerald-50 text-emerald-700 ring-emerald-200"
            : light
            ? "text-white ring-white/50 hover:bg-white/15"
            : "text-primary-dark ring-primary/30 hover:bg-primary-light"
        }`}
      >
        <Icon d={done ? I.check : I.copy} className="h-3 w-3" />
        {done ? "Copied" : "Copy"}
      </button>
    </span>
  );
}

export function StatusPill({ a }) {
  const st = STATUS[a.status] || STATUS.other;
  if (!a.statusLabel) return null;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${st.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
      {a.statusLabel}
    </span>
  );
}

export function Card({ title, action, children, className = "" }) {
  return (
    <section className={`min-w-0 rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="text-lg font-bold tracking-tight text-slate-900">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, icon }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary-light text-primary-dark">
          <Icon d={icon} className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-slate-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export function DateTile({ a }) {
  const muted = a.status === "cancelled";
  return (
    <span
      className={`flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-2xl ring-1 transition ${
        muted ? "bg-slate-50 text-slate-400 ring-slate-200" : "bg-primary-light text-primary-dark ring-primary/20 group-hover:bg-primary group-hover:text-slate-900 group-hover:ring-primary"
      }`}
    >
      <span className="text-[11px] font-semibold">{a.day}</span>
      <span className="text-xl font-bold leading-none tabular-nums">{a.num || "—"}</span>
      <span className="text-[11px] font-semibold">{a.month}</span>
    </span>
  );
}

export function Skeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse space-y-5 px-4 py-8 sm:px-6">
      <div className="h-9 w-72 rounded-xl bg-slate-200/70" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-slate-200/70" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="h-96 rounded-3xl bg-slate-200/70 lg:col-span-2" />
        <div className="h-64 rounded-3xl bg-slate-200/70" />
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse space-y-6 px-4 py-8 sm:px-6">
      <div className="h-9 w-40 rounded-full bg-slate-200/70" />
      <div className="h-36 rounded-3xl bg-slate-200/70" />
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="h-80 rounded-3xl bg-slate-200/70" />
          <div className="h-64 rounded-3xl bg-slate-200/70" />
        </div>
        <div className="h-96 rounded-3xl bg-slate-200/70 lg:col-span-5" />
      </div>
    </div>
  );
}

// The policy box: tells the patient which rule applies (24+ hours left or not) and what they'd get.
export function PolicyBox({ p, paid }) {
  return (
    <div className={`rounded-2xl p-4 ring-1 ${p.full ? "bg-emerald-50 ring-emerald-100" : "bg-amber-50 ring-amber-100"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-semibold uppercase tracking-wide ${p.full ? "text-emerald-700" : "text-amber-700"}`}>Cancellation policy</p>
          <p className="mt-1 text-sm font-bold text-slate-900">
            {p.full ? `More than ${FULL_REFUND_HOURS} hours left: full refund` : `Less than ${FULL_REFUND_HOURS} hours left: ${p.pct}% refund`}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Time left for this session: <b className="font-semibold text-slate-800">{p.left}</b>
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold text-white ${p.full ? "bg-emerald-600" : "bg-amber-500"}`}>{p.pct}%</span>
      </div>

      {paid ? (
        <div className="mt-3 flex items-end justify-between gap-3 border-t border-black/5 pt-3">
          <div>
            <p className="text-xs text-slate-500">You paid {money(p.paid)}</p>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">You will get back</p>
          </div>
          <p className="text-3xl font-extrabold tabular-nums text-slate-900">{money(p.amount)}</p>
        </div>
      ) : (
        <p className="mt-3 border-t border-black/5 pt-3 text-xs text-slate-600">No payment was taken for this booking, so there is nothing to refund.</p>
      )}
      <p className="mt-2 text-[11px] text-slate-500">The final amount is confirmed when you cancel.</p>
    </div>
  );
}