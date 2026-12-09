"use client";

// activities/components/BookingChat.js
// One chat card, 3 modes (decided automatically):
//
// 1) "session"  (status = confirmed)
//    - Opens 3 minutes before start. Patient taps "I've joined" -> POST /patient/appointments/{id}/join
//    - History: GET  /patient/booking-chat/{id}/messages
//    - Send:    POST /patient/booking-chat/{id}/send { message }
//
// 2) "locked"   (status = pending_approval, no dispute yet)
//    - Chat is disabled. Opens only if the patient raises a dispute.
//
// 3) "dispute"  (status = disputed OR dispute_id exists)
//    - Always open (unless dispute is closed/resolved).
//    - dispute_id comes from: prop -> row.chat.dispute_id -> GET /patient/appointments/{id}/dispute (fallback)
//    - History: GET  /patient/disputes/{dispute_id}/messages
//    - Send:    POST /patient/disputes/{dispute_id}/send { message }
//    - sender_type: patient | therapist | admin

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const JOIN_PATH = (id) => `/patient/appointments/${id}/join`; // POST
const SEND_PATH = (id) => `/patient/booking-chat/${id}/send`; // POST { message }
const MESSAGES_PATH = (id) => `/patient/booking-chat/${id}/messages`; // GET
const DISPUTE_SEND_PATH = (id) => `/patient/disputes/${id}/send`; // POST { message }
const DISPUTE_MESSAGES_PATH = (id) => `/patient/disputes/${id}/messages`; // GET
const DISPUTE_LOOKUP_PATH = (id) => `/patient/appointments/${id}/dispute`; // GET -> { data: { dispute_id, status } }
const ACTIVITIES_PATH = "/patient/activities";
const STATUS_POLL_MS = 10000; // joined / not joined
const MESSAGE_POLL_MS = 4000; // new chat messages
const OPEN_BEFORE_MS = 3 * 60 * 1000; // chat + join button open 3 minutes before start

const joinedValue = (v) => (v && !/not\s*joined/i.test(String(v)) ? String(v) : "");

// "12:00 PM – 01:00 PM" -> { start, end } in ms for the given YYYY-MM-DD
function slotTimes(dateRaw, slot) {
  const d = String(dateRaw || "").slice(0, 10);
  const parts = String(slot || "").split(/\s*[-–—]\s*/);
  const at = (txt) => {
    const m = String(txt || "").match(/(\d{1,2}):(\d{2})\s*([AaPp][Mm])?/);
    if (!d || !m) return null;
    let h = Number(m[1]);
    const ap = m[3]?.toLowerCase();
    if (ap === "pm" && h < 12) h += 12;
    if (ap === "am" && h === 12) h = 0;
    const x = new Date(`${d}T00:00:00`);
    x.setMinutes(h * 60 + Number(m[2]));
    return x.getTime();
  };
  return { start: at(parts[0]), end: at(parts[1]) };
}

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
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? clockTime(t) : "";
};

export default function BookingChat({ row, authFetch, therapistName = "Your therapist", disputeId: disputeIdProp = null }) {
  const [data, setData] = useState(row);
  const [messages, setMessages] = useState([]);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [joinedLocal, setJoinedLocal] = useState(false);
  const [resolvedDispute, setResolvedDispute] = useState(null); // { id, status } from lookup endpoint
  const bottomRef = useRef(null);

  useEffect(() => setData(row), [row]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const bookingId = row?.booking_id;
  const bookingStatus = String(data?.status || "").toLowerCase();
  const isDisputed = bookingStatus === "disputed";

  const disputeId = disputeIdProp ?? data?.chat?.dispute_id ?? resolvedDispute?.id ?? null;
  const disputeStatus = String(data?.chat?.status ?? resolvedDispute?.status ?? "").toLowerCase();
  const disputeClosed = ["closed", "resolved"].includes(disputeStatus);

  // disputed status iruntha eppovum dispute mode (session chat ku fallback aagakoodadhu)
  const mode = disputeId || isDisputed ? "dispute" : bookingStatus === "pending_approval" ? "locked" : "session";

  // session-mode timing
  const { start, end } = useMemo(() => slotTimes(data?.date_raw, data?.time_slot), [data]);
  const opensAt = start != null ? start - OPEN_BEFORE_MS : null;

  const patientJoined = joinedValue(data?.patient_joined_at) || (joinedLocal ? "joined" : "");
  const therapistJoined = joinedValue(data?.therapist_joined_at);

  const notOpen = mode === "session" && opensAt != null && now < opensAt;
  const ended = mode === "session" && end != null && now > end;
  const canJoin = mode === "session" && !notOpen && !ended && !patientJoined;

  const chatOpen = mode === "dispute" ? !!disputeId && !disputeClosed : mode === "session" ? !notOpen && !!patientJoined && !ended : false;

  const messagesPath = mode === "dispute" ? DISPUTE_MESSAGES_PATH(disputeId) : MESSAGES_PATH(bookingId);
  const sendPath = mode === "dispute" ? DISPUTE_SEND_PATH(disputeId) : SEND_PATH(bookingId);

  // clear old messages when we switch between session chat and dispute chat
  useEffect(() => {
    setMessages([]);
  }, [mode, disputeId]);

  // joined / not joined status from the activities API
  const refresh = useCallback(async () => {
    try {
      const res = await authFetch(ACTIVITIES_PATH);
      const fresh = (res?.data?.activities || []).find((a) => String(a.booking_id) === String(bookingId));
      if (fresh) setData(fresh);
    } catch {
      /* keep what we have */
    }
  }, [authFetch, bookingId]);

  // fallback: status is disputed but activities row has no chat.dispute_id -> ask the lookup endpoint
  useEffect(() => {
    if (!isDisputed || disputeIdProp || data?.chat?.dispute_id || resolvedDispute || bookingId == null) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch(DISPUTE_LOOKUP_PATH(bookingId));
        const d = res?.data;
        if (!cancelled && d?.dispute_id) setResolvedDispute({ id: d.dispute_id, status: d.status });
      } catch {
        /* will retry on next refresh */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isDisputed, disputeIdProp, data, resolvedDispute, bookingId, authFetch]);

  // chat history
  const loadMessages = useCallback(async () => {
    if (bookingId == null || mode === "locked") return;
    if (mode === "dispute" && !disputeId) return; // id innum varala
    try {
      const res = await authFetch(messagesPath);
      if (Array.isArray(res?.data)) setMessages(res.data);
    } catch {
      /* keep what we have */
    }
  }, [authFetch, bookingId, mode, disputeId, messagesPath]);

  // poll joined status while the session window is open
  useEffect(() => {
    if (mode !== "session" || notOpen || ended) return;
    const id = setInterval(refresh, STATUS_POLL_MS);
    return () => clearInterval(id);
  }, [mode, notOpen, ended, refresh]);

  // dispute mode: poll the row too so we notice when the dispute gets closed
  useEffect(() => {
    if (mode !== "dispute" || disputeClosed) return;
    const id = setInterval(refresh, STATUS_POLL_MS * 3);
    return () => clearInterval(id);
  }, [mode, disputeClosed, refresh]);

  // load history. Session: once open. Dispute: always (even when closed, read-only). Then poll while open.
  useEffect(() => {
    if (mode === "locked") return;
    if (mode === "session" && !chatOpen) return;
    loadMessages();
    if (!chatOpen) return;
    const id = setInterval(loadMessages, MESSAGE_POLL_MS);
    return () => clearInterval(id);
  }, [mode, chatOpen, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  // POST /patient/appointments/{id}/join -> { status: true, message: "You joined the session." }
  const join = async () => {
    if (!canJoin || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await authFetch(JOIN_PATH(bookingId), { method: "POST", body: {} });
      if (res && res.status === false) throw new Error(res.message || "Couldn't mark you as joined.");
      setJoinedLocal(true);
      await refresh();
    } catch (e) {
      setError(e?.message || "Couldn't mark you as joined. Try again.");
    } finally {
      setBusy(false);
    }
  };

  // POST (session) /patient/booking-chat/{id}/send  |  (dispute) /patient/disputes/{id}/send   { message }
  const send = async (e) => {
    e?.preventDefault();
    const message = draft.trim();
    if (!message || !chatOpen || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await authFetch(sendPath, { method: "POST", body: { message } });
      if (res && res.status === false) throw new Error(res.message || "Couldn't send your message.");
      setDraft("");
      await loadMessages();
    } catch (err) {
      setError(err?.message || "Couldn't send your message.");
    } finally {
      setBusy(false);
    }
  };

  // one status line that tells the patient what is happening
  let status;
  if (mode === "dispute") {
    status = !disputeId
      ? { tone: "slate", text: "Loading your dispute chat…" }
      : disputeClosed
      ? { tone: "slate", text: "This dispute is closed. Chat is read-only." }
      : { tone: "rose", text: "Dispute chat is open. Share details or screenshots with our team." };
  } else if (mode === "locked") {
    status = { tone: "slate", text: "Chat is disabled. It opens only if you raise a dispute." };
  } else if (start == null) status = { tone: "slate", text: "Session time is missing." };
  else if (notOpen) status = { tone: "slate", text: `Chat opens at ${clockTime(opensAt)} (3 min before the session)`, big: left(opensAt - now) };
  else if (ended) status = { tone: "slate", text: "This session has ended. Chat is closed." };
  else if (!patientJoined) status = { tone: "violet", text: "Chat is open. Tap “I've joined” to enter." };
  else if (!therapistJoined) status = { tone: "amber", text: `Waiting for ${therapistName} to join. We'll let you know here.` };
  else status = { tone: "green", text: `${therapistName} has joined. You can chat now.` };

  const tones = {
    slate: "bg-slate-50 text-slate-700 ring-slate-200",
    violet: "bg-violet-50 text-violet-800 ring-violet-200",
    amber: "bg-amber-50 text-amber-800 ring-amber-200",
    green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    rose: "bg-rose-50 text-rose-800 ring-rose-200",
  };

  const title = mode === "dispute" ? "Dispute chat" : "Booking chat";
  const subtitle =
    mode === "dispute" ? "Talk to our support team about this session." : mode === "locked" ? "Approve the session, or raise a dispute to start a chat." : "Join when the session starts and chat with your therapist.";

  const emptyText =
    mode === "locked"
      ? "Chat is disabled."
      : chatOpen
      ? mode === "dispute"
        ? "No messages yet. Describe the issue here."
        : "No messages yet. Say hi."
      : mode === "dispute"
      ? disputeId
        ? "No messages in this dispute."
        : "Loading…"
      : "Messages will show here once the chat opens.";

  const placeholder = chatOpen ? "Type your message…" : mode === "locked" ? "Chat opens only if you raise a dispute" : mode === "dispute" ? (disputeId ? "Dispute is closed" : "Loading…") : "Chat is locked";

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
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
              className="w-full rounded-full bg-violet-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
            >
              {patientJoined ? "You've joined ✓" : busy ? "Please wait…" : notOpen ? "I've joined (opens 3 min before)" : "I've joined"}
            </button>

            <div className="flex gap-3 text-xs">
              <span className={`rounded-full px-3 py-1 font-semibold ${patientJoined ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>You: {patientJoined ? "joined" : "not joined"}</span>
              <span className={`rounded-full px-3 py-1 font-semibold ${therapistJoined ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>Therapist: {therapistJoined ? "joined" : "not joined"}</span>
            </div>
          </>
        )}

        <div className={`h-56 space-y-2 overflow-y-auto rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200 ${chatOpen || mode === "dispute" ? "" : "opacity-60"}`}>
          {messages.length === 0 && <p className="py-10 text-center text-sm text-slate-400">{emptyText}</p>}
          {messages.map((m, i) => {
            const sender = String(m.sender_type || "").toLowerCase();
            const mine = sender === "patient";
            const isAdmin = sender === "admin";
            return (
              <div key={m.id ?? i} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm [overflow-wrap:anywhere] ${mine ? "bg-violet-600 text-white" : "bg-white text-slate-800 ring-1 ring-slate-200"}`}>
                  {!mine && mode === "dispute" && <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{isAdmin ? "Support" : "Therapist"}</p>}
                  <p>{m.message}</p>
                  {m.created_at && <p className={`mt-0.5 text-[10px] ${mine ? "text-violet-200" : "text-slate-400"}`}>{msgTime(m.created_at)}</p>}
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {error && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

        <form onSubmit={send} className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={!chatOpen || busy}
            placeholder={placeholder}
            className="min-w-0 flex-1 rounded-full bg-slate-50 px-4 py-2.5 text-sm outline-none ring-1 ring-slate-200 focus:bg-white focus:ring-2 focus:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
          />
          <button type="submit" disabled={!chatOpen || busy || !draft.trim()} className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
            Send
          </button>
        </form>
      </div>
    </section>
  );
}