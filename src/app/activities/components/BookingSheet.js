"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { I } from "../config";
import { money, cancelState, policyFor } from "../helpers";
import { RefChip, StatusPill } from "./ui";
import { DetailsBody, CancelBody, TrackBody } from "./SheetBodies";
import { withLive, useRefundTracking } from "../useRefund";
import { RefundChat } from "./RefundChat";

const ghostBtn = "rounded-full px-5 py-2.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60";
const darkBtn = "rounded-full bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700";

export function BookingDetails({ a, initialView = "details", onClose, onCancel, onCancelled }) {
  const [view, setView] = useState(initialView); // "details" | "cancel" | "done"
  const [tab, setTab] = useState("track"); // cancelled bookings: "track" | "details" | "help"
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [tick, setTick] = useState(0);

  // keep the "time left" fresh while the sheet is open
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  // after cancelling, the same booking is shown as cancelled with its refund tracking
  const base =
    view === "done"
      ? {
          ...a,
          status: "cancelled",
          statusLabel: "Cancelled",
          when: "",
          refundAmount: result?.refund ?? null,
          refundStatus: result?.refundStatus || "pending",
          payStatus: a.paid ? "refund_pending" : a.payStatus,
          cancelledAt: result?.at || new Date().toISOString(),
        }
      : a;
  const cid = base.cancellationId ?? result?.cancellationId ?? null;
  const { live } = useRefundTracking(base.status === "cancelled" ? cid : null);
  const b = withLive({ ...base, cancellationId: cid }, live);
  const cancelledMode = b.status === "cancelled";
  const cancel = cancelState(b);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const policy = useMemo(() => policyFor(a), [a, tick]);
  const danger = view === "cancel";
  const helpTab = cancelledMode && tab === "help";

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (ev) => ev.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  const confirmCancel = async () => {
    if (!reason) return setError("Please choose a reason.");
    if (reason === "Other" && note.trim().length < 5) return setError("Please tell us a little more.");
    setBusy(true);
    setError("");
    try {
      const r = await onCancel(a, reason, note.trim());
      const refund = r.refund ?? (policy.paid ? policy.amount : null);
      setResult({ ...r, refund, at: new Date().toISOString() });
      setTab("track");
      setView("done");
      onCancelled?.(a, refund);
    } catch (e) {
      setError(e?.message || "We couldn't cancel this booking. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const TABS = [
    { id: "track", label: "Refund tracking" },
    { id: "details", label: "Details" },
    { id: "help", label: "Help" },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[120]" role="presentation">
      <style>{`
        @keyframes sheetIn { from { transform: translateX(100%) } to { transform: none } }
        @keyframes sheetFade { from { opacity: 0 } to { opacity: 1 } }
      `}</style>
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" style={{ animation: "sheetFade .2s ease-out" }} onMouseDown={() => !busy && onClose()} />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={danger ? "Cancel booking" : "Booking details"}
        className="absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-[-20px_0_60px_-20px_rgba(15,23,42,0.35)] sm:max-w-md lg:max-w-lg"
        style={{ animation: "sheetIn .3s cubic-bezier(.2,.8,.2,1)" }}
      >
        {/* header */}
        <div className={`flex items-start justify-between gap-4 px-6 py-5 text-white transition-colors ${danger ? "bg-rose-700" : "bg-teal-700"}`}>
          <div className="min-w-0">
            <p className={`text-xs font-semibold uppercase tracking-wide ${danger ? "text-rose-100" : "text-teal-100"}`}>{danger ? "Cancel booking" : cancelledMode ? "Cancelled booking" : "Booking reference"}</p>
            <div className="mt-1.5">
              <RefChip code={a.ref} light size="lg" />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <StatusPill a={b} />
              {b.when && !cancelledMode && <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold text-white ring-1 ring-white/25">{b.when}</span>}
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className={`rounded-full p-1.5 transition hover:bg-white/15 hover:text-white disabled:opacity-50 ${danger ? "text-rose-100" : "text-teal-100"}`}>
            <Icon d={I.close} className="h-5 w-5" />
          </button>
        </div>

        {/* tabs (cancelled bookings) */}
        {cancelledMode && (
          <div role="tablist" className="grid grid-cols-3 gap-1 border-b border-slate-100 bg-white p-2">
            {TABS.map((x) => {
              const on = tab === x.id;
              return (
                <button
                  key={x.id}
                  role="tab"
                  aria-selected={on}
                  onClick={() => setTab(x.id)}
                  className={`relative rounded-xl px-2 py-2.5 text-sm font-bold transition ${on ? "bg-teal-50 text-teal-800" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}
                >
                  {x.label}
                </button>
              );
            })}
          </div>
        )}

        {/* body */}
        <div className={helpTab ? "flex min-h-0 flex-1 flex-col" : "min-h-0 flex-1 overflow-y-auto p-6"}>
          {cancelledMode ? (
            tab === "track" ? (
              <TrackBody a={b} banner={view === "done" ? result?.message || `Your session with ${a.therapist} on ${a.dateText} has been cancelled.` : ""} onHelp={() => setTab("help")} />
            ) : tab === "details" ? (
              <DetailsBody a={b} cancel={cancel} />
            ) : (
              <RefundChat a={b} cid={cid} ticket={live?.cancellation?.chat?.ticket_number} />
            )
          ) : view === "details" ? (
            <DetailsBody a={b} cancel={cancel} />
          ) : (
            <CancelBody
              a={a}
              reason={reason}
              setReason={(r) => {
                setReason(r);
                setError("");
              }}
              note={note}
              setNote={setNote}
              error={error}
              busy={busy}
              policy={policy}
            />
          )}
        </div>

        {/* footer */}
        {!helpTab && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-6 py-4">
            {cancelledMode && (
              <>
                <Link href="/doctors" className={ghostBtn}>
                  Book another session
                </Link>
                <button type="button" onClick={onClose} className={darkBtn}>
                  Done
                </button>
              </>
            )}

            {!cancelledMode && view === "details" && (
              <>
                {cancel.can ? (
                  <button type="button" onClick={() => setView("cancel")} className="inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50">
                    <Icon d={I.ban} className="h-4 w-4" /> Cancel booking
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex flex-wrap gap-2">
                  <Link href="/support" className={ghostBtn}>
                    Contact support
                  </Link>
                  <button type="button" onClick={onClose} className={darkBtn}>
                    Done
                  </button>
                </div>
              </>
            )}

            {!cancelledMode && view === "cancel" && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setView("details");
                    setError("");
                  }}
                  disabled={busy}
                  className={`${ghostBtn} inline-flex items-center gap-1.5`}
                >
                  <Icon d={I.back} className="h-4 w-4" /> Keep booking
                </button>
                <button type="button" onClick={confirmCancel} disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-70">
                  {busy ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Cancelling…
                    </>
                  ) : policy.paid ? (
                    `Cancel and get ${money(policy.amount)}`
                  ) : (
                    "Yes, cancel booking"
                  )}
                </button>
              </>
            )}
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
}