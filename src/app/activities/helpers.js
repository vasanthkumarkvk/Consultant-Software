import { CANCEL_CUTOFF_HOURS, FULL_REFUND_HOURS, PARTIAL_REFUND_PERCENT, REFUND_DAYS, I } from "./config";

/* ------------------------------ helpers ------------------------------ */

export const asDate = (s) => new Date(`${String(s).slice(0, 10)}T00:00:00`);
export const longDate = (s) => (s ? asDate(s).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }) : "—");
export const toNumber = (v) => {
  const n = Number(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
export const money = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const rupees = (v) => {
  if (v === null || v === undefined || v === "") return "";
  const s = String(v).trim();
  return s.startsWith("₹") ? s : `₹${s}`;
};
export const cap = (s) => String(s || "").replace(/^\w/, (c) => c.toUpperCase());
export const modeIcon = (mode) => (/person/i.test(mode) ? I.pin : /audio|call|phone/i.test(mode) ? I.phone : I.video);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const fmtStamp = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}, ${d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`;
};
export const fmtClock = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "");

// the backend sends "04 Dec 2026" (show as is) or ISO timestamps
export const fmtAny = (v) => {
  if (!v) return "";
  const t = String(v);
  if (/^\d{1,2} [A-Za-z]{3,9},? \d{4}/.test(t)) return t;
  return fmtStamp(t) || t;
};

export function whenText(dateRaw) {
  if (!dateRaw) return "";
  const a = new Date();
  a.setHours(0, 0, 0, 0);
  const n = Math.round((asDate(dateRaw) - a) / 86400000);
  if (Number.isNaN(n)) return "";
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n > 1 ? `In ${n} days` : n === -1 ? "Yesterday" : `${-n} days ago`;
}

export function statusKey(badge) {
  const s = String(badge || "").toLowerCase();
  if (/complete|done|attended/.test(s)) return "completed";
  if (/cancel|refund|reject|no.?show/.test(s)) return "cancelled";
  if (/upcoming|confirm|booked|scheduled/.test(s)) return "upcoming";
  return "other";
}

// backend booking.status: confirmed | pending_approval | disputed | completed | cancelled
// pending_approval / disputed -> "review" (session is over, patient has to act or a dispute is open)
export function postSessionKind(rawStatus, disputeId) {
  const raw = String(rawStatus || "").toLowerCase();
  if (raw === "disputed" || disputeId) return "disputed";
  if (raw === "pending_approval") return "approval";
  return "";
}

export const refOf = (a) => {
  const code = a?.booking_reference || a?.booking_ref || a?.reference;
  if (code) return String(code);
  return a?.booking_id != null ? `#${a.booking_id}` : "";
};

export const bookingHref = (a, view) => {
  const key = a?.bookingId ?? a?.id;
  if (key == null || key === "") return "/activities";
  return `/activities/${encodeURIComponent(String(key))}${view ? `?view=${encodeURIComponent(view)}` : ""}`;
};

// The refund APIs (/patient/refund/{id}/...) use the CANCELLATION id, not the booking id.
// Look for it in the usual places of the /patient/activities row.
export function pickCancellationId(a) {
  const ok = (v) => v !== null && v !== undefined && v !== "" && typeof v !== "object";
  const direct = [a.cancellation_id, a.cancellationId, a.cancellation?.id, a.cancellation?.cancellation_id, a.refund?.cancellation_id, a.refund?.id, a.refund_id, a.cancel?.id];
  for (const v of direct) if (ok(v)) return v;
  for (const [k, v] of Object.entries(a || {})) if (/cancel.*_?id$/i.test(k) && ok(v)) return v;
  return null;
}

export function fromApi(a, i) {
  const rawStatus = String(a.status || "").toLowerCase();
  const disputeId = a.dispute_id ?? null;
  const disputeStatus = String(a.dispute_status || "").toLowerCase();
  const post = postSessionKind(rawStatus, disputeId);

  // status key used by tabs / pills: post-session bookings are NOT "upcoming"
  const status = post ? "review" : statusKey(a.status_badge);
  const statusLabel = post === "disputed" ? (["closed", "resolved"].includes(disputeStatus) ? "Dispute closed" : "Dispute in review") : post === "approval" ? "Awaiting your approval" : a.status_badge || "";

  return {
    id: a.booking_id ?? `row-${i}`,
    bookingId: a.booking_id,
    ref: refOf(a),
    date: String(a.date_raw || "").slice(0, 10),
    day: a.date_day || "",
    num: a.date_num || "",
    month: a.date_month || "",
    monthYear: a.month_year || "Undated",
    dateText: a.formatted_date || longDate(a.date_raw),
    when: whenText(a.date_raw),
    time: a.time_slot || "",
    duration: a.duration_text || "",
    status,
    statusLabel,
    verb: a.status_text || "Session with",
    therapist: a.therapist_name ? (/^dr\.?\s/i.test(a.therapist_name) ? a.therapist_name : `Dr. ${a.therapist_name}`) : "Your therapist",
    specialty: a.therapist_specialty || "",
    mode: a.mode || "",
    sessionType: a.session_type || "",
    amount: a.amount,
    payStatus: String(a.payment_status || "").toLowerCase(),
    paid: String(a.payment_status || "").toLowerCase() === "paid",
    refundAmount: a.refund_amount ?? null,
    refundStatus: a.refund_status || "",
    cancelReason: a.cancel_reason || a.reason || "",
    cancelledAt: a.cancelled_at || a.cancel_date || a.cancelled_on || "",
    timeline: Array.isArray(a.refund_timeline) ? a.refund_timeline : null,
    cancellationId: pickCancellationId(a),
    // post-session info (approval / dispute)
    rawStatus,
    disputeId,
    disputeStatus,
    notes: a.notes ?? "",
    apiKeys: Object.keys(a || {}),
  };
}

// Session start time (ms). Reads the first clock time of "11:00 AM - 12:00 PM".
export function startOf(a) {
  if (!a.date) return null;
  let mins = 23 * 60 + 59;
  const m = String(a.time || "").match(/(\d{1,2})(?::(\d{2}))?\s*([AaPp][Mm])?/);
  if (m && (m[2] || m[3])) {
    let h = Number(m[1]);
    const ap = m[3]?.toLowerCase();
    if (ap === "pm" && h < 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    mins = h * 60 + Number(m[2] || 0);
  }
  const d = asDate(a.date);
  d.setMinutes(mins);
  return d.getTime();
}

// "5 h 20 m" / "35 min" / "2 days 3 h"
export function leftText(ms) {
  if (ms <= 0) return "0 min";
  const mins = Math.floor(ms / 60000);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `${d} day${d > 1 ? "s" : ""} ${h} h`;
  if (h > 0) return `${h} h ${m} m`;
  return `${m} min`;
}

export function cancelState(a) {
  // only "upcoming" can be cancelled ("review" = session already over)
  if (a.status !== "upcoming" || a.bookingId == null) return { can: false, why: "" };
  const start = startOf(a);
  if (start == null || Date.now() < start - CANCEL_CUTOFF_HOURS * 3600000) return { can: true, why: "" };
  return {
    can: false,
    why:
      CANCEL_CUTOFF_HOURS > 0
        ? `Sessions can only be cancelled up to ${CANCEL_CUTOFF_HOURS} hour${CANCEL_CUTOFF_HOURS > 1 ? "s" : ""} before they start.`
        : "This session has already started, so it can't be cancelled online.",
  };
}

// Is there 24 hours left? -> which policy applies + what the patient gets back.
export function policyFor(a) {
  const start = startOf(a);
  const msLeft = start == null ? 0 : start - Date.now();
  const full = msLeft >= FULL_REFUND_HOURS * 3600000;
  const pct = full ? 100 : PARTIAL_REFUND_PERCENT;
  const paid = a.paid ? toNumber(a.amount) : 0;
  return {
    full,
    pct,
    left: leftText(msLeft),
    paid,
    amount: paid ? Math.round(((paid * pct) / 100) * 100) / 100 : 0,
  };
}

/* ---- refund tracking (Flipkart style): which steps are done ---- */

export const REFUND_DEFS = [
  { label: "Cancellation requested", note: "You cancelled this booking.", doneNote: "You cancelled this booking." },
  { label: "Cancellation confirmed", note: "Our team is reviewing your request and the refund amount.", doneNote: "Approved by our team." },
  { label: "Refund initiated", note: "Your refund will be sent to your original payment method.", doneNote: "Refund has been sent to your original payment method." },
  { label: "Refund credited", note: `Reaches your account in 5 to ${REFUND_DAYS} working days.`, doneNote: "Credited to your original payment method." },
];

export function refundSteps(a) {
  const amt = toNumber(a.refundAmount);
  const hasRefund = !!a.paid || amt > 0 || /refund/.test(a.payStatus || "") || /refund/i.test(a.refundStatus || "");
  const s = `${a.refundStatus || ""} ${a.payStatus || ""}`.toLowerCase();
  const failed = /fail|reject/.test(s);

  // the backend can send the exact steps
  if (Array.isArray(a.timeline) && a.timeline.length) {
    const steps = a.timeline.map((x, i) => ({
      label: x.label || x.title || `Step ${i + 1}`,
      note: x.note || x.description || "",
      at: x.at || x.time || x.date || "",
      done: !!(x.done ?? x.completed ?? x.at),
    }));
    return { steps, failed, hasRefund, doneCount: steps.filter((x) => x.done).length };
  }

  if (!hasRefund) {
    const steps = [
      { label: "Cancellation requested", note: "You cancelled this booking.", at: a.cancelledAt, done: true },
      { label: "Booking cancelled", note: "No payment was taken, so no refund is needed.", at: "", done: true },
    ];
    return { steps, failed: false, hasRefund, doneCount: 2 };
  }

  let done = 1;
  if (/refunded|complete|credit|success/.test(s)) done = 4;
  else if (/initiat|process|progress/.test(s)) done = 3;
  else if (/approv|confirm|review/.test(s)) done = 2;

  const defs = REFUND_DEFS;
  const steps = defs.map((d, i) => ({ label: d.label, note: i < done ? d.doneNote : d.note, at: i === 0 ? a.cancelledAt : "", done: i < done }));
  return { steps, failed, hasRefund, doneCount: done };
}

export const STATUS = {
  completed: { pill: "bg-emerald-50 text-emerald-700 ring-emerald-100", dot: "bg-emerald-500" },
  upcoming: { pill: "bg-sky-50 text-sky-700 ring-sky-100", dot: "bg-sky-500" },
  review: { pill: "bg-amber-50 text-amber-800 ring-amber-100", dot: "bg-amber-500" },
  cancelled: { pill: "bg-rose-50 text-rose-700 ring-rose-100", dot: "bg-rose-400" },
  other: { pill: "bg-slate-100 text-slate-600 ring-slate-200", dot: "bg-slate-400" },
};

export const FILTERS = [
  { id: "all", label: "All" },
  { id: "upcoming", label: "Upcoming" },
  { id: "review", label: "Needs action" },
  { id: "completed", label: "Completed" },
  { id: "drafts", label: "Drafts" },
  { id: "cancelled", label: "Cancelled" },
];

export const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(m) || m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr${h > 1 ? "s" : ""} ago`;
  const d = Math.round(h / 24);
  return `${d} day${d > 1 ? "s" : ""} ago`;
};

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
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