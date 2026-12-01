// src/lib/bookingDrafts.js
// Booking drafts: when a patient fills in the booking steps but leaves before paying,
// what they entered is kept here so they can carry on later from the same step.
//
// Stored in this browser (localStorage), one list per patient phone number.
// The server also keeps its own draft row (POST /patient/booking/save); when the patient
// resumes, BookingFlow re-sends the saved answers so both stay in step.
// A draft is removed as soon as the payment succeeds.

const KEY = "medicore_booking_drafts";
const EVENT = "medicore:drafts";

const owner = (user) => String(user?.phone || user?.id || "guest").replace(/\D/g, "") || "guest";

function readAll() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

function writeAll(all) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
    window.dispatchEvent(new Event(EVENT));
  } catch {
    /* storage full or blocked: drafts are a convenience, so fail quietly */
  }
}

// Only the fields the booking dialog and the Activities page need.
const slimTherapist = (t) => ({
  id: t.id,
  name: t.name,
  specialty: t.specialty,
  photo: t.photo,
  session_fee: t.session_fee,
  session_duration: t.session_duration,
});

/** All drafts for this patient, newest first. */
export function listDrafts(user) {
  const list = readAll()[owner(user)] || [];
  return [...list].sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
}

/** The draft for one therapist, or null. */
export function getDraft(user, therapistId) {
  return listDrafts(user).find((d) => String(d.therapist?.id) === String(therapistId)) || null;
}

/** Create or update the draft for this therapist. */
export function saveDraft(user, therapist, { step, form }) {
  const all = readAll();
  const k = owner(user);
  const rest = (all[k] || []).filter((d) => String(d.therapist?.id) !== String(therapist.id));
  all[k] = [{ therapist: slimTherapist(therapist), step, form, updatedAt: new Date().toISOString() }, ...rest];
  writeAll(all);
}

/** Remove the draft for this therapist (after payment, or "Start over" / "Discard"). */
export function removeDraft(user, therapistId) {
  const all = readAll();
  const k = owner(user);
  all[k] = (all[k] || []).filter((d) => String(d.therapist?.id) !== String(therapistId));
  writeAll(all);
}

/** Call `fn` whenever drafts change (this tab or another tab). Returns an unsubscribe function. */
export function onDraftsChange(fn) {
  const storage = (e) => e.key === KEY && fn();
  window.addEventListener(EVENT, fn);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener("storage", storage);
  };
}

export const STEP_LABELS = ["Session type", "Mode", "Date & time", "Plan", "About you", "Review & pay"];

/* ------------------------------------------------------------------ */
/* "About you" details remembered for the next booking                */
/* ------------------------------------------------------------------ */
// The server returns name / email / gender with every booking/save, but not the year of birth,
// so the last details the patient entered are also kept here and pre-filled next time.

const ABOUT_KEY = "medicore_patient_about";

/** { name, email, gender, yob } the patient used last time, or {} */
export function recallAbout(user) {
  try {
    const all = JSON.parse(localStorage.getItem(ABOUT_KEY) || "{}");
    return all[owner(user)] || {};
  } catch {
    return {};
  }
}

/** Remember the "About you" details after they are saved. */
export function rememberAbout(user, { name, email, gender, yob }) {
  try {
    const all = JSON.parse(localStorage.getItem(ABOUT_KEY) || "{}");
    all[owner(user)] = { name, email, gender, yob };
    localStorage.setItem(ABOUT_KEY, JSON.stringify(all));
  } catch {
    /* storage blocked: the patient just types them again */
  }
}

/* ------------------------------------------------------------------ */
/* Drafts kept on the server (GET /patient/booking/draft)              */
/* ------------------------------------------------------------------ */
// The server keeps the patient's latest unpaid booking. It is turned into the same shape as the
// browser drafts above, so the doctor list and Activities can show both together.
// Opening the booking popup creates an empty server draft straight away, so a server draft only
// counts once the patient has picked at least a session type or a mode.

const DISMISSED_KEY = "medicore_dismissed_server_drafts";
const pad2 = (n) => String(n).padStart(2, "0");
const ymdLocal = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const clock12 = (mins) => {
  const h = Math.floor(mins / 60);
  return `${pad2(h % 12 === 0 ? 12 : h % 12)}:${pad2(mins % 60)} ${h < 12 ? "AM" : "PM"}`;
};
const minutesOf = (v) => {
  const s = String(v || "").trim();
  let m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m) return +m[1] * 60 + +m[2];
  m = s.match(/^(\d{1,2}):(\d{2})\s*([AP]M)$/i);
  if (m) return ((+m[1] % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + +m[2];
  return null;
};

function readDismissed() {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_KEY) || "[]");
  } catch {
    return [];
  }
}

/** A server draft row -> { therapist, step, form, updatedAt, serverId }, or null if it isn't a real draft. */
export function draftFromServer(b) {
  if (!b || (b.status && b.status !== "draft")) return null;
  if (!b.plan_type && !b.mode_of_session) return null; // popup opened, nothing chosen yet
  if (readDismissed().includes(b.id)) return null;

  const t = b.therapist || { id: b.therapist_id };
  let date = "";
  if (b.booking_date) {
    const s = String(b.booking_date);
    date = /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ymdLocal(new Date(s)); // UTC timestamp -> local date
  }
  const start = minutesOf(b.start_time);
  const end = minutesOf(b.end_time);
  const slot = start != null && end != null ? `${clock12(start)} – ${clock12(end)}` : "";

  // the step the patient reached (the server fills name/email itself, so those don't count)
  let step = 1;
  if (b.mode_of_session) step = 2;
  if (date && slot) step = 3;
  if (date && slot && Number(b.sessions_count) >= 1) step = 4;

  return {
    serverId: b.id,
    therapist: slimTherapist(t),
    step,
    form: { session: b.plan_type || "", mode: b.mode_of_session || "", date, slot },
    updatedAt: b.updated_at || b.created_at || new Date().toISOString(),
  };
}

/** Browser drafts + the server draft, one per doctor (the browser copy wins: it knows the exact step). */
export function mergeDrafts(local, server) {
  const out = [...(local || [])];
  if (server && !out.some((d) => String(d.therapist?.id) === String(server.therapist?.id))) out.push(server);
  return out.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
}

/** "Discard": forget the browser copy and stop showing the server one (there's no delete API yet). */
export function dismissDraft(user, therapistId, serverId) {
  removeDraft(user, therapistId);
  if (serverId) {
    try {
      const list = readDismissed();
      if (!list.includes(serverId)) localStorage.setItem(DISMISSED_KEY, JSON.stringify([...list, serverId].slice(-50)));
    } catch {
      /* ignore */
    }
  }
  window.dispatchEvent(new Event(EVENT));
}