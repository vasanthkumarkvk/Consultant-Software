"use client";

// src/app/admin/(panel)/refunds/page.js
// URL: /admin/refunds  ->  "Refund Desk"
//
// LIST   : GET /admin/refunds  (each row = cancellation + nested booking + chat)
// CLICK  : opens the desk -> LEFT  = patient + session + payment details + status update
//                            RIGHT = live chat (patient / bot / admin messages)
//
// Backend used by this page:
//   GET  /admin/refunds                 -> { status, data: [ { id, refund_amount, refund_status, booking{}, chat{} } ] }
//   GET  /admin/refunds/{id}/messages   -> { status, data: [ { id, sender_type, message, created_at } ] }
//   POST /admin/refunds/{id}/reply      -> body { message }
//   PUT  /admin/refunds/{id}/status     -> body { refund_status }   (requested | confirmed | initiated | credited | rejected)
//
// {id} = cancellation id (the "id" of each row in the list).
// There is NO single-refund endpoint: the desk uses the row from the list.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/* ------------------------------ api ------------------------------ */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://api.crazystory.in/api";

const LIST_PATH = "/admin/refunds";
const MSGS_PATH = (id) => `/admin/refunds/${id}/messages`;
const REPLY_PATH = (id) => `/admin/refunds/${id}/reply`;
const STATUS_PATH = (id) => `/admin/refunds/${id}/status`;

async function api(path, { method = "GET", body } = {}) {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {}
  if (!res.ok || json?.status === false) {
    throw new Error(json?.message || `Request failed (${res.status})`);
  }
  return json;
}

/* ------------------------------ config ------------------------------ */

// ids = exactly what the backend accepts in { refund_status }
const STATUSES = [
  { id: "requested", label: "Requested", hint: "Patient cancelled, waiting for admin review", pill: "bg-amber-50 text-amber-700 ring-amber-200", dot: "bg-amber-500" },
  { id: "confirmed", label: "Confirmed", hint: "Cancellation confirmed by admin", pill: "bg-sky-50 text-sky-700 ring-sky-200", dot: "bg-sky-500" },
  { id: "initiated", label: "Initiated", hint: "Refund sent to the payment gateway / bank", pill: "bg-violet-50 text-violet-700 ring-violet-200", dot: "bg-violet-500" },
  { id: "credited", label: "Credited", hint: "Money reached the patient's account", pill: "bg-emerald-50 text-emerald-700 ring-emerald-200", dot: "bg-emerald-500" },
  { id: "rejected", label: "Rejected", hint: "Refund declined or failed", pill: "bg-rose-50 text-rose-700 ring-rose-200", dot: "bg-rose-500" },
];
const STATUS_BY_ID = Object.fromEntries(STATUSES.map((s) => [s.id, s]));
const FILTERS = [{ id: "all", label: "All" }, ...STATUSES.map((s) => ({ id: s.id, label: s.label }))];

const QUICK_REPLIES = [
  "Hi, we're checking your refund and will update you shortly.",
  "Your cancellation is confirmed and your refund has been approved.",
  "We have processed your refund. It will reach your account in 3 working days.",
  "Your refund is credited. Please check your account and let us know if you don't see it.",
  "Could you share the last 4 digits of the card / UPI ID used for payment?",
];

// chat text sent when the admin ticks "tell patient" while changing status
const STATUS_MESSAGE = {
  requested: "Your refund request is under review.",
  confirmed: "Good news! Your cancellation is confirmed and your refund has been approved.",
  initiated: "Your refund has been initiated and will reach your original payment method in 5 to 7 working days.",
  credited: "Your refund has been credited to your original payment method. Thank you for your patience.",
  rejected: "We're sorry, we couldn't process this refund. Please reply here and our team will help you.",
};

/* ------------------------------ helpers ------------------------------ */

const toNumber = (v) => {
  const n = Number(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const money = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const cap = (s) => String(s || "").replace(/^\w/, (c) => c.toUpperCase());
const initialsOf = (name) =>
  String(name || "P")
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

// session date is a plain date: take the first 10 chars so time zones can't shift the day
const fmtDay = (s) => {
  if (!s) return "—";
  const d = new Date(`${String(s).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? String(s) : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
};
const fmtStamp = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`;
};
const fmtClock = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
};
// "20:00:00" -> "8:00 PM"
const fmtTime = (t) => {
  const m = String(t || "").match(/^(\d{1,2}):(\d{2})/);
  if (!m) return "";
  let h = Number(m[1]);
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m[2]} ${ap}`;
};

// backend refund_status text -> one of our STATUSES ids
function statusId(raw) {
  const s = String(raw || "").toLowerCase();
  if (/credit|refunded|complete|success/.test(s)) return "credited";
  if (/reject|fail|declin/.test(s)) return "rejected";
  if (/initiat|process|progress/.test(s)) return "initiated";
  if (/confirm|approv/.test(s)) return "confirmed";
  return "requested";
}

// API row (cancellation + booking + chat) -> flat object the UI uses
function normalize(r) {
  const b = r.booking || {};
  const paid = toNumber(b.paid_amount ?? b.total_amount);
  const refund = toNumber(r.refund_amount);
  const start = fmtTime(b.start_time);
  const end = fmtTime(b.end_time);
  return {
    id: r.id,
    ref: b.booking_reference || (r.booking_id ? `#${r.booking_id}` : ""),
    ticket: r.chat?.ticket_number || (r.id != null ? `PT-${r.id}` : ""),
    chatStatus: r.chat?.status || "",
    status: statusId(r.refund_status),
    patientName: b.patient_name || "Patient",
    patientPhone: b.patient_phone || "",
    patientEmail: b.patient_email || "",
    therapist: r.therapist_name || b.therapist?.name || b.therapist_name || (b.therapist_id ? `Therapist #${b.therapist_id}` : ""),
    sessionDate: b.booking_date || "",
    slot: start && end ? `${start} - ${end}` : start,
    mode: b.mode_of_session || b.session_type || "",
    plan: b.plan_type || "",
    paid,
    refund,
    percent: paid ? Math.round((refund / paid) * 100) : 0,
    payStatus: String(b.payment_status || "").replace(/_/g, " "),
    gatewayRef: b.payment_id || "",
    reason: r.reason || "",
    feedback: r.feedback || "",
    cancelledAt: r.created_at || "",
    updatedAt: r.updated_at || "",
  };
}

// chat rows -> { kind: "patient" | "bot" | "admin" }
const mapChat = (rows) =>
  rows.map((m) => ({
    id: m.id,
    kind: m.sender_type === "patient" || m.sender_type === "user" ? "patient" : m.sender_type === "bot" ? "bot" : "admin",
    text: m.message,
    at: m.created_at,
  }));

/* ------------------------------ icons ------------------------------ */

function Ic({ d, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const P = {
  search: "M21 21l-4.3-4.3M11 19a8 8 0 100-16 8 8 0 000 16z",
  refresh: "M3 12a9 9 0 019-9 9.8 9.8 0 016.7 2.8L21 8M21 3v5h-5M21 12a9 9 0 01-9 9 9.8 9.8 0 01-6.7-2.8L3 16M3 21v-5h5",
  close: "M6 6l12 12M18 6L6 18",
  send: "M22 2L11 13M22 2l-7 20-4-9-9-4z",
  check: "M5 13l4 4L19 7",
  checks: "M2 13l4 4L16 7M10 17l1 1L22 7",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  user: "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
  card: "M3 6a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6zM3 10h18",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  chat: "M21 12a8 8 0 01-11.6 7.1L3 21l1.9-5.4A8 8 0 1121 12z",
  next: "M9 6l6 6-6 6",
};

/* ------------------------------ small pieces ------------------------------ */

function StatusPill({ s }) {
  const st = STATUS_BY_ID[s] || STATUS_BY_ID.requested;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${st.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
      {st.label}
    </span>
  );
}

function StatCard({ label, value, sub, tone }) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-4 sm:p-5">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className={`mt-2 text-2xl font-bold tabular-nums sm:text-3xl ${tone || "text-slate-900"}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-400">{sub}</p>}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-sm text-slate-500">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">{children || "—"}</dd>
    </div>
  );
}

function Section({ title, icon, children }) {
  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-4">
      <h3 className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-900">
        {icon && (
          <span className="text-primary-dark">
            <Ic d={icon} />
          </span>
        )}
        {title}
      </h3>
      {children}
    </section>
  );
}

/* ------------------------------ refund desk (detail view) ------------------------------ */

function RefundDesk({ info, onClose, onChanged }) {
  const id = info.id;

  const [msgs, setMsgs] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState("");
  const bottom = useRef(null);

  const [newStatus, setNewStatus] = useState(info.status);
  const [txRef, setTxRef] = useState("");
  const [tellPatient, setTellPatient] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [saveErr, setSaveErr] = useState("");

  // when the list reloads with a new status, keep the picker in sync
  useEffect(() => {
    setNewStatus(info.status);
  }, [info.status]);

  const loadChat = useCallback(async () => {
    try {
      const res = await api(MSGS_PATH(id));
      if (Array.isArray(res?.data)) {
        setMsgs(mapChat(res.data));
        setChatError("");
      }
    } catch (e) {
      if (!/not found/i.test(e.message)) setChatError(e.message);
    }
  }, [id]);

  // load the chat + keep it fresh so new patient messages show up on their own
  useEffect(() => {
    loadChat();
    const t = setInterval(loadChat, 7000);
    return () => clearInterval(t);
  }, [loadChat]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs.length]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (ev) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const sendReply = async (text) => {
    const t = String(text || "").trim();
    if (!t || sending) return false;
    setSending(true);
    setChatError("");
    const tempId = `tmp${Date.now()}`;
    setMsgs((m) => [...m, { id: tempId, kind: "admin", text: t, at: new Date().toISOString() }]);
    setDraft("");
    try {
      await api(REPLY_PATH(id), { method: "POST", body: { message: t } });
      await loadChat();
      return true;
    } catch (e) {
      setMsgs((m) => m.filter((x) => x.id !== tempId));
      setDraft(t);
      setChatError(e.message || "Couldn't send the message.");
      return false;
    } finally {
      setSending(false);
    }
  };

  const updateStatus = async () => {
    if (saving || newStatus === info.status) return;
    setSaving(true);
    setSaveErr("");
    setSaveMsg("");
    try {
      // PUT /admin/refunds/{id}/status  { refund_status: "initiated" }
      await api(STATUS_PATH(id), { method: "PUT", body: { refund_status: newStatus } });

      if (tellPatient) {
        const extra = newStatus === "credited" && txRef.trim() ? ` Reference: ${txRef.trim()}.` : "";
        await sendReply(`${STATUS_MESSAGE[newStatus]}${extra}`);
      }
      setSaveMsg(`Status updated to "${STATUS_BY_ID[newStatus].label}". The patient's tracking is updated.`);
      setTxRef("");
      await onChanged?.();
    } catch (e) {
      setSaveErr(e.message || "Couldn't update the status.");
    } finally {
      setSaving(false);
    }
  };

  const changed = newStatus !== info.status;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-primary-light/40" role="dialog" aria-modal="true" aria-label="Refund details">
      {/* top bar */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-white px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button onClick={onClose} aria-label="Back to refunds" className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100">
            <Ic d={P.close} className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-slate-900">
              {info.patientName} <span className="font-mono text-sm font-semibold text-slate-500">· {info.ref}</span>
            </p>
            <p className="truncate text-xs text-slate-500">Ticket {info.ticket}</p>
          </div>
        </div>
        <StatusPill s={info.status} />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(340px,440px)_1fr] lg:overflow-hidden">
        {/* ---------------- LEFT: details + status ---------------- */}
        <div className="space-y-4 border-slate-100 p-4 sm:p-5 lg:min-h-0 lg:overflow-y-auto lg:border-r">
          <Section title="Patient" icon={P.user}>
            <div className="mt-2 flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary-light text-sm font-bold text-primary-dark">{initialsOf(info.patientName)}</span>
              <div className="min-w-0">
                <p className="truncate font-bold text-slate-900">{info.patientName}</p>
                {info.patientPhone && (
                  <p className="flex items-center gap-1.5 truncate text-sm text-slate-500">
                    <Ic d={P.phone} className="h-3.5 w-3.5" /> +{String(info.patientPhone).replace(/^\+/, "")}
                  </p>
                )}
                {info.patientEmail && (
                  <p className="flex items-center gap-1.5 truncate text-sm text-slate-500">
                    <Ic d={P.mail} className="h-3.5 w-3.5" /> {info.patientEmail}
                  </p>
                )}
              </div>
            </div>
          </Section>

          {/* refund amount */}
          <div className="rounded-2xl bg-primary p-5 text-slate-900">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-800">Refund to pay</p>
            <div className="mt-1 flex items-end justify-between gap-3">
              <p className="text-4xl font-extrabold tabular-nums">{money(info.refund)}</p>
              <div className="text-right text-xs text-slate-800">
                <p>Paid {money(info.paid)}</p>
                {info.percent > 0 && <p className="font-semibold text-slate-900">{info.percent}% refund</p>}
              </div>
            </div>
          </div>

          <Section title="Session" icon={P.calendar}>
            <dl className="divide-y divide-slate-100">
              <Field label="Booking ID">
                <span className="font-mono">{info.ref}</span>
              </Field>
              <Field label="Therapist">{info.therapist}</Field>
              <Field label="Session date">{fmtDay(info.sessionDate)}</Field>
              <Field label="Time">{info.slot}</Field>
              <Field label="Mode">{cap(String(info.mode).replace("-", " "))}</Field>
              {info.plan && <Field label="Plan">{info.plan}</Field>}
            </dl>
          </Section>

          <Section title="Payment & cancellation" icon={P.card}>
            <dl className="divide-y divide-slate-100">
              <Field label="Amount paid">{money(info.paid)}</Field>
              <Field label="Refund amount">{money(info.refund)}</Field>
              <Field label="Payment status">{cap(info.payStatus)}</Field>
              <Field label="Payment ID">
                <span className="font-mono text-xs">{info.gatewayRef}</span>
              </Field>
              <Field label="Cancelled on">{fmtStamp(info.cancelledAt)}</Field>
              <Field label="Reason">{info.reason}</Field>
              {info.feedback && <Field label="Patient note">{info.feedback}</Field>}
            </dl>
          </Section>

          {/* status update */}
          <section className="rounded-2xl border-2 border-primary/25 bg-white p-4">
            <h3 className="text-sm font-bold text-slate-900">Update refund status</h3>
            <p className="mt-0.5 text-xs text-slate-500">The patient sees this live in their Refund tracking.</p>

            <div className="mt-3 grid gap-2">
              {STATUSES.map((s) => {
                const on = newStatus === s.id;
                const current = info.status === s.id;
                return (
                  <label
                    key={s.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${on ? "bg-primary-light ring-2 ring-primary" : "bg-white ring-1 ring-slate-200 hover:bg-slate-50"}`}
                  >
                    <input type="radio" name="refund-status" checked={on} onChange={() => setNewStatus(s.id)} className="h-4 w-4 shrink-0 accent-primary-dark" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-900">
                        {s.label} {current && <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-500">Current</span>}
                      </span>
                      <span className="block text-xs text-slate-500">{s.hint}</span>
                    </span>
                    <span className={`h-2 w-2 shrink-0 rounded-full ${s.dot}`} />
                  </label>
                );
              })}
            </div>

            {newStatus === "credited" && (
              <label className="mt-3 block">
                <span className="text-xs font-semibold text-slate-600">Refund transaction / UTR reference (shared in chat)</span>
                <input
                  value={txRef}
                  onChange={(e) => setTxRef(e.target.value)}
                  placeholder="e.g. rfnd_Nx12abc or UTR number"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15"
                />
              </label>
            )}

            <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={tellPatient} onChange={(e) => setTellPatient(e.target.checked)} className="h-4 w-4 accent-primary-dark" />
              Also tell the patient in chat
            </label>

            {saveErr && (
              <p role="alert" className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-100">
                <Ic d={P.alert} className="h-4 w-4 shrink-0" /> {saveErr}
              </p>
            )}
            {saveMsg && (
              <p role="status" className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-100">
                <Ic d={P.check} className="h-4 w-4 shrink-0" /> {saveMsg}
              </p>
            )}

            <button
              onClick={updateStatus}
              disabled={saving || !changed}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Updating…
                </>
              ) : changed ? (
                `Update to "${STATUS_BY_ID[newStatus].label}"`
              ) : (
                "Pick a new status"
              )}
            </button>
          </section>
        </div>

        {/* ---------------- RIGHT: chat ---------------- */}
        <div className="flex min-h-[75vh] min-w-0 flex-col bg-primary-light/40 lg:min-h-0">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200/70 bg-white px-5 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-light text-xs font-bold text-primary-dark">{initialsOf(info.patientName)}</span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">{info.patientName}</p>
                <p className="truncate text-xs text-slate-500">Ticket {info.ticket} · replies reach the patient instantly</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-light px-2.5 py-1 text-xs font-medium text-primary-dark">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary-dark" /> Live
            </span>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {msgs.length === 0 ? (
              <div className="grid h-full place-items-center text-center">
                <div>
                  <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-slate-400 ring-1 ring-slate-200">
                    <Ic d={P.chat} className="h-6 w-6" />
                  </span>
                  <p className="mt-3 text-sm font-semibold text-slate-700">No messages yet</p>
                  <p className="text-xs text-slate-500">When the patient writes from their Help tab, it appears here.</p>
                </div>
              </div>
            ) : (
              msgs.map((m) => {
                const admin = m.kind === "admin";
                const bot = m.kind === "bot";
                return (
                  <div key={m.id} className={`flex ${admin ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        admin
                          ? "rounded-br-md bg-primary text-slate-900 shadow-sm"
                          : bot
                          ? "rounded-bl-md border border-dashed border-slate-300 bg-slate-100/70 text-slate-600"
                          : "rounded-bl-md bg-white text-slate-800 shadow-sm ring-1 ring-slate-200/70"
                      }`}
                    >
                      <p className={`mb-0.5 text-[10px] font-bold uppercase tracking-wide ${admin ? "text-slate-800" : "text-slate-400"}`}>
                        {admin ? "You (admin)" : bot ? "Auto reply (bot)" : info.patientName}
                      </p>
                      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.text}</p>
                      <p className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${admin ? "text-slate-800" : "text-slate-400"}`}>
                        {fmtClock(m.at)}
                        {admin && <Ic d={P.checks} className="h-3 w-3" />}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottom} />
          </div>

          <div className="border-t border-slate-200/70 bg-white">
            {chatError && (
              <p role="alert" className="mx-4 mt-3 flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-100">
                <Ic d={P.alert} className="h-4 w-4 shrink-0" /> {chatError}
              </p>
            )}
            <div className="flex gap-2 overflow-x-auto px-4 pb-2 pt-3">
              {QUICK_REPLIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setDraft(q)}
                  title={q}
                  className="max-w-[260px] shrink-0 truncate rounded-full bg-primary-light px-3.5 py-1.5 text-xs font-semibold text-primary-dark ring-1 ring-primary/20 transition hover:bg-primary/20"
                >
                  {q}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendReply(draft);
              }}
              className="flex items-end gap-2 p-3 pt-1"
            >
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendReply(draft);
                  }
                }}
                rows={1}
                placeholder="Reply to the patient…  (Enter to send, Shift+Enter for new line)"
                className="max-h-32 min-h-[44px] flex-1 resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15"
              />
              <button
                type="submit"
                disabled={!draft.trim() || sending}
                aria-label="Send"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:opacity-50"
              >
                <Ic d={P.send} className="h-5 w-5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ page: refund list ------------------------------ */

export default function RefundsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      const res = await api(LIST_PATH);
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res?.data?.data) ? res.data.data : [];
      setRows(list.map(normalize));
      setError("");
    } catch (e) {
      setError(e.message || "Couldn't load refunds.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => load(), 30000); // new requests show up on their own
    return () => clearInterval(t);
  }, [load]);

  const stats = useMemo(() => {
    const by = (s) => rows.filter((r) => r.status === s);
    const sum = (list) => list.reduce((n, r) => n + r.refund, 0);
    const open = rows.filter((r) => ["requested", "confirmed", "initiated"].includes(r.status));
    return {
      total: rows.length,
      requested: by("requested").length,
      inProgress: rows.filter((r) => r.status === "confirmed" || r.status === "initiated").length,
      credited: by("credited").length,
      openAmount: sum(open),
      creditedAmount: sum(by("credited")),
    };
  }, [rows]);

  const counts = useMemo(() => {
    const c = { all: rows.length };
    STATUSES.forEach((s) => (c[s.id] = rows.filter((r) => r.status === s.id).length));
    return c;
  }, [rows]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows
      .filter((r) => filter === "all" || r.status === filter)
      .filter((r) => !term || [r.patientName, r.patientPhone, r.patientEmail, r.ref, r.ticket, r.therapist].some((v) => String(v || "").toLowerCase().includes(term)))
      .sort((a, b) => String(b.cancelledAt).localeCompare(String(a.cancelledAt)));
  }, [rows, filter, q]);

  const openRow = openId != null ? rows.find((r) => r.id === openId) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Refund Desk</h1>
          <p className="mt-1 text-sm text-slate-500">Review cancellations, chat with patients and move each refund to its next status.</p>
        </div>
        <button
          onClick={() => load(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
        >
          <Ic d={P.refresh} className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Needs review" value={stats.requested} sub="Requested, not yet confirmed" tone={stats.requested ? "text-amber-600" : ""} />
        <StatCard label="In progress" value={stats.inProgress} sub={`${money(stats.openAmount)} still to pay out`} />
        <StatCard label="Credited" value={stats.credited} sub={`${money(stats.creditedAmount)} paid back`} tone="text-emerald-600" />
        <StatCard label="Total requests" value={stats.total} sub="All cancellations with refunds" />
      </div>

      <section className="rounded-2xl border border-slate-100 bg-white">
        {/* toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-slate-100 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition ${filter === f.id ? "bg-white text-primary-dark shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
              >
                {f.label}
                {counts[f.id] > 0 && <span className="ml-1 text-xs tabular-nums text-slate-400">{counts[f.id]}</span>}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              <Ic d={P.search} />
            </span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, phone, booking ID…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15"
            />
          </div>
        </div>

        {error && (
          <p className="m-4 flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100">
            <Ic d={P.alert} className="h-4 w-4 shrink-0" /> {error}
          </p>
        )}

        {loading ? (
          <div className="space-y-3 p-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="grid place-items-center py-16 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
              <Ic d={P.card} className="h-6 w-6" />
            </span>
            <p className="mt-3 font-semibold text-slate-800">No refund requests found</p>
            <p className="text-sm text-slate-500">{q || filter !== "all" ? "Try a different filter or search." : "Cancelled paid bookings will show up here."}</p>
          </div>
        ) : (
          <>
            {/* desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Booking</th>
                    <th className="px-4 py-3">Session</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Refund</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {shown.map((r) => (
                    <tr key={r.id} onClick={() => setOpenId(r.id)} className="cursor-pointer transition hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-light text-xs font-bold text-primary-dark">{initialsOf(r.patientName)}</span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">{r.patientName}</p>
                            <p className="truncate text-xs text-slate-500">{r.patientPhone ? `+${String(r.patientPhone).replace(/^\+/, "")}` : r.patientEmail}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs font-bold text-slate-800">{r.ref}</p>
                        <p className="text-xs text-slate-400">{r.ticket}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="truncate text-slate-800">{fmtDay(r.sessionDate)}</p>
                        <p className="text-xs text-slate-500">{r.slot}</p>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600">{money(r.paid)}</td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900">
                        {money(r.refund)}
                        {r.percent > 0 && <span className="block text-[11px] font-medium text-slate-400">{r.percent}%</span>}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill s={r.status} />
                      </td>
                      <td className="px-4 py-3 text-right text-slate-300">
                        <Ic d={P.next} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* mobile cards */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {shown.map((r) => (
                <li key={r.id}>
                  <button onClick={() => setOpenId(r.id)} className="flex w-full items-start gap-3 p-4 text-left transition hover:bg-slate-50">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-light text-xs font-bold text-primary-dark">{initialsOf(r.patientName)}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate font-semibold text-slate-900">{r.patientName}</p>
                        <StatusPill s={r.status} />
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">{r.ref}</p>
                      <p className="mt-2 text-sm text-slate-500">
                        Refund <b className="font-bold text-slate-900">{money(r.refund)}</b> of {money(r.paid)}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {openRow && <RefundDesk key={openRow.id} info={openRow} onClose={() => setOpenId(null)} onChanged={() => load()} />}
    </div>
  );
}