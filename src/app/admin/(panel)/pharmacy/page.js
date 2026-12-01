"use client";

// src/app/admin/(panel)/pharmacy/page.js
// URL: /admin/pharmacy — medicine stock, low-stock and expiry alerts.
// Sample data below; replace STOCK with your API response later.

import { useMemo, useState } from "react";
import { FONT, ICONS, Card, PageHeader, Pill, PrimaryButton, GhostButton, SampleNote, SearchBox, Stats, Svg, Table, Tabs, downloadCsv, inr, shortDate } from "../_components/ui";

const inDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const STOCK = [
  { id: "M-001", name: "Paracetamol 650 mg", category: "Analgesic", batch: "PC2511", qty: 1840, min: 500, expiry: inDays(420), price: 2 },
  { id: "M-002", name: "Amoxicillin 500 mg", category: "Antibiotic", batch: "AX2507", qty: 260, min: 300, expiry: inDays(190), price: 9 },
  { id: "M-003", name: "Metformin 500 mg", category: "Antidiabetic", batch: "MF2509", qty: 960, min: 400, expiry: inDays(510), price: 3 },
  { id: "M-004", name: "Atorvastatin 10 mg", category: "Cardiac", batch: "AT2504", qty: 120, min: 250, expiry: inDays(24), price: 7 },
  { id: "M-005", name: "Pantoprazole 40 mg", category: "Antacid", batch: "PN2510", qty: 720, min: 300, expiry: inDays(330), price: 5 },
  { id: "M-006", name: "Salbutamol inhaler", category: "Respiratory", batch: "SB2502", qty: 0, min: 40, expiry: inDays(280), price: 145 },
  { id: "M-007", name: "Insulin glargine", category: "Antidiabetic", batch: "IG2506", qty: 34, min: 30, expiry: inDays(18), price: 690 },
  { id: "M-008", name: "Cetirizine 10 mg", category: "Antihistamine", batch: "CT2508", qty: 1320, min: 300, expiry: inDays(600), price: 1.5 },
  { id: "M-009", name: "ORS sachet", category: "Rehydration", batch: "OR2511", qty: 85, min: 200, expiry: inDays(365), price: 20 },
  { id: "M-010", name: "Ceftriaxone 1 g inj.", category: "Antibiotic", batch: "CF2503", qty: 0, min: 60, expiry: inDays(150), price: 55 },
];

const stateOf = (m) => (m.qty === 0 ? "Out of stock" : m.qty < m.min ? "Low stock" : "In stock");
const TONE = { "In stock": "green", "Low stock": "amber", "Out of stock": "red" };
const daysLeft = (s) => Math.round((new Date(`${s}T00:00:00`) - new Date(new Date().toDateString())) / 86400000);

export default function PharmacyPage() {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("all");

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return STOCK.filter((m) => (tab === "all" ? true : tab === "expiring" ? daysLeft(m.expiry) <= 30 : stateOf(m) === tab)).filter(
      (m) => !s || [m.name, m.category, m.batch].some((v) => v.toLowerCase().includes(s))
    );
  }, [q, tab]);

  const low = STOCK.filter((m) => stateOf(m) !== "In stock");
  const expiring = STOCK.filter((m) => daysLeft(m.expiry) <= 30);

  return (
    <div className={`${FONT} mx-auto space-y-6`}>
      <PageHeader
        eyebrow="Pharmacy"
        title="Medicine stock"
        sub="What's on the shelf, what's running low and what expires soon."
        action={
          <div className="flex gap-2">
            <GhostButton icon={ICONS.download} onClick={() => downloadCsv("pharmacy-stock.csv", rows.map((m) => ({ ...m, status: stateOf(m) })))}>
              Export
            </GhostButton>
            <PrimaryButton>Add stock</PrimaryButton>
          </div>
        }
      />

      <Stats
        items={[
          { label: "Medicines listed", value: STOCK.length, note: `${STOCK.filter((m) => m.qty > 0).length} available` },
          { label: "Low / out of stock", value: low.length, note: "Reorder", bad: true },
          { label: "Expiring in 30 days", value: expiring.length, note: "Check shelf", bad: expiring.length > 0 },
          { label: "Sales today", value: inr(18640), note: "+4%" },
        ]}
      />

      {(low.length > 0 || expiring.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          <Alert title="Reorder soon" items={low.map((m) => [m.name, m.qty === 0 ? "Out of stock" : `${m.qty} left (min ${m.min})`])} />
          <Alert title="Expiring soon" items={expiring.map((m) => [m.name, `${daysLeft(m.expiry)} days · batch ${m.batch}`])} />
        </div>
      )}

      <Card
        noPad
        title="Inventory"
        action={
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { id: "all", label: "All", count: STOCK.length },
                { id: "Low stock", label: "Low", count: STOCK.filter((m) => stateOf(m) === "Low stock").length },
                { id: "Out of stock", label: "Out", count: STOCK.filter((m) => m.qty === 0).length },
                { id: "expiring", label: "Expiring", count: expiring.length },
              ]}
            />
            <SearchBox value={q} onChange={setQ} placeholder="Medicine, category or batch" />
          </div>
        }
      >
        <Table
          rows={rows}
          empty="No medicines match."
          columns={[
            { key: "name", label: "Medicine", render: (m) => <span className="font-semibold text-slate-900">{m.name}</span> },
            { key: "category", label: "Category", className: "text-slate-500" },
            { key: "batch", label: "Batch", className: "font-mono text-xs text-slate-500" },
            {
              key: "qty",
              label: "Stock",
              render: (m) => (
                <div className="w-32">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold tabular-nums text-slate-800">{m.qty}</span>
                    <span className="text-slate-400">min {m.min}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                    <div
                      className={`h-1.5 rounded-full ${m.qty === 0 ? "bg-red-400" : m.qty < m.min ? "bg-amber-400" : "bg-[#0f766e]"}`}
                      style={{ width: `${Math.min(100, (m.qty / (m.min * 3)) * 100)}%` }}
                    />
                  </div>
                </div>
              ),
            },
            {
              key: "expiry",
              label: "Expiry",
              render: (m) => <span className={`whitespace-nowrap ${daysLeft(m.expiry) <= 30 ? "font-semibold text-red-600" : ""}`}>{shortDate(m.expiry)}</span>,
            },
            { key: "price", label: "Unit price", render: (m) => <span className="tabular-nums">₹{m.price}</span> },
            { key: "status", label: "Status", render: (m) => <Pill tone={TONE[stateOf(m)]}>{stateOf(m)}</Pill> },
          ]}
        />
        <div className="px-5 pt-3">
          <SampleNote />
        </div>
      </Card>
    </div>
  );
}

function Alert({ title, items }) {
  if (!items.length) return null;
  return (
    <div className="rounded-2xl border border-amber-100 bg-amber-50 p-5">
      <p className="flex items-center gap-2 font-semibold text-amber-800">
        <Svg d={ICONS.alert} /> {title}
      </p>
      <ul className="mt-3 space-y-1.5 text-sm">
        {items.map(([a, b]) => (
          <li key={a} className="flex justify-between gap-3 text-amber-900">
            <span>{a}</span>
            <span className="text-right text-amber-700">{b}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
