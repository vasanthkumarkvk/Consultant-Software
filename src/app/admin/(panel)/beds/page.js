"use client";

// src/app/admin/(panel)/beds/page.js
// URL: /admin/beds — ward occupancy and a bed-by-bed map. Click a bed to see who's in it.
// Sample data below; replace WARDS with your API response later.

import { useMemo, useState } from "react";
import { FONT, ICONS, Card, PageHeader, Pill, PrimaryButton, SampleNote, Stats, Svg, Tabs } from "../_components/ui";

const NAMES = ["Meera P.", "Suresh G.", "Sneha T.", "Ravi K.", "Fathima S.", "Gopal R.", "Anitha M.", "Joseph D.", "Kavya N.", "Arun B.", "Shalini V.", "Mohan L."];

// Builds a ward with a fixed, repeatable pattern so the map looks the same on every load.
function ward(id, name, floor, total, pattern) {
  const beds = Array.from({ length: total }, (_, i) => {
    const s = pattern[i % pattern.length];
    const status = s === "o" ? "Occupied" : s === "c" ? "Cleaning" : s === "r" ? "Reserved" : "Available";
    return { id: `${id}-${String(i + 1).padStart(2, "0")}`, status, patient: status === "Occupied" ? NAMES[(i + id.length) % NAMES.length] : null, since: status === "Occupied" ? (i % 5) + 1 : null };
  });
  return { id, name, floor, beds };
}

const WARDS = [
  ward("CAR", "Cardiology", "2nd floor", 24, "ooooaoocooorooaooo"),
  ward("PED", "Pediatrics", "1st floor", 20, "ooaoaocoaoraoo"),
  ward("ORT", "Orthopedics", "3rd floor", 18, "oooaoocooaro"),
  ward("NEU", "Neurology", "3rd floor", 16, "oaaoaocoaar"),
  ward("ICU", "ICU", "Ground floor", 12, "ooooooroooco"),
  ward("GEN", "General ward", "1st floor", 30, "oooaooaocooro"),
];

const STYLE = {
  Occupied: { cell: "bg-[#0f766e] text-white", dot: "bg-[#0f766e]", tone: "teal" },
  Available: { cell: "bg-white text-slate-500 ring-1 ring-slate-200", dot: "bg-white ring-1 ring-slate-300", tone: "green" },
  Cleaning: { cell: "bg-amber-100 text-amber-800", dot: "bg-amber-300", tone: "amber" },
  Reserved: { cell: "bg-sky-100 text-sky-800", dot: "bg-sky-300", tone: "sky" },
};

export default function BedsPage() {
  const [wardId, setWardId] = useState("all");
  const [picked, setPicked] = useState(null);

  const all = WARDS.flatMap((w) => w.beds);
  const count = (list, s) => list.filter((b) => b.status === s).length;
  const shown = useMemo(() => (wardId === "all" ? WARDS : WARDS.filter((w) => w.id === wardId)), [wardId]);
  const occPct = Math.round((count(all, "Occupied") / all.length) * 100);

  return (
    <div className={`${FONT} mx-auto space-y-6`}>
      <PageHeader eyebrow="Beds" title="Bed management" sub="Live view of every ward. Click a bed for details." action={<PrimaryButton>Admit patient</PrimaryButton>} />

      <Stats
        items={[
          { label: "Total beds", value: all.length, note: `${WARDS.length} wards` },
          { label: "Occupied", value: count(all, "Occupied"), note: `${occPct}%` },
          { label: "Available now", value: count(all, "Available"), note: "Ready" },
          { label: "Being cleaned / reserved", value: count(all, "Cleaning") + count(all, "Reserved"), note: "In 1–2 hrs", bad: true },
        ]}
      />

      {/* Ward overview */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {WARDS.map((w) => {
          const occ = count(w.beds, "Occupied");
          const pct = Math.round((occ / w.beds.length) * 100);
          const active = wardId === w.id;
          return (
            <button
              key={w.id}
              onClick={() => setWardId(active ? "all" : w.id)}
              className={`rounded-2xl border bg-white p-5 text-left shadow-sm transition hover:border-[#0f766e]/40 ${active ? "border-[#0f766e] ring-4 ring-[#0f766e]/10" : "border-slate-100"}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900">{w.name}</p>
                  <p className="text-xs text-slate-500">{w.floor}</p>
                </div>
                <Pill tone={pct >= 85 ? "red" : pct >= 70 ? "amber" : "green"}>{pct}% full</Pill>
              </div>
              <div className="mt-4 h-2 rounded-full bg-slate-100">
                <div className="h-2 rounded-full bg-[#0f766e]" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-2 text-sm text-slate-500">
                <b className="text-slate-800">{count(w.beds, "Available")}</b> free of {w.beds.length}
              </p>
            </button>
          );
        })}
      </div>

      {/* Bed map */}
      <Card
        title="Bed map"
        action={<Tabs value={wardId} onChange={setWardId} tabs={[{ id: "all", label: "All wards" }, ...WARDS.map((w) => ({ id: w.id, label: w.name }))]} />}
      >
        <div className="mb-5 flex flex-wrap gap-4 text-sm text-slate-600">
          {Object.entries(STYLE).map(([k, v]) => (
            <span key={k} className="inline-flex items-center gap-2">
              <span className={`h-3.5 w-3.5 rounded ${v.dot}`} /> {k}
            </span>
          ))}
        </div>
        <div className="space-y-6">
          {shown.map((w) => (
            <div key={w.id}>
              <p className="mb-2 text-sm font-semibold text-slate-700">
                {w.name} <span className="font-normal text-slate-400">· {w.floor}</span>
              </p>
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-12">
                {w.beds.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setPicked({ ...b, ward: w.name })}
                    title={`${b.id} · ${b.status}`}
                    className={`grid h-11 place-items-center rounded-lg text-xs font-semibold tabular-nums transition hover:scale-105 ${STYLE[b.status].cell}`}
                  >
                    {b.id.split("-")[1]}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-5">
          <SampleNote />
        </div>
      </Card>

      {picked && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={`Bed ${picked.id}`}>
          <button aria-label="Close" onClick={() => setPicked(null)} className="absolute inset-0 bg-slate-900/30" />
          <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#0f766e]">{picked.ward}</p>
                <h2 className="mt-1 text-xl font-bold text-slate-900">Bed {picked.id}</h2>
              </div>
              <button onClick={() => setPicked(null)} aria-label="Close" className="rounded-full p-2 text-slate-400 hover:bg-slate-100">
                <Svg d={ICONS.close} />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-sm">
              <p className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <Pill tone={STYLE[picked.status].tone}>{picked.status}</Pill>
              </p>
              {picked.patient && (
                <>
                  <p className="flex justify-between">
                    <span className="text-slate-500">Patient</span>
                    <span className="font-semibold text-slate-800">{picked.patient}</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-slate-500">Admitted</span>
                    <span className="font-semibold text-slate-800">{picked.since} day{picked.since > 1 ? "s" : ""} ago</span>
                  </p>
                </>
              )}
            </div>
            <button onClick={() => setPicked(null)} className="mt-6 w-full rounded-xl bg-[#0f766e] py-2.5 text-sm font-semibold text-white hover:bg-[#115e59]">
              {picked.status === "Available" ? "Assign patient" : picked.status === "Occupied" ? "Discharge" : "Mark ready"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
