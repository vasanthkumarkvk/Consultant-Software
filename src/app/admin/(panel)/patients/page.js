"use client";

// src/app/admin/(panel)/patients/page.js
// URL: /admin/patients — live patient register (no horizontal scroll) + animated slide-over detail drawer.

import { useEffect, useMemo, useState, useCallback } from "react";
import { FONT, ICONS, Card, PageHeader, Pill, GhostButton, SearchBox, Stats, Svg, Tabs, downloadCsv } from "../_components/ui";

/* ---------- API helper ---------- */
const API = process.env.NEXT_PUBLIC_API_URL || "https://api.crazystory.in/api";

async function api(path, signal) {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  const res = await fetch(`${API}${path}`, {
    signal,
    headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.status === false) throw new Error(json.message || "Something went wrong");
  return json.data;
}

/* ---------- formatters ---------- */
const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const fmtPhone = (p = "") => {
  const d = String(p).replace(/\D/g, "");
  return d.length === 12 && d.startsWith("91") ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : p || "—";
};

const inr = (v) => (v == null ? "—" : `₹${Number(v).toLocaleString("en-IN")}`);
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "—");
const initials = (n = "") => n.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase() || "P";
const isToday = (iso) => iso && new Date(iso).toDateString() === new Date().toDateString();

/* ---------- status colours (static class strings so Tailwind keeps them) ---------- */
const STATUS = {
  // booking
  confirmed: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", bar: "border-l-emerald-500", dot: "bg-emerald-500" },
  completed: { badge: "bg-sky-50 text-sky-700 ring-sky-200", bar: "border-l-sky-500", dot: "bg-sky-500" },
  draft: { badge: "bg-slate-100 text-slate-600 ring-slate-200", bar: "border-l-slate-300", dot: "bg-slate-400" },
  pending: { badge: "bg-amber-50 text-amber-700 ring-amber-200", bar: "border-l-amber-400", dot: "bg-amber-500" },
  cancelled: { badge: "bg-rose-50 text-rose-700 ring-rose-200", bar: "border-l-rose-500", dot: "bg-rose-500" },
  // payment
  paid: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", bar: "", dot: "bg-emerald-500" },
  captured: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", bar: "", dot: "bg-emerald-500" },
  failed: { badge: "bg-rose-50 text-rose-700 ring-rose-200", bar: "", dot: "bg-rose-500" },
  refunded: { badge: "bg-violet-50 text-violet-700 ring-violet-200", bar: "", dot: "bg-violet-500" },
};
const FALLBACK = STATUS.draft;
const st = (s) => STATUS[String(s || "").toLowerCase()] || FALLBACK;

function Badge({ status, children }) {
  const s = st(status);
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${s.badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {children || cap(status)}
    </span>
  );
}

/* small avatar used in table + cards */
function Avatar({ name, size = "h-10 w-10" }) {
  return (
    <span className={`grid ${size} shrink-0 place-items-center rounded-full bg-primary-light text-xs font-bold text-primary-dark transition-colors group-hover:bg-primary group-hover:text-slate-900`}>
      {initials(name)}
    </span>
  );
}

function VerifiedBadge({ verified }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
        verified ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-700 ring-amber-200"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${verified ? "bg-emerald-500" : "bg-amber-500"}`} />
      {verified ? "Verified" : "Unverified"}
    </span>
  );
}

/* ---------- page ---------- */
export default function PatientsPage() {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("all");
  const [page, setPage] = useState(1);
  const [list, setList] = useState({ rows: [], total: 0, lastPage: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState(null); // patient_profile.id

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    setError("");
    api(`/admin/patients?page=${page}`, ctrl.signal)
      .then((d) =>
        setList({
          rows: d.data.map((u) => ({
            userId: u.id,
            id: u.patient_profile?.id ?? u.id,
            name: u.patient_profile?.name || u.name,
            email: u.patient_profile?.email || u.email,
            phone: u.patient_profile?.phone || u.phone,
            gender: u.patient_profile?.gender,
            city: u.patient_profile?.city,
            verified: !!u.patient_profile?.is_verified,
            lastLogin: u.patient_profile?.last_login_at,
            joined: u.created_at,
          })),
          total: d.total,
          lastPage: d.last_page,
        })
      )
      .catch((e) => e.name !== "AbortError" && setError(e.message))
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [page]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return list.rows
      .filter((p) => (tab === "all" ? true : tab === "verified" ? p.verified : !p.verified))
      .filter((p) => !s || [p.name, p.email, p.phone, String(p.id)].some((v) => (v || "").toLowerCase().includes(s)));
  }, [list.rows, q, tab]);

  const count = (fn) => list.rows.filter(fn).length;

  const open = (id) => setOpenId(id);
  const onRowKey = (e, id) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      open(id);
    }
  };

  return (
    <div className={`${FONT} mx-auto space-y-6`}>
      <PageHeader
        eyebrow="Patients"
        title="Patient register"
        sub="Everyone registered on the platform, with their latest activity. Click a patient to see details."
        action={
          <GhostButton icon={ICONS.download} onClick={() => downloadCsv("patients.csv", rows)}>
            Export
          </GhostButton>
        }
      />

      <Stats
        items={[
          { label: "Total patients", value: list.total, note: "Registered" },
          { label: "Verified", value: count((p) => p.verified), note: "On this page" },
          { label: "Active today", value: count((p) => isToday(p.lastLogin)), note: "Logged in today" },
          { label: "Not verified", value: count((p) => !p.verified), note: "Needs attention", bad: true },
        ]}
      />

      <Card
        noPad
        title="All patients"
        action={
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { id: "all", label: "All", count: list.rows.length },
                { id: "verified", label: "Verified", count: count((p) => p.verified) },
                { id: "unverified", label: "Unverified", count: count((p) => !p.verified) },
              ]}
            />
            <SearchBox value={q} onChange={setQ} placeholder="Name, email or phone" />
          </div>
        }
      >
        {error ? (
          <div className="px-5 py-10 text-center text-sm text-red-600">{error}</div>
        ) : loading ? (
          <div className="space-y-3 p-5">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm text-slate-500">No patients match your search.</div>
        ) : (
          <>
            {/* ---------- desktop table (no horizontal scroll) ---------- */}
            <div className="hidden lg:block">
              <table className="w-full table-fixed text-left text-sm">
                <colgroup>
                  <col className="w-[32%]" />
                  <col className="w-[16%]" />
                  <col className="w-[11%]" />
                  <col className="w-[13%]" />
                  <col className="w-[14%]" />
                  <col className="w-[11%]" />
                  <col className="w-[3%]" />
                </colgroup>
                <thead>
                  <tr className="border-y border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                    {["Patient", "Phone", "City", "Joined", "Last login", "Status", ""].map((h) => (
                      <th key={h || "go"} className="px-5 py-3 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((p) => (
                    <tr
                      key={p.userId}
                      onClick={() => open(p.id)}
                      onKeyDown={(e) => onRowKey(e, p.id)}
                      tabIndex={0}
                      role="button"
                      aria-label={`View details of ${p.name}`}
                      className="group cursor-pointer transition-colors hover:bg-primary-light/60 focus-visible:bg-primary-light/60 focus-visible:outline-none"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <Avatar name={p.name} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900 group-hover:text-primary-dark">{p.name}</p>
                            <p className="truncate text-xs text-slate-500">{p.email || "—"}</p>
                            <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                              PT-{p.id} · {cap(p.gender)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 tabular-nums text-slate-700">{fmtPhone(p.phone)}</td>
                      <td className="truncate px-5 py-4 text-slate-700">{p.city || "—"}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-700">{fmtDate(p.joined)}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                        <span className="inline-flex items-center gap-1.5">
                          {isToday(p.lastLogin) && <span className="h-2 w-2 rounded-full bg-emerald-500" title="Active today" />}
                          {fmtDate(p.lastLogin)}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <VerifiedBadge verified={p.verified} />
                      </td>
                      <td className="px-2 py-4 text-right text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-primary-dark">
                        <span aria-hidden className="text-lg">›</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* ---------- mobile / tablet cards ---------- */}
            <ul className="divide-y divide-slate-100 border-t border-slate-100 lg:hidden">
              {rows.map((p) => (
                <li key={p.userId}>
                  <button
                    type="button"
                    onClick={() => open(p.id)}
                    className="group flex w-full items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-primary-light/60 focus-visible:bg-primary-light/60 focus-visible:outline-none"
                  >
                    <Avatar name={p.name} size="h-11 w-11" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-semibold text-slate-900 group-hover:text-primary-dark">{p.name}</p>
                        <VerifiedBadge verified={p.verified} />
                      </div>
                      <p className="truncate text-xs text-slate-500">{p.email || "—"}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span className="font-medium text-slate-400">PT-{p.id}</span>
                        <span>{fmtPhone(p.phone)}</span>
                        {p.city && <span>· {p.city}</span>}
                        <span className="inline-flex items-center gap-1">
                          · {isToday(p.lastLogin) && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                          Last login {fmtDate(p.lastLogin)}
                        </span>
                      </p>
                    </div>
                    <span aria-hidden className="text-lg text-slate-300 transition group-hover:text-primary-dark">›</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {/* pagination */}
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4 text-sm text-slate-500">
          <span>
            Page {page} of {list.lastPage}
          </span>
          <div className="flex gap-2">
            <GhostButton onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
              Previous
            </GhostButton>
            <GhostButton onClick={() => setPage((p) => Math.min(list.lastPage, p + 1))} disabled={page >= list.lastPage}>
              Next
            </GhostButton>
          </div>
        </div>
      </Card>

      {openId && <PatientDrawer id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/* ---------- drawer ---------- */
function PatientDrawer({ id, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(false); // drives slide-in / slide-out

  // slide in after mount
  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // slide out, then unmount
  const close = useCallback(() => {
    setShown(false);
    setTimeout(onClose, 300);
  }, [onClose]);

  // lock page scroll while open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  useEffect(() => {
    const ctrl = new AbortController();
    setData(null);
    setError("");
    api(`/admin/patients/${id}`, ctrl.signal)
      .then(setData)
      .catch((e) => e.name !== "AbortError" && setError(e.message));
    return () => ctrl.abort();
  }, [id]);

  const info = data?.patient_info;
  const stats = data?.stats;

  const infoRows = info && [
    ["Patient ID", `PT-${info.id}`],
    ["Gender", cap(info.gender)],
    ["Phone", fmtPhone(info.phone)],
    ["Email", info.email],
    ["Joined", info.joined_date],
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Patient details">
      {/* backdrop */}
      <button
        aria-label="Close"
        onClick={close}
        className={`absolute inset-0 cursor-default bg-slate-900/40 backdrop-blur-[2px] transition-opacity duration-300 ${shown ? "opacity-100" : "opacity-0"}`}
      />

      {/* sheet */}
      <aside
        className={`relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl transition-transform duration-300 ease-out sm:max-w-lg ${
          shown ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* sticky header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-primary-light to-transparent p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-primary text-base font-bold text-slate-900">
              {info ? initials(info.name) : "…"}
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">{info?.name || "Loading…"}</h2>
              {info && <p className="break-all text-xs text-slate-500">{info.email}</p>}
            </div>
          </div>
          <button onClick={close} aria-label="Close" className="rounded-full p-2 text-slate-400 hover:bg-white hover:text-slate-700">
            <Svg d={ICONS.close} />
          </button>
        </div>

        {/* scrollable body */}
        <div className="flex-1 overflow-y-auto p-5">
          {error && <div className="mt-6 rounded-2xl bg-rose-50 p-4 text-center text-sm text-rose-700">{error}</div>}

          {!data && !error && (
            <div className="space-y-3">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          )}

          {data && (
            <>
              {/* stats */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-primary-light p-3 text-center">
                  <p className="text-lg font-bold text-primary-dark">{stats.total_bookings}</p>
                  <p className="text-[11px] font-medium text-slate-500">Bookings</p>
                </div>
                <div className="rounded-2xl bg-emerald-50 p-3 text-center">
                  <p className="text-lg font-bold text-emerald-700">{stats.completed_sessions}</p>
                  <p className="text-[11px] font-medium text-slate-500">Completed</p>
                </div>
                <div className="rounded-2xl bg-amber-50 p-3 text-center">
                  <p className="text-lg font-bold text-amber-700">{inr(stats.total_spent)}</p>
                  <p className="text-[11px] font-medium text-slate-500">Spent</p>
                </div>
              </div>

              {/* info */}
              <dl className="mt-5 divide-y divide-slate-100 rounded-2xl border border-slate-100">
                {infoRows.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 px-4 py-3 text-sm">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="break-all text-right font-semibold text-slate-800">{v || "—"}</dd>
                  </div>
                ))}
              </dl>

              {/* bookings */}
              <div className="mt-7 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Bookings ({data.bookings.length})</h3>
                <div className="flex items-center gap-3 text-[11px] text-slate-500">
                  {["confirmed", "pending", "cancelled"].map((k) => (
                    <span key={k} className="inline-flex items-center gap-1">
                      <span className={`h-2 w-2 rounded-full ${st(k).dot}`} />
                      {cap(k)}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-3 space-y-3">
                {data.bookings.length === 0 && (
                  <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">No bookings yet.</p>
                )}

                {data.bookings.map((b) => (
                  <div key={b.booking_id} className={`rounded-2xl border border-l-4 border-slate-100 bg-white p-4 shadow-sm ${st(b.booking_status).bar}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{b.therapist_details?.name || "—"}</p>
                        <p className="text-xs text-slate-500">
                          #{b.booking_id} · {b.session_details?.mode || "—"} · {b.session_details?.plan || "—"}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge status={b.booking_status} />
                        <Badge status={b.payment_status}>{`Payment ${b.payment_status}`}</Badge>
                      </div>
                    </div>

                    <dl className="mt-3 space-y-1.5 text-xs">
                      {[
                        ["Session", `${b.session_details?.date || "—"} · ${b.session_details?.time || "—"}`],
                        ["Amount", inr(b.total_amount)],
                        ["Paid", inr(b.paid_amount)],
                        ["Booked on", b.booked_on],
                        ...(b.notes ? [["Notes", b.notes]] : []),
                      ].map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-3">
                          <dt className="text-slate-500">{k}</dt>
                          <dd className="text-right font-medium text-slate-800">{v}</dd>
                        </div>
                      ))}
                    </dl>

                    {b.payments?.length > 0 && (
                      <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Payments</p>
                        {b.payments.map((p) => (
                          <div key={p.payment_id} className="rounded-xl bg-slate-50 p-3 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-800">{inr(p.amount)}</span>
                              <Badge status={p.status} />
                            </div>
                            <p className="mt-1 break-all text-slate-500">{p.razorpay_payment_id}</p>
                            <p className="text-slate-400">{p.attempted_at}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* sticky actions */}
        {info && (
          <div className="flex gap-2 border-t border-slate-100 bg-white p-4">
            <a
              href={`tel:+${info.phone}`}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Svg d={ICONS.phone} /> Call
            </a>
            <a
              href={`mailto:${info.email}`}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-slate-900 hover:bg-primary-dark hover:text-white"
            >
              Email
            </a>
          </div>
        )}
      </aside>
    </div>
  );
}