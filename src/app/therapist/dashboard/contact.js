"use client";

// src/app/therapist/dashboard/contact.js
// Support chat connected to the real API, with live refresh and unread badges.
//
//   GET  {API}/therapist/support/history   -> { status, data: [ticket{ id, subject, status, messages[] }] }
//   POST {API}/therapist/support/send      -> body { message }                 (starts a new chat)
//                                             body { ticket_id, message }      (continues a chat)
//
// Live refresh: the history is reloaded quietly every POLL_MS (and when the browser tab comes back
// into focus). New messages from support/bot show up by themselves.
// Unread: every support/bot message newer than the last time this chat was opened counts as "new".
// The "last seen" message id per chat is kept in this browser (localStorage).
//
// Props:
//   t               the therapist (name, email) shown in the "new chat" form
//   onUnauthorized  called on a 401 (log the therapist out)
//   onReactivated   called after the bot reactivates the account (reload the profile / dashboard)
//   onUnreadChange  (optional) called with the total unread count (use it for a sidebar badge)

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";
const HISTORY_PATH = "/therapist/support/history";
const SEND_PATH = "/therapist/support/send";
const TOKEN_KEY = "therapist_token";
const SEEN_KEY = "therapist_support_seen"; // { [ticketId]: lastSeenMessageId }
const POLL_MS = 10000; // how often new messages are checked

const P = {
  send: "M22 2L11 13M22 2l-7 20-4-9-9-4z",
  plus: "M12 5v14M5 12h14",
  back: "M15 18l-6-6 6-6",
  check: "M5 13l4 4L19 7",
  checks: "M2 13l4 4L16 7M10 17l1 1L22 7",
  chat: "M21 12a8 8 0 01-11.6 7.1L3 21l1.9-5.4A8 8 0 1121 12z",
  headset: "M4 14v-2a8 8 0 0116 0v2M4 14h3v5H5a1 1 0 01-1-1v-4zM20 14h-3v5h2a1 1 0 001-1v-4z",
  lock: "M7 11V7a5 5 0 0110 0v4M5 11h14v10H5z",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  refresh: "M3 12a9 9 0 019-9 9.8 9.8 0 016.7 2.8L21 8M21 3v5h-5M21 12a9 9 0 01-9 9 9.8 9.8 0 01-6.7-2.8L3 16M3 21v-5h5",
  down: "M12 5v14M5 12l7 7 7-7",
};

function Ico({ d, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const inputCls =
  "w-full rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-primary";

/* ------------------------------ helpers ------------------------------ */

const getToken = () => (typeof window === "undefined" ? null : localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY));

const isSolved = (tk) => String(tk?.status || "").toLowerCase() === "solved";
const isMine = (m) => /^(user|therapist)$/i.test(String(m?.sender_type || m?.sender || ""));
const lastMsg = (tk) => tk.messages[tk.messages.length - 1];
const updatedAt = (tk) => lastMsg(tk)?.created_at || tk.updated_at || tk.created_at || 0;
const realId = (m) => (typeof m?.id === "number" ? m.id : Number(m?.id) || 0); // temp bubbles ("tmp-…") count as 0

const fmtTime = (d) => (d ? new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "");
const dayKey = (d) => (d ? new Date(d).toDateString() : "");
const fmtDayLabel = (d) => {
  const x = new Date(d);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (x.toDateString() === today.toDateString()) return "Today";
  if (x.toDateString() === y.toDateString()) return "Yesterday";
  return x.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};
const fmtAgo = (d) => {
  if (!d) return "";
  const x = new Date(d);
  const diff = (Date.now() - x.getTime()) / 1000;
  if (diff < 60) return "now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d`;
  return x.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

// "last seen message id" per chat, kept in this browser
function readSeen() {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}") || {};
  } catch {
    return {};
  }
}
function writeSeen(map) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(map));
  } catch {
    /* storage full / blocked: unread badges just won't persist */
  }
}

// The server stores what was sent (e.g. "reactivate", "30"). Show the button text the therapist
// actually tapped ("Reactivate Account", "30 Days") by looking at the bot message just before.
function prettify(messages) {
  return messages.map((m, i) => {
    if (!isMine(m)) return { ...m, shown: m.message };
    if (m.shown) return m; // a bubble we added ourselves (already has its text)
    const prev = messages[i - 1];
    const hit = Array.isArray(prev?.options) ? prev.options.find((o) => String(o.id).toLowerCase() === String(m.message).trim().toLowerCase()) : null;
    return { ...m, shown: hit ? hit.text : m.message };
  });
}

// Send / history calls. Throws an Error with .auth = true on a 401.
async function call(path, { method = "GET", body, signal } = {}) {
  const token = getToken();
  if (!token) {
    const e = new Error("Please log in again.");
    e.auth = true;
    throw e;
  }
  const res = await fetch(`${API}${path}`, {
    method,
    signal,
    headers: { Accept: "application/json", Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    const e = new Error("Session expired. Please log in again.");
    e.auth = true;
    throw e;
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.status === false || j.status === "error") throw new Error(j.message || `Request failed (${res.status})`);
  return j;
}

/* ------------------------------ component ------------------------------ */

export function ContactSection({ t, onUnauthorized, onReactivated, onUnreadChange }) {
  const [tickets, setTickets] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all"); // all | open | solved
  const [activeId, setActiveId] = useState(null);
  const [sending, setSending] = useState(false); // waiting for the bot's reply
  const [composing, setComposing] = useState(false); // "new chat" screen
  const [newMessage, setNewMessage] = useState("");
  const [draft, setDraft] = useState("");
  const [formError, setFormError] = useState("");
  const [seen, setSeen] = useState({}); // { [ticketId]: lastSeenMessageId }
  const [seenReady, setSeenReady] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [fresh, setFresh] = useState(0); // new messages that arrived while scrolled up

  const bottomRef = useRef(null);
  const scrollRef = useRef(null);
  const authRef = useRef(onUnauthorized);
  const reactRef = useRef(onReactivated);
  const unreadRef = useRef(onUnreadChange);
  const busyRef = useRef(false); // true while a send is in flight (polling waits)
  const firstLoad = useRef(true);
  const prevCount = useRef(0);
  useEffect(() => {
    authRef.current = onUnauthorized;
    reactRef.current = onReactivated;
    unreadRef.current = onUnreadChange;
  }, [onUnauthorized, onReactivated, onUnreadChange]);

  // restore "last seen" from this browser
  useEffect(() => {
    setSeen(readSeen());
    setSeenReady(true);
  }, []);

  // GET /therapist/support/history. Returns the tickets (also stores them).
  const loadHistory = useCallback(async ({ silent = false, signal } = {}) => {
    try {
      const j = await call(HISTORY_PATH, { signal });
      const list = (Array.isArray(j.data) ? j.data : []).map((tk) => ({
        ...tk,
        messages: (Array.isArray(tk.messages) ? tk.messages : []).slice().sort((a, b) => realId(a) - realId(b)),
      }));
      setTickets(list);
      setError("");
      setLoaded(true);
      return list;
    } catch (e) {
      if (e.name === "AbortError") return null;
      if (e.auth) authRef.current?.();
      else if (!silent) setError(e.message || "Couldn't load your chats.");
      setLoaded(true);
      return null;
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    loadHistory({ signal: ctrl.signal }).finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [loadHistory]);

  // live refresh: every POLL_MS, and straight away when the tab becomes visible again
  useEffect(() => {
    const tick = () => {
      if (document.hidden || busyRef.current) return;
      loadHistory({ silent: true });
    };
    const id = setInterval(tick, POLL_MS);
    const onVisible = () => !document.hidden && tick();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", tick);
    };
  }, [loadHistory]);

  const refresh = async () => {
    setLoading(true);
    await loadHistory();
    setLoading(false);
  };

  const thread = useMemo(() => tickets.find((x) => x.id === activeId) || null, [tickets, activeId]);
  const messages = useMemo(() => prettify(thread?.messages || []), [thread]);

  /* ---------- unread counts ---------- */
  // support/bot messages newer than the last one seen in that chat
  const unreadOf = useCallback(
    (tk) => {
      if (tk.id === activeId) return 0; // the open chat is being read
      const last = seen[tk.id];
      if (last === undefined) return 0; // first run: nothing is "new" (see the first-load effect)
      return tk.messages.filter((m) => !isMine(m) && realId(m) > last).length;
    },
    [seen, activeId]
  );

  // first time ever: treat everything already there as read, so old chats don't all light up
  useEffect(() => {
    if (!seenReady || !loaded || !firstLoad.current) return;
    firstLoad.current = false;
    setSeen((old) => {
      const next = { ...old };
      let changed = false;
      tickets.forEach((tk) => {
        if (next[tk.id] === undefined) {
          next[tk.id] = Math.max(0, ...tk.messages.map(realId));
          changed = true;
        }
      });
      if (changed) writeSeen(next);
      return changed ? next : old;
    });
  }, [seenReady, loaded, tickets]);

  // a chat created after the first load (new chat): its own messages are read
  useEffect(() => {
    if (!seenReady || firstLoad.current) return;
    setSeen((old) => {
      let next = old;
      tickets.forEach((tk) => {
        if (old[tk.id] === undefined) {
          if (next === old) next = { ...old };
          next[tk.id] = tk.id === activeId ? Math.max(0, ...tk.messages.map(realId)) : 0;
        }
      });
      if (next !== old) writeSeen(next);
      return next;
    });
  }, [tickets, seenReady, activeId]);

  // the open chat: everything in it counts as read, including messages that arrive while it's open
  useEffect(() => {
    if (!thread) return;
    const top = Math.max(0, ...thread.messages.map(realId));
    setSeen((old) => {
      if ((old[thread.id] ?? -1) >= top) return old;
      const next = { ...old, [thread.id]: top };
      writeSeen(next);
      return next;
    });
  }, [thread]);

  const totalUnread = useMemo(() => tickets.reduce((n, tk) => n + unreadOf(tk), 0), [tickets, unreadOf]);
  useEffect(() => {
    unreadRef.current?.(totalUnread);
  }, [totalUnread]);

  /* ---------- scrolling ---------- */
  const scrollToBottom = useCallback((smooth = true) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "end" });
    setFresh(0);
  }, []);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setAtBottom(near);
    if (near) setFresh(0);
  };

  // opening a different chat: jump to the latest message
  useEffect(() => {
    prevCount.current = thread?.messages.length || 0;
    setFresh(0);
    const id = setTimeout(() => scrollToBottom(false), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  // new messages in the open chat: follow them if at the bottom, otherwise show "N new messages"
  useEffect(() => {
    const n = thread?.messages.length || 0;
    const added = n - prevCount.current;
    prevCount.current = n;
    if (added <= 0) return;
    const incoming = thread.messages.slice(-added).filter((m) => !isMine(m)).length;
    if (atBottom || incoming === 0) scrollToBottom(true);
    else setFresh((f) => f + incoming);
  }, [thread?.messages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (sending) scrollToBottom(true);
  }, [sending, scrollToBottom]);

  const counts = useMemo(() => {
    const solved = tickets.filter(isSolved).length;
    return { all: tickets.length, open: tickets.length - solved, solved };
  }, [tickets]);

  const visible = useMemo(() => {
    const list = tab === "open" ? tickets.filter((x) => !isSolved(x)) : tab === "solved" ? tickets.filter(isSolved) : tickets;
    return [...list].sort((a, b) => new Date(updatedAt(b)) - new Date(updatedAt(a)));
  }, [tickets, tab]);

  /* ---------- actions ---------- */
  const openTicket = (id) => {
    setComposing(false);
    setFormError("");
    setDraft("");
    setActiveId(id);
  };

  const startNew = () => {
    setActiveId(null);
    setComposing(true);
    setFormError("");
  };

  const backToList = () => {
    setActiveId(null);
    setComposing(false);
  };

  // POST /therapist/support/send. `text` is what is sent to the server,
  // `shown` is what the therapist sees in their bubble right away.
  const sendText = async (text, { ticketId = null, shown } = {}) => {
    const value = String(text || "").trim();
    if (!value || sending) return false;
    setSending(true);
    busyRef.current = true;
    setFormError("");
    setError("");

    // show the therapist's bubble immediately inside an existing chat
    if (ticketId) {
      setTickets((all) =>
        all.map((x) =>
          x.id === ticketId ? { ...x, messages: [...x.messages, { id: `tmp-${Date.now()}`, sender_type: "user", message: value, shown: shown || value, created_at: new Date().toISOString() }] } : x
        )
      );
    }

    try {
      const j = await call(SEND_PATH, { method: "POST", body: ticketId ? { ticket_id: ticketId, message: value } : { message: value } });
      const list = await loadHistory();

      // a new chat: open the ticket the server just created
      if (!ticketId && list) {
        const fromApi = j?.ticket_id ?? j?.data?.ticket_id ?? j?.data?.ticket?.id;
        const found = list.find((x) => x.id === fromApi);
        const newest = [...list].sort((a, b) => b.id - a.id)[0];
        setActiveId((found || newest)?.id ?? null);
        setComposing(false);
      }

      // the bot just reactivated the account: let the dashboard refresh the profile
      const botText = JSON.stringify(j).toLowerCase();
      if (botText.includes("reactivated")) reactRef.current?.();
      return true;
    } catch (e) {
      if (e.auth) authRef.current?.();
      else {
        setFormError(e.message || "Couldn't send your message.");
        await loadHistory(); // drop the temporary bubble
      }
      return false;
    } finally {
      busyRef.current = false;
      setSending(false);
    }
  };

  const createTicket = async (e) => {
    e.preventDefault();
    const text = newMessage.trim();
    if (text.length < 2) return setFormError("Please write a message.");
    const ok = await sendText(text);
    if (ok) setNewMessage("");
  };

  const sendMessage = async (e) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || !thread || isSolved(thread)) return;
    setDraft("");
    await sendText(text, { ticketId: thread.id });
  };

  // tapping one of the bot's buttons: sends the option id, shows its text
  const pickOption = (opt) => {
    if (!thread || isSolved(thread)) return;
    sendText(String(opt.id), { ticketId: thread.id, shown: opt.text });
  };

  const showThreadPane = composing || !!activeId; // for mobile switching

  const tabs = [
    { key: "all", label: "All", n: counts.all },
    { key: "open", label: "Open", n: counts.open },
    { key: "solved", label: "Solved", n: counts.solved },
  ];

  // buttons only work on the newest bot message of an open chat
  const lastBotIndex = (() => {
    for (let i = messages.length - 1; i >= 0; i--) if (!isMine(messages[i])) return i;
    return -1;
  })();
  const lastIsBot = messages.length > 0 && !isMine(messages[messages.length - 1]);

  return (
    <section className="overflow-hidden rounded-[32px] bg-white ring-1 ring-slate-200/70">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-primary-dark px-6 py-5 text-white sm:px-8">
        <div className="flex items-center gap-4">
          <span className="relative grid h-12 w-12 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/30">
            <Ico d={P.headset} className="h-6 w-6" />
            {totalUnread > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-[20px] place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white ring-2 ring-primary-dark">{totalUnread > 99 ? "99+" : totalUnread}</span>
            )}
          </span>
          <div>
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">Support chat</h2>
            <p className="text-sm text-primary-light">
              {totalUnread > 0 ? `${totalUnread} new ${totalUnread === 1 ? "message" : "messages"} from support` : "Talk to our team. We usually reply within 24 hours."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="rounded-full bg-white/15 px-3 py-1.5 ring-1 ring-white/25">{counts.all} chats</span>
          <span className="rounded-full bg-secondary px-3 py-1.5 text-slate-900">{counts.open} open</span>
          <span className="rounded-full bg-white px-3 py-1.5 text-primary-dark">{counts.solved} solved</span>
          <button onClick={refresh} disabled={loading} aria-label="Refresh chats" className="grid h-8 w-8 place-items-center rounded-full bg-white/15 ring-1 ring-white/25 transition hover:bg-white/25 disabled:opacity-60">
            <Ico d={P.refresh} className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex flex-wrap items-center gap-3 border-b border-rose-100 bg-rose-50 px-6 py-3 text-sm text-rose-700">
          <Ico d={P.alert} className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
          <button onClick={refresh} className="font-bold hover:underline">
            Try again
          </button>
        </div>
      )}

      <div className="grid h-[calc(100vh-230px)] min-h-[560px] lg:grid-cols-[340px_1fr]">
        {/* ---------------- left: tickets ---------------- */}
        <aside className={`min-h-0 flex-col border-slate-200/70 lg:flex lg:border-r ${showThreadPane ? "hidden" : "flex"}`}>
          <div className="space-y-3 p-4">
            <button onClick={startNew} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-3 text-sm font-bold text-slate-900 shadow-[0_8px_20px_-8px_rgba(149,139,217,0.6)] transition hover:bg-primary-dark hover:text-white">
              <Ico d={P.plus} /> New chat
            </button>

            <div role="tablist" className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1">
              {tabs.map((x) => {
                const on = tab === x.key;
                return (
                  <button
                    key={x.key}
                    role="tab"
                    aria-selected={on}
                    onClick={() => setTab(x.key)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition ${on ? "bg-white text-primary-dark shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                  >
                    {x.label}
                    <span className={`grid min-w-[20px] place-items-center rounded-full px-1.5 text-[11px] tabular-nums ${on ? "bg-primary-light text-primary-dark" : "bg-slate-200/80 text-slate-500"}`}>{x.n}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-4">
            {!loaded ? (
              [0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-100" />)
            ) : visible.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                  <Ico d={P.chat} className="h-6 w-6" />
                </span>
                <p className="mt-3 text-sm font-bold text-slate-700">{tab === "all" ? "No chats yet" : `No ${tab} chats`}</p>
                <p className="mt-1 text-xs text-slate-500">{tab === "all" ? "Start a new chat to reach our support team." : "Chats will show up here."}</p>
              </div>
            ) : (
              visible.map((tk) => {
                const active = tk.id === activeId;
                const solved = isSolved(tk);
                const last = lastMsg(tk);
                const unread = unreadOf(tk);
                return (
                  <button key={tk.id} onClick={() => openTicket(tk.id)} className={`w-full rounded-2xl p-3.5 text-left transition ${active ? "bg-primary-light ring-1 ring-primary/30" : unread ? "bg-primary-light/60 hover:bg-primary-light" : "hover:bg-slate-50"}`}>
                    <div className="flex items-start gap-3">
                      <span className={`relative mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full ${solved ? "bg-slate-100 text-slate-400" : "bg-primary-light text-primary-dark"}`}>
                        <Ico d={solved ? P.check : P.chat} />
                        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-rose-500 ring-2 ring-white" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className={`truncate text-sm ${unread ? "font-extrabold text-slate-900" : "font-bold text-slate-800"}`}>{tk.subject || `Chat #${tk.id}`}</p>
                          <span className={`shrink-0 text-[11px] font-medium ${unread ? "text-primary-dark" : "text-slate-400"}`}>{fmtAgo(last?.created_at || tk.updated_at)}</span>
                        </div>
                        <p className={`mt-0.5 truncate text-xs ${unread ? "font-semibold text-slate-700" : "text-slate-500"}`}>
                          {last && isMine(last) ? "You: " : ""}
                          {last?.message}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${solved ? "bg-slate-100 text-slate-500" : "bg-amber-100 text-amber-800"}`}>{solved ? "Solved" : "Open"}</span>
                          {unread > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-slate-900">{unread} new</span>}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* ---------------- right: chat ---------------- */}
        <div className={`relative min-h-0 flex-col bg-primary-light/40 lg:flex ${showThreadPane ? "flex" : "hidden"}`}>
          {composing ? (
            <>
              <div className="flex items-center gap-3 border-b border-slate-200/70 bg-white px-4 py-3.5 sm:px-6">
                <button onClick={backToList} aria-label="Back" className="grid h-9 w-9 place-items-center rounded-full bg-slate-50 text-slate-600 ring-1 ring-slate-200 lg:hidden">
                  <Ico d={P.back} />
                </button>
                <div>
                  <p className="text-sm font-extrabold text-slate-900">New chat</p>
                  <p className="text-xs text-slate-500">Say hi and our assistant will guide you</p>
                </div>
              </div>

              <form onSubmit={createTicket} className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-8">
                {formError && (
                  <p role="alert" className="flex items-center gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                    <Ico d={P.alert} className="h-4 w-4 shrink-0" /> {formError}
                  </p>
                )}
                <label className="block">
                  <span className="text-xs font-semibold text-slate-500">Your message</span>
                  <textarea value={newMessage} onChange={(e) => setNewMessage(e.target.value)} rows={6} placeholder="Type “Hi” or tell us how we can help..." className={`${inputCls} mt-1.5 resize-y`} />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-500">
                    Sending as <span className="font-bold text-slate-700">{t?.name || "you"}</span> ({t?.email || "no email"})
                  </p>
                  <button type="submit" disabled={sending} className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:opacity-60">
                    <Ico d={P.send} /> {sending ? "Starting…" : "Start chat"}
                  </button>
                </div>
              </form>
            </>
          ) : !thread ? (
            <div className="grid flex-1 place-items-center p-8 text-center">
              <div>
                <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-white text-primary-dark ring-1 ring-primary/20">
                  <Ico d={P.chat} className="h-8 w-8" />
                </span>
                <p className="mt-4 text-lg font-extrabold text-slate-900">How can we help?</p>
                <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">Pick a chat from the list or start a new one to talk with our support team.</p>
                <button onClick={startNew} className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white">
                  <Ico d={P.plus} /> New chat
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* thread header */}
              <div className="flex items-center gap-3 border-b border-slate-200/70 bg-white px-4 py-3.5 sm:px-6">
                <button onClick={backToList} aria-label="Back to chats" className="grid h-9 w-9 place-items-center rounded-full bg-slate-50 text-slate-600 ring-1 ring-slate-200 lg:hidden">
                  <Ico d={P.back} />
                </button>
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-light text-primary-dark">
                  <Ico d={P.headset} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold text-slate-900">{thread.subject || `Chat #${thread.id}`}</p>
                  <p className="text-xs text-slate-500">
                    Support team · Ticket #{thread.id} · {thread.messages.length} {thread.messages.length === 1 ? "message" : "messages"}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${isSolved(thread) ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-800"}`}>{isSolved(thread) ? "Solved" : "Open"}</span>
              </div>

              {/* messages */}
              <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-5 sm:px-6">
                {messages.map((m, i) => {
                  const mine = isMine(m);
                  const prev = messages[i - 1];
                  const newDay = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);
                  const sameSender = prev && isMine(prev) === mine && !newDay;
                  const options = !mine && Array.isArray(m.options) ? m.options : [];
                  const canTap = options.length > 0 && i === lastBotIndex && lastIsBot && !isSolved(thread);
                  return (
                    <div key={m.id}>
                      {newDay && (
                        <div className="my-4 flex justify-center">
                          <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200">{fmtDayLabel(m.created_at)}</span>
                        </div>
                      )}
                      <div className={`flex ${mine ? "justify-end" : "justify-start"} ${sameSender ? "mt-1" : "mt-3"}`}>
                        <div className={`flex max-w-[82%] items-end gap-2 sm:max-w-[70%] ${mine ? "flex-row-reverse" : ""}`}>
                          {!mine && (
                            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-slate-900 ${sameSender ? "invisible" : ""}`}>
                              <Ico d={P.headset} className="h-3.5 w-3.5" />
                            </span>
                          )}
                          <div className={`min-w-0 rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${mine ? "rounded-br-md bg-primary text-slate-900" : "rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200/70"}`}>
                            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.shown}</p>

                            {/* the bot's quick-reply buttons */}
                            {options.length > 0 && (
                              <div className="mt-3 flex flex-wrap gap-2">
                                {options.map((o) => (
                                  <button
                                    key={o.id}
                                    type="button"
                                    disabled={!canTap || sending}
                                    onClick={() => pickOption(o)}
                                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold ring-1 transition ${
                                      canTap && !sending
                                        ? "bg-primary-light text-primary-dark ring-primary/25 hover:bg-primary hover:text-slate-900 hover:ring-primary"
                                        : "cursor-default bg-slate-50 text-slate-400 ring-slate-200"
                                    }`}
                                  >
                                    {o.text}
                                  </button>
                                ))}
                              </div>
                            )}

                            <p className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine ? "text-slate-800" : "text-slate-400"}`}>
                              {fmtTime(m.created_at)}
                              {mine && <Ico d={P.checks} className="h-3 w-3" />}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {sending && (
                  <div className="mt-3 flex items-end gap-2">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-slate-900">
                      <Ico d={P.headset} className="h-3.5 w-3.5" />
                    </span>
                    <div className="flex items-center gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-3 ring-1 ring-slate-200/70">
                      <style>{`@keyframes tmDot { 0%,80%,100% { opacity: .25; transform: translateY(0) } 40% { opacity: 1; transform: translateY(-3px) } }`}</style>
                      {[0, 1, 2].map((i) => (
                        <span key={i} className="h-1.5 w-1.5 rounded-full bg-slate-400" style={{ animation: `tmDot 1.2s ${i * 0.15}s infinite` }} />
                      ))}
                    </div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              {/* "N new messages" while scrolled up */}
              {fresh > 0 && !atBottom && (
                <button
                  type="button"
                  onClick={() => scrollToBottom(true)}
                  className="absolute bottom-24 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-slate-900 shadow-lg transition hover:bg-primary-dark hover:text-white"
                >
                  <Ico d={P.down} className="h-3.5 w-3.5" />
                  {fresh} new {fresh === 1 ? "message" : "messages"}
                </button>
              )}

              {formError && (
                <p role="alert" className="flex items-center gap-2 border-t border-rose-100 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 sm:px-6">
                  <Ico d={P.alert} className="h-4 w-4 shrink-0" /> {formError}
                </p>
              )}

              {/* composer */}
              {isSolved(thread) ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 bg-white px-4 py-4 sm:px-6">
                  <p className="flex items-center gap-2 text-sm font-medium text-slate-500">
                    <Ico d={P.lock} className="h-4 w-4" /> This chat is marked solved.
                  </p>
                  <button onClick={startNew} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-bold text-slate-900 transition hover:bg-primary-dark hover:text-white">
                    <Ico d={P.plus} className="h-3.5 w-3.5" /> Start a new chat
                  </button>
                </div>
              ) : (
                <form onSubmit={sendMessage} className="flex items-end gap-2 border-t border-slate-200/70 bg-white p-3 sm:p-4">
                  <textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        sendMessage();
                      }
                    }}
                    rows={1}
                    disabled={sending}
                    placeholder="Type your message or tap an option above…"
                    className="max-h-32 min-h-[46px] flex-1 resize-none rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none ring-1 ring-slate-200 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-primary disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || sending}
                    aria-label="Send message"
                    className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-primary text-slate-900 shadow-[0_8px_20px_-8px_rgba(149,139,217,0.6)] transition hover:bg-primary-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Ico d={P.send} className="h-5 w-5" />
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}