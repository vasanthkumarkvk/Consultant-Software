"use client";

// src/app/admin/(panel)/billing/page.js
// URL: /admin/billing — invoices, payment status and collection summary.
// Sample data below; replace INVOICES with your API response later.

import { useMemo, useState } from "react";
import { FONT, ICONS, Card, PageHeader, Pill, PrimaryButton, GhostButton, SampleNote, SearchBox, Stats, Table, Tabs, daysAgo, downloadCsv, inr, shortDate } from "../_components/ui";

// Every invoice here is already paid: an appointment is only fixed after payment,
// so there is no "pending" or "overdue" state. A paid bill can later be refunded.
const INVOICES = [
  { id: "INV-24118", patient: "Ananya Raghavan", item: "Cardiology consult + ECG", date: daysAgo(0), amount: 1850, method: "UPI", status: "Paid" },
  { id: "INV-24117", patient: "Sneha Thomas", item: "IPD · 3 days, Gynecology ward", date: daysAgo(0), amount: 28400, method: "Insurance", status: "Paid" },
  { id: "INV-24116", patient: "Karthik Subramanian", item: "Pediatric consult", date: daysAgo(0), amount: 600, method: "Cash", status: "Paid" },
  { id: "INV-24115", patient: "Meera Prakash", item: "Knee X-ray + physiotherapy", date: daysAgo(1), amount: 4200, method: "Card", status: "Paid" },
  { id: "INV-24114", patient: "Rahul Venkatesh", item: "CT scan (abdomen)", date: daysAgo(1), amount: 6500, method: "Card", status: "Paid" },
  { id: "INV-24113", patient: "Suresh Gopal", item: "Angiography", date: daysAgo(3), amount: 42000, method: "Insurance", status: "Paid" },
  { id: "INV-24112", patient: "Divya Krishnan", item: "Dermatology consult + meds", date: daysAgo(4), amount: 1350, method: "UPI", status: "Paid" },
  { id: "INV-24111", patient: "Vikram Natarajan", item: "ENT consult", date: daysAgo(9), amount: 700, method: "UPI", status: "Refunded" },
  { id: "INV-24110", patient: "Lakshmi Balan", item: "Blood panel", date: daysAgo(12), amount: 2100, method: "UPI", status: "Paid" },
  { id: "INV-24109", patient: "Pooja Hariharan", item: "Vaccination", date: daysAgo(14), amount: 950, method: "Cash", status: "Refunded" },
];

const TONE = { Paid: "green", Refunded: "slate" };
const TABS = ["all", "Paid", "Refunded"];

export default function BillingPage() {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("all");

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return INVOICES.filter((i) => tab === "all" || i.status === tab).filter((i) => !s || [i.id, i.patient, i.item].some((v) => v.toLowerCase().includes(s)));
  }, [q, tab]);

  const sum = (fn) => INVOICES.filter(fn).reduce((t, i) => t + i.amount, 0);
  const paidRows = INVOICES.filter((i) => i.status === "Paid");
  const collectedToday = sum((i) => i.status === "Paid" && i.date === daysAgo(0));
  const collected = sum((i) => i.status === "Paid");
  const refunded = sum((i) => i.status === "Refunded");
  const avg = paidRows.length ? Math.round(collected / paidRows.length) : 0;

  return (
    <div className={`${FONT} mx-auto space-y-6`}>
      <PageHeader
        eyebrow="Billing"
        title="Invoices & payments"
        sub="Every appointment is paid before it is confirmed, so this is a record of payments and refunds."
        action={
          <div className="flex gap-2">
            <GhostButton icon={ICONS.download} onClick={() => downloadCsv("invoices.csv", rows)}>
              Export
            </GhostButton>
            <PrimaryButton>New invoice</PrimaryButton>
          </div>
        }
      />

      <Stats
        items={[
          { label: "Collected today", value: inr(collectedToday), note: `${INVOICES.filter((i) => i.status === "Paid" && i.date === daysAgo(0)).length} bills` },
          { label: "Collected (14 days)", value: inr(collected), note: `${paidRows.length} bills` },
          { label: "Average bill", value: inr(avg), note: "Per visit" },
          { label: "Refunded", value: inr(refunded), note: `${INVOICES.filter((i) => i.status === "Refunded").length} refunds` },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card
          noPad
          className="xl:col-span-2"
          title="Invoices"
          action={<SearchBox value={q} onChange={setQ} placeholder="Invoice, patient or service" />}
        >
          <div className="px-5 pb-3">
            <Tabs value={tab} onChange={setTab} tabs={TABS.map((t) => ({ id: t, label: t === "all" ? "All" : t, count: t === "all" ? INVOICES.length : INVOICES.filter((i) => i.status === t).length }))} />
          </div>
          <Table
            rows={rows}
            empty="No invoices match."
            columns={[
              { key: "id", label: "Invoice", className: "font-medium text-slate-500 whitespace-nowrap" },
              { key: "patient", label: "Patient", render: (i) => <span className="font-semibold text-slate-900">{i.patient}</span> },
              { key: "item", label: "Service", className: "text-slate-500" },
              { key: "date", label: "Date", render: (i) => <span className="whitespace-nowrap">{shortDate(i.date)}</span> },
              { key: "amount", label: "Amount", className: "text-right", render: (i) => <span className="font-semibold tabular-nums text-slate-900">{inr(i.amount)}</span> },
              { key: "status", label: "Status", render: (i) => <Pill tone={TONE[i.status]}>{i.status}</Pill> },
            ]}
          />
          <div className="px-5 pt-3">
            <SampleNote />
          </div>
        </Card>

        <Card title="How patients paid">
          {(() => {
            const by = {};
            INVOICES.filter((i) => i.status === "Paid").forEach((i) => (by[i.method] = (by[i.method] || 0) + i.amount));
            const all = Object.values(by).reduce((a, b) => a + b, 0);
            return (
              <ul className="space-y-4">
                {Object.entries(by)
                  .sort((a, b) => b[1] - a[1])
                  .map(([m, v]) => (
                    <li key={m}>
                      <div className="mb-1.5 flex justify-between text-sm">
                        <span className="font-medium text-slate-700">{m}</span>
                        <span className="tabular-nums text-slate-500">{inr(v)}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full bg-[#0f766e]" style={{ width: `${(v / all) * 100}%` }} />
                      </div>
                    </li>
                  ))}
              </ul>
            );
          })()}
          <div className="mt-6 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            <p className="font-semibold text-slate-800">Recent refunds</p>
            <ul className="mt-2 space-y-1">
              {INVOICES.filter((i) => i.status === "Refunded").map((i) => (
                <li key={i.id} className="flex justify-between gap-2">
                  <span>{i.patient}</span>
                  <span className="font-semibold tabular-nums">{inr(i.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>
    </div>
  );
}
