"use client";

// src/app/therapist/dashboard/booking/[bookingId]/TherapistBookingChat.js
// Therapist-side chat for ONE booking. 2 modes (automatic):
//
// 1) "session"  (no dispute)
//    - Opens 3 minutes before start. Therapist taps "I've joined" -> POST /therapist/appointments/{id}/join
//    - History: GET  /therapist/booking-chat/{id}/messages
//    - Send:    POST /therapist/booking-chat/{id}/send { message }
//
// 2) "dispute"  (booking.disputeId exists / status = disputed)
//    - Open while dispute_status is not closed/resolved
//    - History: GET  /therapist/disputes/{dispute_id}/messages
//    - Send:    POST /therapist/disputes/{dispute_id}/send { message }
//    - sender_type: patient | therapist | admin

import { useCallback, useEffect, useRef, useState } from "react";

const JOIN_PATH = (id) => `/therapist/appointments/${id}/join`; // POST
const SEND_PATH = (id) => `/therapist/booking-chat/${id}/send`; // POST { message }
const MESSAGES_PATH = (id) => `/therapist/booking-chat/${id}/messages`; // GET
const DISPUTE_SEND_PATH = (id) => `/therapist/disputes/${id}/send`; // POST { message }
const DISPUTE_MESSAGES_PATH = (id) => `/therapist/disputes/${id}/messages`; // GET

const STATUS_POLL_MS = 10000;
const MESSAGE_POLL_MS = 4000;
const OPEN_BEFORE_MS = 3 * 60 * 1000;

const joinedValue = (v) => (v && !/not\s*joined/i.test(String(v)) ? String(v) : "");

function left(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const p = (n) => String(n).padStart(2, "0");
  if (d) return `${d}d ${h}h ${m}m`;
  if (h) return `${h}h ${p(m)}m ${p(s % 60)}s`;
  return `${p(m)}m ${p(s % 60)}s`;
}

const clockTime = (ms) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const msgTime = (iso) => {
  const t = new Date(String(iso).replace(" ", "T")).getTime();
  return Number.isFinite(t) ? clockTime(t) : "";
};

// booking: normalized row from appointments.js
// call(path, { method, body }) -> parsed JSON (throws on error)     refresh() -> reloads the booking
export default function TherapistBookingChat({ booking, call, refresh, patientName = "The patient" }) {
  const [messages, setMessages] = useState([]);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [joinedLocal, setJoinedLocal] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const bookingId = booking?.id;
  const start = booking?.startMs ?? null;
  const end = booking?.endMs ?? null;
  const opensAt = start != null ? start - OPEN_BEFORE_MS : null;

  // ---- dispute info (from the appointments API row)
  const disputeId = booking?.disputeId ?? null;
  const isDisputed = booking?.status === "disputed";
  const disputeClosed = ["closed", "resolved"].includes(String(booking?.disputeStatus || "").toLowerCase());
  const mode = disputeId || isDisputed ? "dispute" : "session";

  // ---- session-mode state
  const therapistJoined = joinedValue(booking?.therapistJoinedAt) || (joinedLocal ? "joined" : "");
  const patientJoined = joinedValue(booking?.patientJoinedAt);

  const closedByStatus = booking?.status && booking.status !== "scheduled"; // completed / pending_approval / no-show / cancelled
  const notOpen = mode === "session" && opensAt != null && now < opensAt;
  const ended = mode === "session" && (closedByStatus || (end != null && now > end));
  const canJoin = mode === "session" && !notOpen && !ended && !therapistJoined;

  const chatOpen = mode === "dispute" ? !!disputeId && !disputeClosed : !notOpen && !!therapistJoined && !ended;

  const messagesPath = mode === "dispute" ? DISPUTE_MESSAGES_PATH(disputeId) : MESSAGES_PATH(bookingId);
  const sendPath = mode === "dispute" ? DISPUTE_SEND_PATH(disputeId) : SEND_PATH(bookingId);

  // clear old messages when switching session chat <-> dispute chat
  useEffect(() => {
    setMessages([]);
  }, [mode, disputeId]);

  const loadMessages = useCallback(async () => {
    if (bookingId == null) return;
    if (mode === "dispute" && !disputeId) return;
    try {
      const res = await call(messagesPath);
      if (Array.isArray(res?.data)) setMessages(res.data);
    } catch {
      /* keep what we have */
    }
  }, [call, bookingId, mode, disputeId, messagesPath]);

  // session mode: poll joined status while the window is open
  useEffect(() => {
    if (mode !== "session" || notOpen || ended) return;
    const id = setInterval(() => refresh?.(), STATUS_POLL_MS);
    return () => clearInterval(id);
  }, [mode, notOpen, ended, refresh]);

  // dispute mode: poll the row now and then so we notice when the dispute gets closed
  useEffect(() => {
    if (mode !== "dispute" || disputeClosed) return;
    const id = setInterval(() => refresh?.(), STATUS_POLL_MS * 3);
    return () => clearInterval(id);
  }, [mode, disputeClosed, refresh]);

  // messages
  useEffect(() => {
    if (mode === "session") {
      if (notOpen || !therapistJoined) return;
      loadMessages();
      if (ended) return;
    } else {
      if (!disputeId) return;
      loadMessages(); // history stays readable even after the dispute is closed
      if (disputeClosed) return;
    }
    const id = setInterval(loadMessages, MESSAGE_POLL_MS);
    return () => clearInterval(id);
  }, [mode, notOpen, therapistJoined, ended, disputeId, disputeClosed, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  // POST /therapist/appointments/{id}/join
  const join = async () => {
    if (!canJoin || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await call(JOIN_PATH(bookingId), { method: "POST", body: {} });
      if (res && res.status === false) throw new Error(res.message || "Couldn't mark you as joined.");
      setJoinedLocal(true);
      await refresh?.();
    } catch (e) {
      setError(e?.message || "Couldn't mark you as joined. Try again.");
    } finally {
      setBusy(false);
    }
  };

  // POST (session) /therapist/booking-chat/{id}/send | (dispute) /therapist/disputes/{id}/send   { message }
  const send = async (e) => {
    e?.preventDefault();
    const message = draft.trim();
    if (!message || !chatOpen || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await call(sendPath, { method: "POST", body: { message } });
      if (res && res.status === false) throw new Error(res.message || "Couldn't send your message.");
      setDraft("");
      await loadMessages();
    } catch (err) {
      setError(err?.message || "Couldn't send your message.");
    } finally {
      setBusy(false);
    }
  };

  let status;
  if (mode === "dispute") {
    status = !disputeId
      ? { tone: "amber", text: "We couldn't find the dispute for this booking. Please refresh." }
      : disputeClosed
      ? { tone: "slate", text: "This dispute is closed. Chat is read-only." }
      : { tone: "rose", text: `${patientName} raised a dispute. Reply here with your side or any proof.` };
  } else if (start == null) status = { tone: "slate", text: "Session time is missing." };
  else if (closedByStatus) status = { tone: "slate", text: "This session is closed. Chat is read-only." };
  else if (notOpen) status = { tone: "slate", text: `Chat opens at ${clockTime(opensAt)} (3 min before the session)`, big: left(opensAt - now) };
  else if (ended) status = { tone: "slate", text: "This session has ended. Chat is closed." };
  else if (!therapistJoined) status = { tone: "violet", text: "Chat is open. Tap “I've joined” to enter." };
  else if (!patientJoined) status = { tone: "amber", text: `Waiting for ${patientName} to join. We'll let you know here.` };
  else status = { tone: "green", text: `${patientName} has joined. You can chat now.` };

  const tones = {
    slate: "bg-slate-50 text-slate-700 ring-slate-200",
    violet: "bg-violet-50 text-violet-800 ring-violet-200",
    amber: "bg-amber-50 text-amber-800 ring-amber-200",
    green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    rose: "bg-rose-50 text-rose-800 ring-rose-200",
  };

  const title = mode === "dispute" ? "Dispute chat" : "Session chat";
  const subtitle = mode === "dispute" ? "Talk to the patient and our support team about this session." : "Join when the session starts and chat with your patient.";

  const emptyText = chatOpen
    ? mode === "dispute"
      ? "No messages yet. Share your side here."
      : "No messages yet. Say hi."
    : mode === "dispute"
    ? "No messages in this dispute."
    : "Messages will show here once the chat opens.";

  const placeholder = chatOpen ? "Type your message…" : mode === "dispute" ? "Dispute is closed" : "Chat is locked";

  return (
    <section className="overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200/70">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="text-lg font-extrabold tracking-tight text-slate-900">{title}</h2>
        <p className="text-sm text-slate-500">{subtitle}</p>
      </div>

      <div className="space-y-4 p-5">
        <div className={`rounded-2xl p-4 ring-1 ${tones[status.tone]}`} role="status">
          <p className="text-sm font-semibold">{status.text}</p>
          {status.big && <p className="mt-1 text-3xl font-extrabold tabular-nums">{status.big}</p>}
        </div>

        {mode === "session" && (
          <>
            <button
              type="button"
              onClick={join}
              disabled={!canJoin || busy}
              className="w-full rounded-full bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
            >
              {therapistJoined ? "You've joined ✓" : busy ? "Please wait…" : notOpen ? "I've joined (opens 3 min before)" : "I've joined"}
            </button>

            <div className="flex gap-3 text-xs">
              <span className={`rounded-full px-3 py-1 font-semibold ${therapistJoined ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>You: {therapistJoined ? "joined" : "not joined"}</span>
              <span className={`rounded-full px-3 py-1 font-semibold ${patientJoined ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>Patient: {patientJoined ? "joined" : "not joined"}</span>
            </div>
          </>
        )}

        {mode === "dispute" && (
          <div className="flex flex-wrap gap-3 text-xs">
            <span className={`rounded-full px-3 py-1 font-semibold ${joinedValue(booking?.therapistJoinedAt) ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
              You: {joinedValue(booking?.therapistJoinedAt) ? "joined the session" : "did not join"}
            </span>
            <span className={`rounded-full px-3 py-1 font-semibold ${patientJoined ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
              Patient: {patientJoined ? "joined the session" : "did not join"}
            </span>
          </div>
        )}

        <div className={`h-80 space-y-2 overflow-y-auto rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200 ${chatOpen || mode === "dispute" ? "" : "opacity-60"}`}>
          {messages.length === 0 && <p className="py-14 text-center text-sm text-slate-400">{emptyText}</p>}
          {messages.map((m, i) => {
            const sender = String(m.sender_type || "").toLowerCase();
            const mine = sender === "therapist";
            const label = sender === "admin" ? "Support" : sender === "patient" ? patientName : "";
            return (
              <div key={m.id ?? i} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm [overflow-wrap:anywhere] ${mine ? "bg-emerald-600 text-white" : "bg-white text-slate-800 ring-1 ring-slate-200"}`}>
                  {!mine && mode === "dispute" && label && <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>}
                  <p>{m.message}</p>
                  {m.created_at && <p className={`mt-0.5 text-[10px] ${mine ? "text-emerald-100" : "text-slate-400"}`}>{msgTime(m.created_at)}</p>}
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <form onSubmit={send} className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={!chatOpen || busy}
            placeholder={placeholder}
            className="min-w-0 flex-1 rounded-full bg-slate-50 px-4 py-2.5 text-sm outline-none ring-1 ring-slate-200 focus:bg-white focus:ring-2 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
          />
          <button type="submit" disabled={!chatOpen || busy || !draft.trim()} className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
            Send
          </button>
        </form>
      </div>
    </section>
  );
}