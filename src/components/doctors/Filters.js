"use client";

// src/components/doctors/Filters.js
// Left-hand filter panel (checkbox groups with counts).

import { useState } from "react";
import Icon from "@/components/ui/Icon";
import { ICONS } from "./shared";

/* ---------------------------------------------------------------------- */
/* Filter sidebar                                                         */
/* ---------------------------------------------------------------------- */

export function CheckRow({ label, count, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-[14px] text-slate-600 transition hover:bg-slate-50">
      <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        className={`grid h-4 w-4 shrink-0 place-items-center rounded border transition peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-1 ${
          checked ? "border-primary bg-primary text-slate-900" : "border-slate-300 bg-white"
        }`}
      >
        {checked && <Icon d={ICONS.check} className="h-3 w-3" />}
      </span>
      <span className={`min-w-0 flex-1 truncate ${checked ? "font-semibold text-slate-900" : ""}`}>{label}</span>
      {count != null && <span className="text-[12px] tabular-nums text-slate-400">{count}</span>}
    </label>
  );
}

export function FilterGroup({ title, options, selected, onToggle, limit = 6, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  const [all, setAll] = useState(false);
  if (!options.length) return null;
  const list = all ? options : options.slice(0, limit);
  return (
    <div className="border-t border-slate-200/80 py-4 first:border-t-0 first:pt-0">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between text-left">
        <span className="text-[14px] font-semibold text-slate-900">
          {title}
          {selected.length > 0 && <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-slate-900">{selected.length}</span>}
        </span>
        <Icon d={ICONS.chevron} className={`h-4 w-4 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-2.5">
          <div className="space-y-0.5">
            {list.map((o) => (
              <CheckRow key={o.value} label={o.label} count={o.count} checked={selected.includes(o.value)} onChange={() => onToggle(o.value)} />
            ))}
          </div>
          {options.length > limit && (
            <button type="button" onClick={() => setAll((v) => !v)} className="mt-1.5 px-1.5 text-xs font-semibold text-primary-dark hover:underline">
              {all ? "Show less" : `See ${options.length - limit} more`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function FilterPanel({ groups, activeCount, onClear }) {
  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/80">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-base font-semibold tracking-tight text-slate-900">Filters</h3>
        {activeCount > 0 && (
          <button type="button" onClick={onClear} className="text-xs font-semibold text-primary-dark hover:underline">
            Clear all
          </button>
        )}
      </div>
      {groups.map((g) => (
        <FilterGroup key={g.key} title={g.title} options={g.options} selected={g.selected} onToggle={g.onToggle} limit={g.limit} defaultOpen={g.defaultOpen} />
      ))}
    </div>
  );
}
