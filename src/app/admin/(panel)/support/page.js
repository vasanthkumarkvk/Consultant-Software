"use client";

// src/app/admin/(panel)/support/page.js
// URL: /admin/support — one inbox for every support chat: therapists AND patients.
// Left: chats (filter by Therapists / Patients, Open / Solved, search).
// Middle: the conversation (user, bot and admin messages), reply box, "Mark solved / Reopen".
// Right: who the user is.
//
// Admin API (Bearer token from the admin login, localStorage "token"):
//   GET  /admin/support/tickets              -> all tickets (open + solved)
//   GET  /admin/support/tickets/{id}         -> one ticket with its chat history
//   POST /admin/support/tickets/{id}/reply   -> body { message }   (admin reply; the ticket stays open)
//   PUT  /admin/support/tickets/{id}/status  -> body { status: "solved" | "open" }

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FONT, PageHeader, GhostButton, Stats, Svg } from "../_components/ui";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.crazystory.in/api";
const LIST_PATH = "/admin/support/tickets";
const ticketPath = (id) => `${LIST_PATH}/${id}`;
const replyPath = (id) => `${LIST_PATH}/${id}/reply`;
const statusPath = (id) => `${LIST_PATH}/${id}/status`;
const POLL_MS = 20000;

const P = {
  send: "M22 2L11 13M22 2l-7 20-4-9-9-4z",
  back: "M15 18l-6-6 6-6",
  chat: "M21 12a8 8 0 01-11.6 7.1L3 21l1.9-5.4A8 8 0 1121 12z",
  headset: "M4 14v-2a8 8 0 0116 0v2M4 14h3v5H5a1 1 0 01-1-1v-4zM20 14h-3v5h2a1 1 0 001-1v-4z",
  bot: "M12 8V4M8 4h8M5 8h14a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2v-8a2 2 0 012-2zM9 14h.01M15 14h.01",
  check: "M5 13l4 4L19 7",
  checks: "M2 13l4 4L16 7M10 17l1 1L22 7",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  lock: "M7 11V7a5 5 0 0110 0v4M5 11h14v10H5z",
  reopen: "M3 12a9 9 0 109-9 9.8 9.8 0 00-6.7 2.8L3 8M3 3v5h5",
  mail: "M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zM22 6l-10 7L2 6",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  search: "M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3",
};

const QUICK = [
  "Thanks for reaching out. We're looking into this now.",
  "Could you share your registered email so we can verify?",
  "Your account has been reactivated. Please refresh your dashboard.",
  "Payouts take up to 7 working days. We've flagged yours with finance.",
  "This is resolved now. Please write again if you need anything else.",
];

/* ------------------------------ api ------------------------------ */

async function api(path, { method = "GET", body, signal } = {}) {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") || sessionStorage.getItem("token") : null;
  const res = await fetch(`${API}${path}`, {
    method,
    signal,
    headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    if (typeof window !== "undefined") window.location.href = "/admin/login";
    throw Object.assign(new Error("Session expired"), { auth: true });
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.status === false || json.status === "error") throw new Error(json.message || `Request failed (${res.status})`);
  return json;
}

/* ------------------------------ helpers ------------------------------ */

const isSolved = (tk) => String(tk?.status || "").toLowerCase() === "solved";

// "user" = the therapist / patient, "bot" = auto assistant, "admin" = you
const senderOf = (m) => {
  const s = String(m?.sender_type || m?.sender || "").toLowerCase();
  if (s === "admin" || s === "support" || s === "agent") return "admin";
  if (s === "bot") return "bot";
  return "user";
};

// one API ticket -> what the page uses (works whether the API sends the therapist / patient
// as a nested object, as flat fields, or only an id)
function normalize(tk) {
  const th = tk.therapist || null;
  const pa = tk.patient || null;
  const kind =
    th || tk.therapist_id ? "therapist" : pa || tk.patient_id ? "patient" : /patient/i.test(String(tk.user_type || tk.role || "")) ? "patient" : "therapist";
  const person = th || pa || tk.user || {};
  const refId = kind === "therapist" ? tk.therapist_id : tk.patient_id;
  return {
    id: tk.id,
    subject: tk.subject || `Chat #${tk.id}`,
    status: String(tk.status || "open").toLowerCase(),
    kind,
    name: person.name || person.user?.name || tk.therapist_name || tk.patient_name || tk.name || `${kind === "therapist" ? "Therapist" : "Patient"}${refId ? ` #${refId}` : ""}`,
    email: person.email || person.user?.email || tk.email || "",
    phone: person.phone || person.user?.phone || tk.phone || "",
    refId,
    created_at: tk.created_at,
    updated_at: tk.updated_at,
    messages: (Array.isArray(tk.messages) ? tk.messages : []).slice().sort((a, b) => (a.id || 0) - (b.id || 0)),
  };
}

const last = (tk) => tk.messages[tk.messages.length - 1];
const stamp = (tk) => last(tk)?.created_at || tk.updated_at || tk.created_at || 0;
const initials = (n = "") => n.split(" ").map((x) => x[0]).join("").slice(0, 2).toUpperCase() || "?";
const fmtTime = (d) => (d ? new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "");
const dayKey = (d) => (d ? new Date(d).toDateString() : "");
const fmtDay = (d) => {
  const x = new Date(d);
  const t = new Date();
  const y = new Date();
  y.setDate(t.getDate() - 1);
  if (x.toDateString() === t.toDateString()) return "Today";
  if (x.toDateString() === y.toDateString()) return "Yesterday";
  return x.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};
const fmtAgo = (d) => {
  if (!d) return "";
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

const KIND = {
  therapist: { label: "Therapist", chip: "bg-sky-50 text-sky-700 ring-sky-200", avatar: "bg-sky-100 text-sky-700" },
  patient: { label: "Patient", chip: "bg-violet-50 text-violet-700 ring-violet-200", avatar: "bg-violet-100 text-violet-700" },
};

function KindChip({ kind }) {
  const k = KIND[kind] || KIND.therapist;
  return <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${k.chip}`}>{k.label}</span>;
}

function StatusChip({ solved }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${solved ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-700 ring-amber-200"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${solved ? "bg-emerald-500" : "bg-amber-500"}`} />
      {solved ? "Solved" : "Open"}
    </span>
  );
}

function Pills({ value, onChange, items }) {
  return (
    <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
      {items.map((x) => (
        <button
          key={x.id}
          type="button"
          onClick={() => onChange(x.id)}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${value === x.id ? "bg-white text-primary-dark shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
        >
          {x.label}
          <span className={`rounded-full px-1.5 text-[10px] tabular-nums ${value === x.id ? "bg-primary-light text-primary-dark" : "bg-slate-200/80 text-slate-500"}`}>{x.n}</span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------ page ------------------------------ */

export default function SupportPage() {
  const [tickets, setTickets] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [who, setWho] = useState("all"); // all | therapist | patient
  const [state, setState] = useState("all"); // all | open | solved
  const [q, setQ] = useState("");
  const [activeId, setActiveId] = useState(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState("");
  const bottomRef = useRef(null);

  // merge one ticket into the list (keeps the messages we already have if the new copy has none)
  const upsert = useCallback((tk) => {
    setTickets((all) => {
      const i = all.findIndex((x) => x.id === tk.id);
      if (i === -1) return [tk, ...all];
      const old = all[i];
      const next = [...all];
      next[i] = { ...old, ...tk, messages: tk.messages.length ? tk.messages : old.messages };
      return next;
    });
  }, []);

  // GET /admin/support/tickets
  const loadList = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const j = await api(LIST_PATH);
      const raw = Array.isArray(j.data) ? j.data : Array.isArray(j.data?.data) ? j.data.data : Array.isArray(j.tickets) ? j.tickets : [];
      const list = raw.map(normalize);
      setTickets((old) =>
        list.map((n) => {
          const o = old.find((x) => x.id === n.id);
          return o && !n.messages.length ? { ...n, messages: o.messages } : n;
        })
      );
      setError("");
    } catch (e) {
      if (!e.auth && !silent) setError(e.message || "Couldn't load the chats.");
    } finally {
      setLoaded(true);
      if (!silent) setLoading(false);
    }
  }, []);

  // GET /admin/support/tickets/{id}  (the chat history)
  const loadThread = useCallback(
    async (id) => {
      try {
        const j = await api(ticketPath(id));
        const raw = j.data?.ticket || j.data || j.ticket;
        if (raw) upsert(normalize(raw));
      } catch {
        /* the list already has what we need */
      }
    },
    [upsert]
  );

  useEffect(() => {
    loadList();
  }, [loadList]);

  // new messages: refresh quietly
  useEffect(() => {
    const t = setInterval(() => {
      loadList({ silent: true });
      if (activeId) loadThread(activeId);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [loadList, loadThread, activeId]);

  const thread = useMemo(() => tickets.find((x) => x.id === activeId) || null, [tickets, activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [thread?.messages.length, activeId]);

  const counts = useMemo(() => {
    const solved = tickets.filter(isSolved).length;
    return {
      all: tickets.length,
      open: tickets.length - solved,
      solved,
      therapist: tickets.filter((x) => x.kind === "therapist").length,
      patient: tickets.filter((x) => x.kind === "patient").length,
    };
  }, [tickets]);

  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return tickets
      .filter((x) => (who === "all" ? true : x.kind === who))
      .filter((x) => (state === "all" ? true : state === "solved" ? isSolved(x) : !isSolved(x)))
      .filter((x) => !s || [x.subject, x.name, x.email, x.phone, last(x)?.message, String(x.id)].some((v) => String(v || "").toLowerCase().includes(s)))
      .sort((a, b) => new Date(stamp(b)) - new Date(stamp(a)));
  }, [tickets, who, state, q]);

  const open = (id) => {
    setActiveId(id);
    setDraft("");
    setActionError("");
    loadThread(id);
  };

  // POST /admin/support/tickets/{id}/reply  { message }
  const reply = async (text) => {
    const message = String(text ?? draft).trim();
    if (!message || !thread || sending) return;
    setSending(true);
    setActionError("");
    const id = thread.id;
    // show it right away
    upsert({ ...thread, messages: [...thread.messages, { id: `tmp-${Date.now()}`, sender_type: "admin", message, created_at: new Date().toISOString() }] });
    setDraft("");
    try {
      await api(replyPath(id), { method: "POST", body: { message } });
      await loadThread(id);
      loadList({ silent: true });
    } catch (e) {
      if (!e.auth) setActionError(e.message || "Couldn't send the reply.");
      await loadThread(id); // drops the temporary bubble
    } finally {
      setSending(false);
    }
  };

  // PUT /admin/support/tickets/{id}/status  { status }
  const setStatus = async (next) => {
    if (!thread) return;
    setActionError("");
    const id = thread.id;
    const before = thread.status;
    upsert({ ...thread, status: next });
    try {
      await api(statusPath(id), { method: "PUT", body: { status: next } });
    } catch (e) {
      if (!e.auth) setActionError(e.message || "Couldn't update the status.");
      upsert({ ...thread, status: before }); // put it back
    }
  };

  return (
    <div className={`${FONT} mx-auto space-y-6`}>
      <PageHeader
        eyebrow="Support"
        title="Support inbox"
        sub="Chats from therapists and patients in one place. Reply, solve and reopen."
        action={
          <GhostButton onClick={() => loadList()} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </GhostButton>
        }
      />

      <Stats
        items={[
          { label: "All chats", value: counts.all, note: "Total" },
          { label: "Open", value: counts.open, note: "Need a reply", bad: counts.open > 0 },
          { label: "Solved", value: counts.solved, note: "Closed" },
          { label: "Therapists / Patients", value: `${counts.therapist} / ${counts.patient}`, note: "By type" },
        ]}
      />

      {error && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <Svg d={P.alert} />
          <span className="min-w-0 flex-1">{error}</span>
          <button onClick={() => loadList()} className="font-semibold hover:underline">
            Try again
          </button>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="grid h-[calc(100vh-330px)] min-h-[560px] lg:grid-cols-[360px_1fr_300px]">
          {/* ---------------- list ---------------- */}
          <aside className={`min-h-0 flex-col border-slate-100 lg:flex lg:border-r ${activeId ? "hidden" : "flex"}`}>
            <div className="space-y-2.5 p-4">
              <Pills
                value={who}
                onChange={setWho}
                items={[
                  { id: "all", label: "All", n: counts.all },
                  { id: "therapist", label: "Therapists", n: counts.therapist },
                  { id: "patient", label: "Patients", n: counts.patient },
                ]}
              />
              <Pills
                value={state}
                onChange={setState}
                items={[
                  { id: "all", label: "Any", n: counts.all },
                  { id: "open", label: "Open", n: counts.open },
                  { id: "solved", label: "Solved", n: counts.solved },
                ]}
              />
              <label className="relative block">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <Svg d={P.search} />
                </span>
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search name, email or message"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15"
                />
              </label>
            </div>

            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
              {!loaded ? (
                [0, 1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-100" />)
              ) : visible.length === 0 ? (
                <div className="px-4 py-12 text-center text-sm text-slate-500">
                  <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                    <Svg d={P.chat} />
                  </span>
                  {tickets.length === 0 ? "No support chats yet." : "No chats match."}
                </div>
              ) : (
                visible.map((tk) => {
                  const l = last(tk);
                  const awaiting = !isSolved(tk) && l && senderOf(l) === "user"; // the user spoke last
                  return (
                    <button
                      key={tk.id}
                      onClick={() => open(tk.id)}
                      className={`w-full rounded-xl p-3 text-left transition ${tk.id === activeId ? "bg-primary-light ring-1 ring-primary/30" : "hover:bg-slate-50"}`}
                    >
                      <div className="flex items-start gap-3">
                        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-bold ${KIND[tk.kind].avatar}`}>{initials(tk.name)}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className={`truncate text-sm ${awaiting ? "font-extrabold text-slate-900" : "font-semibold text-slate-800"}`}>{tk.name}</p>
                            <span className="shrink-0 text-[11px] text-slate-400">{fmtAgo(stamp(tk))}</span>
                          </div>
                          <p className="truncate text-xs font-medium text-slate-600">{tk.subject}</p>
                          <p className="mt-0.5 truncate text-xs text-slate-400">
                            {l && senderOf(l) === "admin" ? "You: " : ""}
                            {l?.message}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <KindChip kind={tk.kind} />
                            <StatusChip solved={isSolved(tk)} />
                            {awaiting && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">Needs reply</span>}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* ---------------- conversation ---------------- */}
          <div className={`min-h-0 flex-col bg-primary-light/40 lg:flex ${activeId ? "flex" : "hidden"}`}>
            {!thread ? (
              <div className="grid flex-1 place-items-center p-8 text-center">
                <div>
                  <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-white text-primary-dark ring-1 ring-slate-100">
                    <Svg d={P.headset} />
                  </span>
                  <p className="mt-4 text-lg font-bold text-slate-900">Pick a chat</p>
                  <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">Choose a conversation on the left to read it and reply.</p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3 border-b border-slate-100 bg-white px-4 py-3.5">
                  <button onClick={() => setActiveId(null)} aria-label="Back" className="grid h-9 w-9 place-items-center rounded-full bg-slate-50 text-slate-600 ring-1 ring-slate-200 lg:hidden">
                    <Svg d={P.back} />
                  </button>
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-bold ${KIND[thread.kind].avatar}`}>{initials(thread.name)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900">{thread.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {thread.subject} · Ticket #{thread.id}
                    </p>
                  </div>
                  <StatusChip solved={isSolved(thread)} />
                  {isSolved(thread) ? (
                    <button onClick={() => setStatus("open")} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50">
                      <Svg d={P.reopen} /> Reopen
                    </button>
                  ) : (
                    <button onClick={() => setStatus("solved")} className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white">
                      <Svg d={P.check} /> Mark solved
                    </button>
                  )}
                </div>

                <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-5">
                  {thread.messages.length === 0 && <p className="py-10 text-center text-sm text-slate-400">No messages yet.</p>}
                  {thread.messages.map((m, i) => {
                    const sender = senderOf(m);
                    const prev = thread.messages[i - 1];
                    const newDay = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);
                    const same = prev && senderOf(prev) === sender && !newDay;
                    const mine = sender === "admin";
                    const options = Array.isArray(m.options) ? m.options : [];
                    return (
                      <div key={m.id}>
                        {newDay && (
                          <div className="my-4 flex justify-center">
                            <span className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200">{fmtDay(m.created_at)}</span>
                          </div>
                        )}
                        <div className={`flex ${mine ? "justify-end" : "justify-start"} ${same ? "mt-1" : "mt-3"}`}>
                          <div className={`flex max-w-[85%] items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                            {!mine && (
                              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[10px] font-bold ${same ? "invisible" : sender === "bot" ? "bg-slate-200 text-slate-600" : KIND[thread.kind].avatar}`}>
                                {sender === "bot" ? <Svg d={P.bot} /> : initials(thread.name)}
                              </span>
                            )}
                            <div
                              className={`min-w-0 rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                                mine ? "rounded-br-md bg-primary text-slate-900" : sender === "bot" ? "rounded-bl-md bg-slate-100 text-slate-700 ring-1 ring-slate-200/70" : "rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200/70"
                              }`}
                            >
                              {!mine && !same && <p className="mb-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">{sender === "bot" ? "Auto assistant" : thread.name}</p>}
                              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.message}</p>
                              {options.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {options.map((o) => (
                                    <span key={o.id} className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200">
                                      {o.text}
                                    </span>
                                  ))}
                                </div>
                              )}
                              <p className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine ? "text-slate-800" : "text-slate-400"}`}>
                                {fmtTime(m.created_at)}
                                {mine && <Svg d={P.checks} />}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>

                {actionError && (
                  <p role="alert" className="flex items-center gap-2 border-t border-rose-100 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
                    <Svg d={P.alert} /> {actionError}
                  </p>
                )}

                {isSolved(thread) ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-4 py-4">
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-500">
                      <Svg d={P.lock} /> This chat is solved.
                    </p>
                    <button onClick={() => setStatus("open")} className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white">
                      Reopen to reply
                    </button>
                  </div>
                ) : (
                  <div className="border-t border-slate-100 bg-white">
                    <div className="flex gap-2 overflow-x-auto px-3 pt-3 [scrollbar-width:none]">
                      {QUICK.map((t) => (
                        <button key={t} type="button" onClick={() => setDraft(t)} className="shrink-0 rounded-full bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200 transition hover:bg-primary-light hover:text-primary-dark">
                          {t.length > 38 ? `${t.slice(0, 36)}…` : t}
                        </button>
                      ))}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        reply();
                      }}
                      className="flex items-end gap-2 p-3"
                    >
                      <textarea
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            reply();
                          }
                        }}
                        rows={1}
                        placeholder={`Reply to ${thread.name}…`}
                        className="max-h-32 min-h-[46px] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15"
                      />
                      <button type="submit" disabled={!draft.trim() || sending} aria-label="Send reply" className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-xl bg-primary text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-50">
                        <Svg d={P.send} />
                      </button>
                    </form>
                  </div>
                )}
              </>
            )}
          </div>

          {/* ---------------- user details ---------------- */}
          <aside className="hidden min-h-0 overflow-y-auto border-l border-slate-100 p-5 lg:block">
            {!thread ? (
              <p className="pt-10 text-center text-sm text-slate-400">User details show here.</p>
            ) : (
              <div>
                <div className="text-center">
                  <span className={`mx-auto grid h-16 w-16 place-items-center rounded-full text-lg font-bold ${KIND[thread.kind].avatar}`}>{initials(thread.name)}</span>
                  <p className="mt-3 text-base font-bold text-slate-900">{thread.name}</p>
                  <div className="mt-1.5 flex justify-center">
                    <KindChip kind={thread.kind} />
                  </div>
                </div>

                <dl className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm">
                  <div className="flex items-center gap-2 px-3 py-3">
                    <span className="text-slate-400">
                      <Svg d={P.mail} />
                    </span>
                    <dd className="min-w-0 break-all font-medium text-slate-800">{thread.email ? <a href={`mailto:${thread.email}`} className="hover:text-primary-dark">{thread.email}</a> : "—"}</dd>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-3">
                    <span className="text-slate-400">
                      <Svg d={P.phone} />
                    </span>
                    <dd className="font-medium tabular-nums text-slate-800">{thread.phone ? <a href={`tel:+${String(thread.phone).replace(/^\+/, "")}`} className="hover:text-primary-dark">{thread.phone}</a> : "—"}</dd>
                  </div>
                </dl>

                <dl className="mt-4 space-y-2.5 text-sm">
                  {[
                    ["Ticket", `#${thread.id}`],
                    ["Subject", thread.subject],
                    ["Messages", thread.messages.length],
                    ["Started", thread.created_at ? new Date(thread.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—"],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3">
                      <dt className="text-slate-500">{k}</dt>
                      <dd className="text-right font-semibold text-slate-800 [overflow-wrap:anywhere]">{v}</dd>
                    </div>
                  ))}
                </dl>

                <a
                  href={thread.kind === "therapist" ? "/admin/doctors" : "/admin/patients"}
                  className="mt-5 block rounded-xl border border-slate-200 py-2.5 text-center text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Open {thread.kind === "therapist" ? "doctors" : "patients"} list
                </a>
              </div>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}