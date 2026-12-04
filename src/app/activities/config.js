/* ------------------------------ config ------------------------------ */

export const ACTIVITIES_PATH = "/patient/activities";
export const DRAFT_PATH = "/patient/booking/draft";
export const CANCEL_PATH = "/patient/booking/cancel";
export const refundPath = (id, tail) => `/patient/refund/${id}/${tail}`; // tail: tracking | messages | send

export const CANCEL_CUTOFF_HOURS = 0; // can cancel until the session starts (backend must enforce the same)
export const FULL_REFUND_HOURS = 24;
export const PARTIAL_REFUND_PERCENT = 50;
export const REFUND_DAYS = 7; // "expected by" = cancelled date + this many days
// TESTING ONLY: if /patient/activities does not send the cancellation id yet, put one here (e.g. 1)
// and every cancelled booking will use it for GET .../refund/{id}/tracking, GET .../messages and POST .../send.
// Set back to null once the backend sends `cancellation_id`.
export const FORCE_CANCELLATION_ID = null;
export const SIMULATE_CANCEL = false; // true = try the screens without calling the backend

export const CANCEL_REASONS = [
  "I have a schedule conflict",
  "I booked by mistake",
  "I want a different date or time",
  "I found another therapist",
  "Health or personal reasons",
  "Other",
];

// Quick options in the refund help chat
export const HELP_OPTIONS = ["Where is my refund?", "Refund amount looks wrong", "Refund not received in my account", "Change refund method", "Talk to an agent"];

export const I = {
  check: "M5 13l4 4L19 7",
  checks: "M2 13l4 4L16 7M10 17l1 1L22 7",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2",
  video: "M3 7a2 2 0 012-2h9a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM16 10l5-3v10l-5-3",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  pin: "M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z",
  close: "M6 6l12 12M18 6L6 18",
  arrow: "M5 12h14M13 6l6 6-6 6",
  next: "M9 6l6 6-6 6",
  back: "M15 6l-6 6 6 6",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  refresh: "M3 12a9 9 0 019-9 9.8 9.8 0 016.7 2.8L21 8M21 3v5h-5M21 12a9 9 0 01-9 9 9.8 9.8 0 01-6.7-2.8L3 16M3 21v-5h5",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4 12.5-12.5z",
  heart: "M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  user: "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z",
  card: "M3 6a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6zM3 10h18",
  help: "M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1-1.5 2M12 17h.01",
  ban: "M12 21a9 9 0 100-18 9 9 0 000 18zM5.6 5.6l12.8 12.8",
  send: "M22 2L11 13M22 2l-7 20-4-9-9-4z",
  headset: "M4 14v-2a8 8 0 0116 0v2M4 14h3v5H5a1 1 0 01-1-1v-4zM20 14h-3v5h2a1 1 0 001-1v-4z",
  chat: "M21 12a8 8 0 01-11.6 7.1L3 21l1.9-5.4A8 8 0 1121 12z",
};