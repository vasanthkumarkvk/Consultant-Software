"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/components/layout/DockNav";
import { refundPath, HELP_OPTIONS, I } from "../config";
import { fmtClock } from "../helpers";

/* Refund help chat (payment tickets) - messages come from the backend, the bot reply is stored there too */
export function RefundChat({ a, cid, ticket }) {
  const { authFetch } = useAuth();
  const [msgs, setMsgs] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef(null);
  const ticketId = ticket || (cid ? `PT-${cid}` : "");

  const load = useCallback(async () => {
    if (!cid) return;
    try {
      const res = await authFetch(refundPath(cid, "messages"));
      if (res && res.status === false) throw new Error(res.message || "Couldn't load the chat.");
      setMsgs(Array.isArray(res?.data) ? res.data : []);
      setError("");
    } catch (e) {
      setError(e?.message || "Couldn't load the chat.");
    } finally {
      setLoaded(true);
    }
  }, [cid, authFetch]);

  useEffect(() => {
    if (!cid) return;
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [cid, load]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [msgs.length, sending]);

  const send = async (text) => {
    const t = String(text || "").trim();
    if (!t || !cid || sending) return;
    setSending(true);
    setError("");
    const temp = { id: `tmp-${Date.now()}`, sender_type: "patient", message: t, created_at: new Date().toISOString() };
    setMsgs((m) => [...m, temp]);
    setDraft("");
    try {
      const res = await authFetch(refundPath(cid, "send"), { method: "POST", body: { message: t } });
      if (res && res.status === false) throw new Error(res.message || "Couldn't send your message.");
      await load(); // brings the saved message + the bot reply
    } catch (e) {
      setMsgs((m) => m.filter((x) => x.id !== temp.id));
      setDraft(t);
      setError(e?.message || "Couldn't send your message. Try again.");
    } finally {
      setSending(false);
    }
  };

  if (!cid) {
    return (
      <div className="grid flex-1 place-items-center p-8 text-center">
        <div>
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
            <Icon d={I.headset} className="h-6 w-6" />
          </span>
          <p className="mt-3 text-sm font-bold text-slate-800">Refund chat isn&apos;t available yet</p>
          <p className="mx-auto mt-1 max-w-xs text-xs text-slate-500">We couldn&apos;t find the cancellation for this booking. Please refresh in a moment, or contact support.</p>
          {process.env.NODE_ENV !== "production" && (
            <div className="mx-auto mt-4 max-w-sm rounded-xl bg-amber-50 p-3 text-left text-[11px] leading-relaxed text-amber-900 ring-1 ring-amber-100">
              <p className="font-bold">Developer note</p>
              <p className="mt-1">
                <code className="font-mono">/patient/activities</code> did not send a <code className="font-mono">cancellation_id</code> for this booking, and the refund APIs need it. Add it to each cancelled activity.
              </p>
              {a.apiKeys?.length > 0 && <p className="mt-1 break-all font-mono text-[10px] text-amber-800/80">Fields received: {a.apiKeys.join(", ")}</p>}
            </div>
          )}
        </div>
      </div>
    );
  }

  const isMine = (m) => ["patient", "user"].includes(String(m.sender_type || m.sender || "").toLowerCase());

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-primary-light/40">
      {/* ticket strip */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200/70 bg-white px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-light text-primary-dark">
            <Icon d={I.headset} className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">Payments support</p>
            <p className="truncate text-xs text-slate-500">
              {ticketId ? `Ticket ${ticketId} · ` : ""}Booking {a.ref}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">Open</span>
      </div>

      {/* messages */}
      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {!loaded && !msgs.length && <div className="h-12 w-2/3 animate-pulse rounded-2xl bg-slate-200/70" />}

        {loaded && msgs.length === 0 && (
          <div className="flex items-end gap-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-slate-900">
              <Icon d={I.headset} className="h-3.5 w-3.5" />
            </span>
            <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-white px-4 py-2.5 text-sm leading-relaxed text-slate-800 shadow-sm ring-1 ring-slate-200/70">
              Hi! I can help with the refund for booking <b>{a.ref}</b>. Pick an option below or type your question.
            </div>
          </div>
        )}

        {msgs.map((m) => {
          const mine = isMine(m);
          return (
            <div key={m.id} className={`flex items-end gap-2 ${mine ? "justify-end" : ""}`}>
              {!mine && (
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-slate-900">
                  <Icon d={I.headset} className="h-3.5 w-3.5" />
                </span>
              )}
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${mine ? "rounded-br-md bg-primary text-slate-900" : "rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200/70"}`}>
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.message}</p>
                <p className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${mine ? "text-slate-800" : "text-slate-400"}`}>
                  {fmtClock(m.created_at)}
                  {mine && <Icon d={I.checks} className="h-3 w-3" />}
                </p>
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex items-end gap-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-slate-900">
              <Icon d={I.headset} className="h-3.5 w-3.5" />
            </span>
            <div className="flex items-center gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-3 ring-1 ring-slate-200/70">
              <style>{`@keyframes rcDot { 0%,80%,100% { opacity: .25; transform: translateY(0) } 40% { opacity: 1; transform: translateY(-3px) } }`}</style>
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1.5 w-1.5 rounded-full bg-slate-400" style={{ animation: `rcDot 1.2s ${i * 0.15}s infinite` }} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* quick options + composer */}
      <div className="border-t border-slate-200/70 bg-white">
        {error && (
          <p role="alert" className="mx-4 mt-3 flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            <Icon d={I.alert} className="h-3.5 w-3.5 shrink-0" />
            {error}
          </p>
        )}
        <div className="flex gap-2 overflow-x-auto px-4 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {HELP_OPTIONS.map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => send(o)}
              disabled={sending}
              className="shrink-0 whitespace-nowrap rounded-full bg-primary-light px-3.5 py-1.5 text-xs font-bold text-primary-dark ring-1 ring-primary/20 transition hover:bg-primary/20 disabled:opacity-50"
            >
              {o}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
          className="flex items-end gap-2 p-3"
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(draft);
              }
            }}
            rows={1}
            placeholder="Type your message…"
            className="max-h-28 min-h-[44px] flex-1 resize-none rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none ring-1 ring-slate-200 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-primary"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            aria-label="Send message"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon d={I.send} className="h-5 w-5" />
          </button>
        </form>
      </div>
    </div>
  );
}