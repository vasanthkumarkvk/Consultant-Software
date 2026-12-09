// src/components/doctors/shared.js
// Constants and helpers shared by the doctor directory and the booking flow.

export const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";
export const FILE_BASE = API.replace(/\/api\/?$/, "") + "/storage/";
export const LIST_PATH = "/common";
export const OPTIONS_PATH = "/common/filter-options";
export const DETAIL_PATH = "/patient/therapists";
export const BOOKING_SAVE = "/patient/booking/save";
export const BOOKING_DRAFT = "/patient/booking/draft";
export const PAGE = 9;

export const ICONS = {
  search: "M21 21l-4.3-4.3M11 19a8 8 0 100-16 8 8 0 000 16z",
  close: "M6 6l12 12M18 6L6 18",
  play: "M7 4l13 8-13 8V4z",
  pause: "M8 5v14M16 5v14",
  arrow: "M5 12h14M13 6l6 6-6 6",
  globe: "M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18",
  check: "M5 13l4 4L19 7",
  filter: "M4 6h16M7 12h10M10 18h4",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4",
  lock: "M7 10V7a5 5 0 0110 0v3M5 10h14v11H5z",
  chevron: "M6 9l6 6 6-6",
  // booking flow
  back: "M19 12H5M11 6l-6 6 6 6",
  left: "M15 6l-6 6 6 6",
  right: "M9 6l6 6-6 6",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  video: "M3 7a2 2 0 012-2h9a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM16 10l5-3v10l-5-3",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
  pin: "M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z",
  edit: "M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2",
};

/* Header tones for cards (full class strings so Tailwind keeps them) */
export const TONES = [
  { bg: "bg-secondary", ring: "text-slate-900", avatar: "bg-secondary-light" },
  { bg: "bg-rose-100", ring: "text-rose-900", avatar: "bg-rose-200" },
  { bg: "bg-sky-100", ring: "text-sky-900", avatar: "bg-sky-200" },
  { bg: "bg-emerald-100", ring: "text-emerald-900", avatar: "bg-emerald-200" },
  { bg: "bg-primary-light", ring: "text-primary-dark", avatar: "bg-primary/30" },
  { bg: "bg-secondary-light", ring: "text-secondary-dark", avatar: "bg-secondary" },
];

export const PRICE_BUCKETS = [
  { id: "lt1000", label: "Under ₹1,000", test: (n) => n < 1000 },
  { id: "1000-1500", label: "₹1,000 – ₹1,500", test: (n) => n >= 1000 && n <= 1500 },
  { id: "gt1500", label: "Above ₹1,500", test: (n) => n > 1500 },
];

export const SORTS = [
  { id: "recommended", label: "Recommended" },
  { id: "fee-asc", label: "Fee: Low to High" },
  { id: "fee-desc", label: "Fee: High to Low" },
  { id: "exp-desc", label: "Most experienced" },
];

export const WRAP = "[overflow-wrap:anywhere]";

/* ---------------------------------------------------------------------- */
/* Helpers                                                                */
/* ---------------------------------------------------------------------- */

export const listOf = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
// Like listOf, but also splits "Stress, Depression, Anxiety" typed as one entry into separate items.
export const splitList = (v) => [
  ...new Set(
    listOf(v)
      .flatMap((x) => String(x).split(","))
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => x.charAt(0).toUpperCase() + x.slice(1))
  ),
];
export const fileUrl = (p) => (p ? (/^https?:\/\//i.test(p) ? p : `${FILE_BASE}${p}`) : null);
export const toneFor = (id) => TONES[Math.abs(Number(id) || 0) % TONES.length];
export const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : NaN;
};

export const initials = (name) => {
  const p = String(name || "?").trim().split(/\s+/);
  return `${p[0]?.[0] || "?"}${p.length > 1 ? p[p.length - 1][0] : ""}`.toUpperCase();
};

// Handles "1000", 1000 and "₹1,000" alike.
export const fee = (v) => {
  if (v === null || v === undefined || v === "") return "—";
  const s = String(v).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return `₹${Number(s).toLocaleString("en-IN")}`;
  return s;
};

export const hours = (v) => (v != null && v !== "" ? String(v) : "");

// A real token, not the string "undefined" / "null" that a broken login can leave behind.
export const isValidToken = (t) => typeof t === "string" && t.length > 0 && t !== "undefined" && t !== "null";

// Calls the patient API with the Bearer token.
// Throws an Error; e.auth = true means the token was rejected (401).
export async function patientApi(path, { method = "GET", body, token, signal } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    signal,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(isValidToken(token) ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await res.json().catch(() => ({}));

  if (res.status === 401) {
    const e = new Error(j.message || "Unauthenticated.");
    e.auth = true;
    throw e;
  }
  if (!res.ok || j.status === false) {
    // Laravel validation errors come as { errors: { field: ["message"] } }
    const firstValidation = j.errors ? Object.values(j.errors).flat()[0] : null;
    throw new Error(firstValidation || j.message || `Request failed (${res.status})`);
  }
  return j;
}