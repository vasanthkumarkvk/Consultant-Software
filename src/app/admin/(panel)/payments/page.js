"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.crazystory.in/api";
const PAGE_SIZE = 8;

const TABS = [
  { key: "all", label: "Overall", path: "/admin/payments" },
  { key: "patients", label: "Patients", path: "/admin/payments/patients" },
  { key: "therapists", label: "Therapists", path: "/admin/payments/therapists" },
  { key: "admin", label: "Admin", path: "/admin/payments/admin" },
];

/* ----------------------------- helpers ----------------------------- */
const num = (v) => parseFloat(v) || 0;
const has = (v) => v !== undefined && v !== null && v !== "";

const inr = (v) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(num(v));

// "2026-12-03 13:16:01" -> Date (the T keeps Safari happy)
const toDate = (s) => new Date(String(s || "").replace(" ", "T"));
const fmtDate = (s) =>
  isNaN(toDate(s))
    ? "-"
    : toDate(s).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const fmtTime = (s) =>
  isNaN(toDate(s))
    ? ""
    : toDate(s).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
const fmtPhone = (p) => {
  const d = String(p || "").replace(/\D/g, "");
  return d.length === 12 && d.startsWith("91") ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : p;
};

const STATUS_STYLE = {
  captured: "bg-primary-light text-primary-dark",
  paid: "bg-primary-light text-primary-dark",
  processed: "bg-primary-light text-primary-dark",
  pending: "bg-amber-50 text-amber-700",
  refunded: "bg-sky-50 text-sky-700",
  failed: "bg-red-50 text-red-600",
};
const statusClass = (s) => STATUS_STYLE[s] || "bg-slate-100 text-slate-600";
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "-");

const parseDetails = (raw) => {
  if (!raw) return {};
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
};

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // fallback for non-secure contexts
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

/* ------------------------- small UI pieces ------------------------- */
const Person = ({ name, sub }) => (
  <div className="flex items-center gap-3">
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-light text-sm font-semibold text-primary-dark">
      {(name || "?")[0]}
    </span>
    <div className="min-w-0">
      <p className="truncate font-semibold text-slate-900">{name}</p>
      {sub && <p className="truncate text-xs text-slate-500">{sub}</p>}
    </div>
  </div>
);

const Pill = ({ status }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(status)}`}>
    <span className="h-1.5 w-1.5 rounded-full bg-current" />
    {cap(status)}
  </span>
);

const DateCell = ({ v }) => (
  <>
    {fmtDate(v)}
    <p className="text-xs text-slate-400">{fmtTime(v)}</p>
  </>
);

const Amount = ({ v }) => <span className="font-semibold text-slate-900">{inr(v)}</span>;

function CopyButton({ value, label }) {
  const [done, setDone] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onCopy = async (e) => {
    e.stopPropagation();
    if (await copyText(String(value))) {
      setDone(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setDone(false), 1600);
    }
  };

  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={`Copy ${label}`}
      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition ${
        done ? "bg-primary-light text-primary-dark" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
      }`}
    >
      {done ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="9" width="13" height="13" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      )}
      {done ? "Copied" : "Copy"}
    </button>
  );
}

/* ---------------- columns per tab (one table, 4 layouts) ---------------- */
const COLUMNS = {
  all: [
    { label: "Name", csv: (r) => r.name, cell: (r) => <Person name={r.name} sub={r.booking_reference} /> },
    { label: "Type", csv: (r) => r.type, cell: (r) => r.type },
    { label: "Date", csv: (r) => r.created_at, cell: (r) => <DateCell v={r.created_at} /> },
    { label: "Amount", right: true, csv: (r) => r.amount, cell: (r) => <Amount v={r.amount} /> },
    { label: "Status", csv: (r) => r.status, cell: (r) => <Pill status={r.status} /> },
  ],
  patients: [
    { label: "Patient", csv: (r) => r.patient_name, cell: (r) => <Person name={r.patient_name} sub={r.booking_reference} /> },
    { label: "Therapist", csv: (r) => r.therapist_name, cell: (r) => r.therapist_name || "-" },
    { label: "Date", csv: (r) => r.created_at, cell: (r) => <DateCell v={r.created_at} /> },
    { label: "Amount", right: true, csv: (r) => r.amount, cell: (r) => <Amount v={r.amount} /> },
    { label: "Status", csv: (r) => r.status, cell: (r) => <Pill status={r.status} /> },
  ],
  therapists: [
    { label: "Therapist", csv: (r) => r.therapist_name, cell: (r) => <Person name={r.therapist_name} sub={r.booking_reference} /> },
    { label: "Patient", csv: (r) => r.patient_name, cell: (r) => r.patient_name || "-" },
    { label: "Date", csv: (r) => r.created_at, cell: (r) => <DateCell v={r.created_at} /> },
    { label: "Gross", right: true, csv: (r) => r.gross_amount, cell: (r) => inr(r.gross_amount) },
    { label: "Net payout", right: true, csv: (r) => r.net_payout, cell: (r) => <Amount v={r.net_payout} /> },
    { label: "Status", csv: (r) => r.status, cell: (r) => <Pill status={r.status} /> },
  ],
  admin: [
    { label: "Therapist", csv: (r) => r.therapist_name, cell: (r) => <Person name={r.therapist_name} sub={r.booking_reference} /> },
    { label: "Patient", csv: (r) => r.patient_name, cell: (r) => r.patient_name || "-" },
    { label: "Date", csv: (r) => r.created_at, cell: (r) => <DateCell v={r.created_at} /> },
    { label: "Gross", right: true, csv: (r) => r.gross_amount, cell: (r) => inr(r.gross_amount) },
    { label: "Commission", right: true, csv: (r) => r.commission_amount, cell: (r) => <Amount v={r.commission_amount} /> },
    { label: "GST", right: true, csv: (r) => r.gst_amount, cell: (r) => inr(r.gst_amount) },
    { label: "TDS", right: true, csv: (r) => r.tds_amount, cell: (r) => inr(r.tds_amount) },
  ],
};

// fields the search box looks at (booking ref + payment ID work too)
const SEARCH_KEYS = [
  "name", "type", "status", "patient_name", "therapist_name", "patient_email",
  "therapist_email", "booking_reference", "razorpay_payment_id",
];

const sumBy = (rows, field, pred = () => true) =>
  rows.filter(pred).reduce((a, r) => a + num(r[field]), 0);

// summary cards per tab. "all" uses the API's own stats.
function buildCards(tab, rows, stats) {
  const teal = "bg-primary-light text-primary-dark";
  const amber = "bg-amber-50 text-amber-700";
  const sky = "bg-sky-50 text-sky-700";

  if (tab === "all") {
    const s = stats || {};
    return [
      { label: "Total amount", value: inr(s.total_amount), chip: "Overall", cls: teal },
      { label: "Received / paid", value: inr(s.received_paid), chip: "Completed", cls: teal },
      { label: "Pending", value: inr(s.pending), chip: "Awaiting", cls: amber },
      { label: "Admin profit", value: inr(s.admin_profit), chip: "Commission", cls: teal },
      { label: "Refunded", value: inr(s.refunded), chip: "Returned", cls: sky },
    ];
  }
  if (tab === "patients") {
    return [
      { label: "Total collected", value: inr(sumBy(rows, "amount", (r) => r.status === "captured")), chip: "Captured", cls: teal },
      { label: "Payments", value: rows.length, chip: "Total", cls: teal },
      { label: "Captured", value: rows.filter((r) => r.status === "captured").length, chip: "Success", cls: teal },
      { label: "Other", value: rows.filter((r) => r.status !== "captured").length, chip: "Needs a look", cls: amber },
    ];
  }
  if (tab === "therapists") {
    return [
      { label: "Gross amount", value: inr(sumBy(rows, "gross_amount")), chip: "Billed", cls: teal },
      { label: "Net payouts", value: inr(sumBy(rows, "net_payout")), chip: "After deductions", cls: teal },
      { label: "Pending payouts", value: inr(sumBy(rows, "net_payout", (r) => r.status === "pending")), chip: "To pay", cls: amber },
      { label: "Paid out", value: inr(sumBy(rows, "net_payout", (r) => r.status !== "pending")), chip: "Settled", cls: teal },
    ];
  }
  return [
    { label: "Commission", value: inr(sumBy(rows, "commission_amount")), chip: "Earned", cls: teal },
    { label: "GST", value: inr(sumBy(rows, "gst_amount")), chip: "Collected", cls: sky },
    { label: "TDS", value: inr(sumBy(rows, "tds_amount")), chip: "Deducted", cls: amber },
    { label: "Entries", value: rows.length, chip: "Bookings", cls: teal },
  ];
}

/* --------------- turn any row into one common "detail" shape --------------- */
function buildDetail(tab, r) {
  const d = parseDetails(r.details);
  const kind =
    tab === "patients" ? "patient"
    : tab === "therapists" ? "payout"
    : tab === "admin" ? "commission"
    : r.type === "Patient" ? "patient"
    : r.type === "Admin" ? "commission"
    : "payout";

  const KIND_LABEL = {
    patient: "Patient payment",
    payout: "Therapist payout",
    commission: "Platform commission",
  };

  const title =
    kind === "patient" ? r.patient_name || r.name
    : kind === "payout" ? r.therapist_name || r.name
    : "Platform commission";

  const amount =
    kind === "patient" ? r.amount
    : kind === "payout" ? r.net_payout ?? r.amount
    : r.commission_amount ?? r.amount;

  const gross = r.gross_amount ?? d.gross_amount ?? (kind === "patient" ? r.amount : undefined);
  const commission = r.commission_amount ?? d.commission;
  const gateway = r.gateway_fee ?? d.gateway_fee;
  const gst = r.gst_amount ?? d.gst;
  const tds = r.tds_amount ?? d.tds;
  const net = r.net_payout ?? r.therapist_payout ?? d.net_payout;

  let breakdown = [];
  if (kind === "patient") {
    breakdown = [{ label: "Amount paid", value: gross, strong: true }];
  } else if (kind === "payout") {
    breakdown = [
      { label: "Gross amount", value: gross },
      { label: "Platform commission", value: commission, minus: true },
      { label: "Gateway fee", value: gateway, minus: true },
      { label: "GST", value: gst, minus: true },
      { label: "TDS", value: tds, minus: true },
      { label: "Net payout", value: net, strong: true },
    ];
  } else {
    breakdown = [
      { label: "Gross amount", value: gross },
      { label: "Commission earned", value: commission, strong: true },
      { label: "GST", value: gst },
      { label: "TDS", value: tds },
      { label: "Therapist payout", value: net },
    ];
  }
  breakdown = breakdown.filter((b) => has(b.value));

  const sections = [
    {
      title: "Booking",
      rows: [
        { label: "Booking ID", value: r.booking_reference, copy: true, mono: true },
        { label: "Booking date", value: has(r.booking_date) ? fmtDate(r.booking_date) : null },
        { label: "Recorded on", value: `${fmtDate(r.created_at)}, ${fmtTime(r.created_at)}` },
      ],
    },
    {
      title: "Payment",
      rows: [
        { label: "Payment ID", value: r.razorpay_payment_id, copy: true, mono: true },
        { label: "Currency", value: r.currency },
      ],
    },
    {
      title: "Patient",
      rows: [
        { label: "Name", value: r.patient_name },
        { label: "Email", value: r.patient_email, copy: true },
        { label: "Phone", value: r.patient_phone ? fmtPhone(r.patient_phone) : null, copy: true, copyValue: r.patient_phone },
      ],
    },
    {
      title: "Therapist",
      rows: [
        { label: "Name", value: r.therapist_name },
        { label: "Email", value: r.therapist_email, copy: true },
      ],
    },
  ]
    .map((s) => ({ ...s, rows: s.rows.filter((x) => has(x.value)) }))
    .filter((s) => s.rows.length);

  return { kindLabel: KIND_LABEL[kind], title, amount, status: r.status, kind, breakdown, sections };
}

/* ------------------------------ drawer ------------------------------ */
function DetailDrawer({ detail, onClose }) {
  const [on, setOn] = useState(false);
  const closeRef = useRef(null);

  const close = useCallback(() => {
    setOn(false);
    setTimeout(onClose, 200);
  }, [onClose]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    return () => {
      cancelAnimationFrame(id);
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [close]);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Payment details">
      <div
        onClick={close}
        className={`absolute inset-0 bg-slate-900/40 transition-opacity duration-200 ${on ? "opacity-100" : "opacity-0"}`}
      />
      <aside
        className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-2xl transition-transform duration-200 ${
          on ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div className="min-w-0">
            <p className="text-sm font-medium text-primary-dark">{detail.kindLabel}</p>
            <h2 className="truncate text-xl font-bold text-slate-900">{detail.title}</h2>
          </div>
          <button
            ref={closeRef}
            onClick={close}
            aria-label="Close details"
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-primary-light p-5">
            <div>
              <p className="text-sm text-primary-dark">
                {detail.kind === "payout" ? "Net payout" : detail.kind === "commission" ? "Commission" : "Amount"}
              </p>
              <p className="mt-1 text-3xl font-bold text-slate-900">{inr(detail.amount)}</p>
            </div>
            {detail.status && <Pill status={detail.status} />}
          </div>

          {detail.sections.map((s) => (
            <section key={s.title}>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">{s.title}</h3>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
                {s.rows.map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="shrink-0 text-sm text-slate-500">{row.label}</span>
                    <div className="flex min-w-0 items-center gap-1">
                      <span className={`break-all text-right text-sm text-slate-900 ${row.mono ? "font-mono text-[13px]" : "font-medium"}`}>
                        {row.value}
                      </span>
                      {row.copy && <CopyButton value={row.copyValue || row.value} label={row.label} />}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}

          {detail.breakdown.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">Amount breakdown</h3>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
                {detail.breakdown.map((b) => (
                  <div
                    key={b.label}
                    className={`flex items-center justify-between gap-3 px-4 py-3 text-sm ${b.strong ? "bg-slate-50" : ""}`}
                  >
                    <span className={b.strong ? "font-semibold text-slate-900" : "text-slate-500"}>{b.label}</span>
                    <span className={b.strong ? "font-bold text-slate-900" : "font-medium text-slate-800"}>
                      {b.minus ? "− " : ""}
                      {inr(b.value)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}

/* ------------------------------ page ------------------------------ */
export default function PaymentsPage() {
  const router = useRouter();
  const [tab, setTab] = useState("all");
  const [store, setStore] = useState({}); // { [tab]: { rows, stats } }
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const load = useCallback(
    async (key) => {
      const t = TABS.find((x) => x.key === key);
      setLoading(true);
      setError("");
      try {
        const token = localStorage.getItem("token") || sessionStorage.getItem("token");
        const res = await fetch(`${API}${t.path}`, {
          headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          ["token", "user"].forEach((k) => {
            localStorage.removeItem(k);
            sessionStorage.removeItem(k);
          });
          router.replace("/admin/login");
          return;
        }
        const json = await res.json();
        if (!res.ok || json.status === false) {
          throw new Error(json.message || "Could not load payments.");
        }
        setStore((s) => ({ ...s, [key]: { rows: json.data || [], stats: json.stats || null } }));
      } catch (e) {
        setError(e.message || "Could not load payments.");
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  // load a tab the first time it is opened
  useEffect(() => {
    if (!store[tab] && !error) load(tab);
  }, [tab, store, error, load]);

  const current = store[tab];
  const allRows = useMemo(() => current?.rows || [], [current]);
  const hasStatus = tab !== "admin";

  const statuses = useMemo(
    () => (hasStatus ? [...new Set(allRows.map((r) => r.status).filter(Boolean))] : []),
    [allRows, hasStatus]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows
      .filter((r) => status === "all" || r.status === status)
      .filter((r) => !q || SEARCH_KEYS.some((k) => String(r[k] ?? "").toLowerCase().includes(q)))
      .sort((a, b) => toDate(b.created_at) - toDate(a.created_at));
  }, [allRows, status, query]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageNo = Math.min(page, pages);
  const rows = filtered.slice((pageNo - 1) * PAGE_SIZE, pageNo * PAGE_SIZE);
  const cols = COLUMNS[tab];
  const cards = buildCards(tab, allRows, current?.stats);
  const detail = useMemo(() => (selected ? buildDetail(tab, selected) : null), [selected, tab]);

  const changeTab = (k) => {
    setTab(k);
    setStatus("all");
    setQuery("");
    setPage(1);
    setError("");
    setSelected(null);
  };

  const exportCsv = () => {
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      cols.map((c) => q(c.label)).join(","),
      ...filtered.map((r) => cols.map((c) => q(c.csv(r))).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `payments-${tab}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const firstLoad = loading && !current;

  return (
    <div className="space-y-6">
      {/* Heading */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-primary-dark">Payments</p>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">Payment records</h1>
          <p className="mt-1 text-sm text-slate-500">
            Patient payments, therapist payouts and admin commission. Click a row to see details.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => load(tab)}
            disabled={loading}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
          <button
            onClick={exportCsv}
            disabled={!filtered.length}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
            </svg>
            Export
          </button>
        </div>
      </div>

      {/* Main tabs */}
      <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-100">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => changeTab(t.key)}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === t.key
                ? "bg-primary text-slate-900 shadow-sm"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button onClick={() => load(tab)} className="font-semibold underline">
            Try again
          </button>
        </div>
      )}

      {/* Summary cards */}
      <div className={`grid gap-4 sm:grid-cols-2 ${cards.length === 5 ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}>
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-500">{c.label}</p>
            <div className="mt-3 flex items-end justify-between gap-2">
              {firstLoad ? (
                <span className="h-8 w-24 animate-pulse rounded bg-slate-100" />
              ) : (
                <p className="text-2xl font-bold text-slate-900">{c.value}</p>
              )}
              <span className={`rounded-md px-2 py-1 text-xs font-medium ${c.cls}`}>{c.chip}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Table card */}
      <div className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="text-base font-semibold text-slate-900">
            {tab === "all" ? "All payments" : `${TABS.find((t) => t.key === tab).label} payments`}
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            {hasStatus && statuses.length > 0 && (
              <div className="inline-flex gap-1 rounded-xl bg-slate-50 p-1">
                {["all", ...statuses].map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      setStatus(s);
                      setPage(1);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                      status === s ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {s === "all" ? "All" : cap(s)}{" "}
                    <span className="text-xs text-slate-400">
                      {s === "all" ? allRows.length : allRows.filter((r) => r.status === s).length}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Name, booking ID or payment ID"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15 sm:w-64"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-y border-slate-100 bg-slate-50/60 text-xs font-semibold uppercase tracking-wider text-slate-500">
                {cols.map((c) => (
                  <th key={c.label} className={`px-5 py-3 ${c.right ? "text-right" : ""}`}>
                    {c.label}
                  </th>
                ))}
                <th className="w-8 px-2 py-3" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {firstLoad ? (
                [0, 1, 2].map((i) => (
                  <tr key={i} className="border-b border-slate-100">
                    <td colSpan={cols.length + 1} className="px-5 py-5">
                      <span className="block h-5 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={cols.length + 1} className="px-5 py-14 text-center text-slate-500">
                    {allRows.length === 0
                      ? "No payments yet. They will show up here after the first booking is paid."
                      : "No payments match these filters. Clear the search or pick another status."}
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr
                    key={`${tab}-${r.type || ""}-${r.id ?? r.payment_id ?? r.payout_id ?? r.commission_id}-${i}`}
                    onClick={() => setSelected(r)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelected(r);
                      }
                    }}
                    tabIndex={0}
                    className="cursor-pointer border-b border-slate-100 transition last:border-0 hover:bg-slate-50/80 focus:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                  >
                    {cols.map((c) => (
                      <td key={c.label} className={`px-5 py-4 text-slate-700 ${c.right ? "text-right" : ""}`}>
                        {c.cell(r)}
                      </td>
                    ))}
                    <td className="px-2 py-4 text-slate-300">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between gap-3 p-5">
          <p className="text-sm text-slate-500">
            Page {pageNo} of {pages}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage(pageNo - 1)}
              disabled={pageNo <= 1}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => setPage(pageNo + 1)}
              disabled={pageNo >= pages}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {detail && <DetailDrawer detail={detail} onClose={() => setSelected(null)} />}
    </div>
  );
}