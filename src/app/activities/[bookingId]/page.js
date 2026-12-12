"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/components/layout/DockNav";
import { ACTIVITIES_PATH, CANCEL_PATH, FORCE_CANCELLATION_ID, SIMULATE_CANCEL, I } from "../config";
import { toNumber, money, sleep, cancelState, policyFor, fromApi } from "../helpers";
import { RefChip, StatusPill, Card, DetailSkeleton } from "../components/ui";
import { DetailsBody, CancelBody, TrackBody } from "../components/SheetBodies";
import { RefundChat } from "../components/RefundChat";
import BookingChat from "../components/BookingChat";
import FeedbackCard, { FeedbackSkeleton } from "../components/FeedbackCard";
import { withLive, useRefundTracking } from "../useRefund";

const ghostBtn = "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60";

const approvePath = (id) => `/patient/appointments/${id}/approve`; // POST
const disputePath = (id) => `/patient/appointments/${id}/dispute`; // POST { reason }
const FEEDBACK_PATH = "/patient/feedback"; // POST { booking_id, rating, tags, comment } | GET /patient/feedback/{booking_id}

function BookingDetailContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const targetId = decodeURIComponent(String(params?.bookingId ?? ""));

  const { ready, isLoggedIn, openLogin, authFetch } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [viewOverride, setViewOverride] = useState(null); // null | "details" | "cancel" | "done"
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [result, setResult] = useState(null);
  const [tick, setTick] = useState(0);

  // approve / dispute state
  const [showDispute, setShowDispute] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");
  const [actionBusy, setActionBusy] = useState(""); // "" | "approve" | "dispute"
  const [actionError, setActionError] = useState("");
  const [disputeIdLocal, setDisputeIdLocal] = useState(null);

  // feedback: just submitted (local) + fetched from GET /patient/feedback/{id}
  const [feedbackLocal, setFeedbackLocal] = useState(null);
  const [feedbackApi, setFeedbackApi] = useState(undefined); // undefined = not checked yet | null = none | object = exists

  const chatRef = useRef(null);

  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const fetchBookingData = useCallback(async () => {
    try {
      const act = await authFetch(ACTIVITIES_PATH);
      return { data: act?.data || {} };
    } catch (e) {
      if (/log in/i.test(e?.message || "")) return null;
      return { error: e?.message || "Couldn't load booking details." };
    }
  }, [authFetch]);

  const apply = useCallback((r) => {
    if (!r) return;
    if (r.error) {
      setError(r.error);
      return;
    }
    setError("");
    setData(r.data);
  }, []);

  useEffect(() => {
    if (!ready || !isLoggedIn) return;
    let cancelled = false;
    fetchBookingData().then((r) => !cancelled && apply(r));
    return () => {
      cancelled = true;
    };
  }, [ready, isLoggedIn, fetchBookingData, apply]);

  const items = useMemo(
    () =>
      (Array.isArray(data?.activities) ? data.activities.map(fromApi) : []).map((x) =>
        x.status === "cancelled" && x.cancellationId == null && FORCE_CANCELLATION_ID != null ? { ...x, cancellationId: FORCE_CANCELLATION_ID } : x
      ),
    [data]
  );

  const booking = useMemo(
    () => items.find((x) => String(x.bookingId ?? "") === targetId || String(x.id ?? "") === targetId || String(x.ref ?? "") === targetId) || null,
    [items, targetId]
  );

  // the untouched API row (has date_raw, time_slot, patient_joined_at, therapist_joined_at, status, notes, dispute_id, dispute_status)
  const rawRow = useMemo(() => {
    const list = Array.isArray(data?.activities) ? data.activities : [];
    return (
      list.find(
        (x) =>
          String(x.booking_id ?? "") === targetId ||
          String(x.booking_reference ?? "") === targetId ||
          (booking && String(x.booking_id ?? "") === String(booking.bookingId ?? ""))
      ) || null
    );
  }, [data, targetId, booking]);

  // raw backend status: confirmed | pending_approval | disputed | completed | no_show | cancelled
  const rawStatus = String(rawRow?.status || "").toLowerCase();
  const awaitingApproval = rawStatus === "pending_approval";
  const inDispute = rawStatus === "disputed";
  const postSession = awaitingApproval || inDispute;

  // NO-SHOW: the session ended and nobody was recorded as joined (or the patient didn't come).
  // It is NOT a cancellation, so there is no refund / refund tracking / refund chat for it.
  const noShow = /no.?show/.test(rawStatus);

  // dispute id: just raised (local) -> row.dispute_id (activities API) -> row.chat.dispute_id (fallback)
  const disputeId = disputeIdLocal ?? rawRow?.dispute_id ?? rawRow?.chat?.dispute_id ?? null;

  const requestedCancel = searchParams.get("view") === "cancel";
  const view = viewOverride ?? (requestedCancel && booking && !postSession && !noShow && cancelState(booking).can ? "cancel" : "details");

  const base = useMemo(() => {
    if (!booking) return null;
    if (view === "done") {
      return {
        ...booking,
        status: "cancelled",
        statusLabel: "Cancelled",
        when: "",
        refundAmount: result?.refund ?? booking.refundAmount ?? null,
        refundStatus: result?.refundStatus || booking.refundStatus || "pending",
        payStatus: booking.paid ? "refund_pending" : booking.payStatus,
        cancelledAt: result?.at || booking.cancelledAt || new Date().toISOString(),
        cancellationId: booking.cancellationId ?? result?.cancellationId ?? null,
      };
    }
    return booking;
  }, [booking, view, result]);

  const cid = base ? base.cancellationId ?? result?.cancellationId ?? null : null;
  const { live, error: trackingError, reload: reloadTracking } = useRefundTracking(base?.status === "cancelled" && !noShow ? cid : null);
  const b = useMemo(() => {
    if (!base) return null;
    const x = withLive({ ...base, cancellationId: cid }, live);
    // no-show: strip everything refund-related so no "Refund in progress" shows up anywhere
    return noShow
      ? { ...x, status: "no_show", statusLabel: "Session missed", when: "", refundAmount: null, refundStatus: null, cancellationId: null, payStatus: booking?.paid ? "paid" : x.payStatus }
      : x;
  }, [base, cid, live, noShow, booking]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const policy = useMemo(() => (booking ? policyFor(booking) : null), [booking, tick]);
  // session is already over (waiting approval / disputed / no-show) -> no cancellation
  const cancel = b
    ? noShow
      ? { can: false, why: "This session was marked as a no-show, so it can't be cancelled." }
      : postSession
      ? { can: false, why: "This session is already completed." }
      : cancelState(b)
    : { can: false, why: "" };
  const cancelledMode = b?.status === "cancelled" && !noShow;
  const danger = !cancelledMode && view === "cancel" && cancel.can;

  const load = () => {
    setLoading(true);
    setViewOverride(null);
    Promise.all([fetchBookingData().then(apply), cancelledMode && cid ? reloadTracking() : Promise.resolve()]).finally(() => setLoading(false));
  };

  // POST /patient/booking/cancel { booking_id, reason, feedback } -> { message, refund, refundStatus }
  const cancelBooking = useCallback(
    async (a, reasonText, feedbackText) => {
      if (SIMULATE_CANCEL) {
        await sleep(900);
        const p = policyFor(a);
        return { message: "", refund: p.paid ? p.amount : null, refundStatus: "pending" };
      }
      const res = await authFetch(CANCEL_PATH, {
        method: "POST",
        body: { booking_id: a.bookingId, reason: reasonText, feedback: feedbackText || "" },
      });
      if (res && res.status === false) throw new Error(res.message || "We couldn't cancel this booking.");
      const d = res?.data || {};
      const raw = d.refund_amount ?? res?.refund_amount ?? d.refund?.amount ?? d.refund?.refund_amount ?? null;
      return {
        message: res?.message || "",
        refund: raw == null || raw === "" ? null : toNumber(raw),
        refundStatus: d.refund_status ?? res?.refund_status ?? d.refund?.status ?? "pending",
        cancellationId: d.cancellation?.id ?? d.cancellation_id ?? res?.cancellation_id ?? res?.cancellation?.id ?? d.refund?.cancellation_id ?? FORCE_CANCELLATION_ID,
      };
    },
    [authFetch]
  );

  const confirmCancel = async () => {
    if (!booking) return;
    if (!reason) return setCancelError("Please choose a reason.");
    if (reason === "Other" && note.trim().length < 5) return setCancelError("Please tell us a little more.");
    setBusy(true);
    setCancelError("");
    try {
      const r = await cancelBooking(booking, reason, note.trim());
      const refund = r.refund ?? (policy?.paid ? policy.amount : null);
      setResult({ ...r, refund, at: new Date().toISOString() });
      setViewOverride("done");
      fetchBookingData().then(apply);
    } catch (e) {
      setCancelError(e?.message || "We couldn't cancel this booking. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const scrollToChat = () => {
    chatRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  // POST /patient/appointments/{id}/approve -> { status: true, message: "Session approved successfully." }
  const approveSession = async () => {
    if (!rawRow || actionBusy) return;
    setActionBusy("approve");
    setActionError("");
    try {
      const res = await authFetch(approvePath(rawRow.booking_id), { method: "POST", body: {} });
      if (res && res.status === false) throw new Error(res.message || "Couldn't approve this session.");
      setShowDispute(false);
      await fetchBookingData().then(apply);
    } catch (e) {
      setActionError(e?.message || "Couldn't approve this session. Please try again.");
    } finally {
      setActionBusy("");
    }
  };

  // POST /patient/appointments/{id}/dispute { reason } -> { status: true, message, dispute_id }
  const raiseDispute = async () => {
    if (!rawRow || actionBusy) return;
    const text = disputeReason.trim();
    if (text.length < 10) return setActionError("Please tell us what went wrong (at least 10 characters).");
    setActionBusy("dispute");
    setActionError("");
    try {
      const res = await authFetch(disputePath(rawRow.booking_id), { method: "POST", body: { reason: text } });
      if (res && res.status === false) throw new Error(res.message || "Couldn't raise the dispute.");
      setDisputeIdLocal(res?.dispute_id ?? res?.data?.dispute_id ?? null);
      setShowDispute(false);
      setDisputeReason("");
      await fetchBookingData().then(apply);
      setTimeout(scrollToChat, 300);
    } catch (e) {
      setActionError(e?.message || "Couldn't raise the dispute. Please try again.");
    } finally {
      setActionBusy("");
    }
  };

  // POST /patient/feedback { booking_id, rating, tags, comment }
  // FeedbackCard shows the error message if this throws.
  const submitFeedback = async ({ rating, comment, tags }) => {
    if (!rawRow) throw new Error("Booking not found.");
    const res = await authFetch(FEEDBACK_PATH, {
      method: "POST",
      body: {
        booking_id: Number(rawRow.booking_id),
        rating,
        tags: tags || [],
        comment: comment || "",
      },
    });
    if (res && res.status === false) {
      const firstFieldError = res.errors ? Object.values(res.errors).flat()[0] : null;
      throw new Error(firstFieldError || res.message || "Couldn't submit your feedback.");
    }
    setFeedbackLocal({ rating, comment, tags: tags || [] });
  };

  // chat card shows for: upcoming sessions, awaiting approval (locked), disputes. Hidden for cancelled / completed (without dispute) / no-show
  const showBookingChat = rawRow && !cancelledMode && !noShow && (rawStatus !== "completed" || inDispute || !!disputeId);

  // feedback card shows only for a completed (approved) session
  const showFeedback = !!rawRow && !cancelledMode && rawStatus === "completed";
  const feedbackBookingId = rawRow?.booking_id ?? null;

  // GET /patient/feedback/{booking_id} -> { status: true, data: { rating, tags, comment, ... } }
  // feedback irundha read-only-a kaattum, illana (404 / empty) rating form kaattum.
  useEffect(() => {
    if (!showFeedback || feedbackBookingId == null) return;
    let cancelled = false;
    authFetch(`${FEEDBACK_PATH}/${feedbackBookingId}`)
      .then((res) => {
        if (cancelled) return;
        const d = res?.status === false ? null : res?.data;
        setFeedbackApi(
          d && d.rating
            ? { rating: Number(d.rating), comment: d.comment || "", tags: Array.isArray(d.tags) ? d.tags : [] }
            : null
        );
      })
      .catch(() => {
        if (!cancelled) setFeedbackApi(null); // 404 = feedback illa
      });
    return () => {
      cancelled = true;
    };
  }, [showFeedback, feedbackBookingId, authFetch]);

  const existingFeedback = feedbackLocal ?? feedbackApi ?? null;
  const checkingFeedback = showFeedback && !feedbackLocal && feedbackApi === undefined;

  return (
    <div className="min-h-screen bg-primary-light/40 pb-12 pt-24 text-slate-900">
      {!ready ? (
        <DetailSkeleton />
      ) : !isLoggedIn ? (
        <main className="mx-auto grid max-w-6xl place-items-center px-4 py-16">
          <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary-light text-primary-dark">
              <Icon d={I.calendar} className="h-7 w-7" />
            </span>
            <h1 className="mt-5 text-2xl font-bold tracking-tight">View your booking</h1>
            <p className="mt-2 text-slate-500">Log in with your mobile number to see your booking details, refund status, or cancellation options.</p>
            <button onClick={() => openLogin()} className="mt-6 w-full rounded-xl bg-primary py-3 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white">
              Log in with OTP
            </button>
          </div>
        </main>
      ) : !data && error ? (
        <main className="mx-auto grid max-w-6xl place-items-center px-4 py-16">
          <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-rose-50 text-rose-500">
              <Icon d={I.alert} className="h-5 w-5" />
            </span>
            <p className="mt-4 font-semibold text-slate-900">We couldn&apos;t load this booking</p>
            <p className="mt-1 text-sm text-slate-500">{error}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link href="/activities" className={ghostBtn}>
                <Icon d={I.back} className="h-4 w-4" />
                Back to activities
              </Link>
              <button onClick={load} disabled={loading} className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:opacity-60">
                {loading ? "Trying…" : "Try again"}
              </button>
            </div>
          </div>
        </main>
      ) : !data ? (
        <DetailSkeleton />
      ) : !b ? (
        <main className="mx-auto grid max-w-6xl place-items-center px-4 py-16">
          <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400">
              <Icon d={I.calendar} className="h-5 w-5" />
            </span>
            <h1 className="mt-4 text-lg font-bold text-slate-900">Booking not found</h1>
            <p className="mt-1 text-sm text-slate-500">We couldn&apos;t find this booking in your activities. It may have been removed or the link is incorrect.</p>
            <Link href="/activities" className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white">
              <Icon d={I.back} className="h-4 w-4" />
              Back to activities
            </Link>
          </div>
        </main>
      ) : (
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          {/* Top navigation bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link href="/activities" className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50">
              <Icon d={I.back} className="h-4 w-4" />
              Back to activities
            </Link>
            <button
              type="button"
              onClick={load}
              disabled={loading || busy || !!actionBusy}
              className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
            >
              <Icon d={I.refresh} className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          {error && (
            <p className="flex items-center gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100">
              <Icon d={I.alert} className="h-4 w-4 shrink-0" />
              {error}
            </p>
          )}

          {/* Header banner */}
          <section className={`rounded-3xl p-6 text-white transition-colors sm:p-8 ${danger ? "bg-rose-700" : "bg-primary-dark"}`}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className={`text-xs font-semibold uppercase tracking-wide ${danger ? "text-rose-100" : "text-secondary"}`}>
                  {danger ? "Cancel booking" : cancelledMode ? "Cancelled booking" : "Booking reference"}
                </p>
                <div className="mt-1.5">
                  <RefChip code={b.ref} light size="lg" />
                </div>
                <p className={`mt-2 text-sm ${danger ? "text-rose-100" : "text-primary-light"}`}>
                  {b.therapist} · {b.dateText}
                  {b.time ? ` · ${b.time}` : ""}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {noShow ? (
                    <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-xs font-semibold text-amber-100 ring-1 ring-amber-300/40">Session missed</span>
                  ) : awaitingApproval ? (
                    <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-xs font-semibold text-amber-100 ring-1 ring-amber-300/40">Awaiting your approval</span>
                  ) : inDispute ? (
                    <span className="rounded-full bg-rose-400/20 px-2.5 py-1 text-xs font-semibold text-rose-100 ring-1 ring-rose-300/40">Dispute in review</span>
                  ) : (
                    <StatusPill a={b} />
                  )}
                  {b.when && !cancelledMode && !postSession && !noShow && <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold text-white ring-1 ring-white/25">{b.when}</span>}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(cancelledMode || noShow) && (
                  <Link href="/doctors" className="inline-flex items-center gap-2 rounded-full bg-secondary px-5 py-2.5 text-sm font-bold text-slate-900 transition hover:bg-secondary-light">
                    Book another session <Icon d={I.arrow} className="h-4 w-4" />
                  </Link>
                )}
                {!cancelledMode && !danger && cancel.can && (
                  <button
                    type="button"
                    onClick={() => setViewOverride("cancel")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/25"
                  >
                    <Icon d={I.ban} className="h-4 w-4" /> Cancel booking
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* No-show notice: the session did not take place. No refund is in progress. */}
          {noShow && (
            <section role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700">
                  <Icon d={I.alert} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-amber-900">This session was marked as a no-show</h2>
                  <p className="mt-0.5 text-sm text-amber-800">
                    The session did not take place, so there is no cancellation or refund in progress for this booking. If you think this is a mistake, please contact support.
                  </p>
                </div>
              </div>
              <Link href="/support" className="shrink-0 rounded-full bg-amber-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-amber-700">
                Contact support
              </Link>
            </section>
          )}

          {/* Feedback card: right below the header banner */}
          {showFeedback && !danger && (checkingFeedback ? (
            <FeedbackSkeleton />
          ) : (
            <FeedbackCard
              key={`${rawRow?.booking_id}-${existingFeedback ? "done" : "new"}`}
              therapistName={b.therapist}
              existingFeedback={existingFeedback}
              onSubmit={submitFeedback}
            />
          ))}

          {/* Approval card: therapist has submitted notes, patient must approve or dispute */}
          {!cancelledMode && !danger && awaitingApproval && (
            <section className="rounded-3xl border border-amber-200 bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-slate-900">Did your session go well?</h2>
                  <p className="mt-0.5 text-sm text-slate-500">{b.therapist} has marked this session as completed. Please review and confirm.</p>
                </div>
              </div>

              <div className="mt-4 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Therapist notes</p>
                <p className="mt-1 text-sm text-slate-800 [overflow-wrap:anywhere]">{rawRow?.notes || "No notes added."}</p>
              </div>

              {actionError && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{actionError}</p>}

              {!showDispute ? (
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={approveSession}
                    disabled={!!actionBusy}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {actionBusy === "approve" ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Approving…
                      </>
                    ) : (
                      "Approve"
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDispute(true);
                      setActionError("");
                    }}
                    disabled={!!actionBusy}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold text-rose-600 ring-1 ring-rose-300 transition hover:bg-rose-50 disabled:opacity-60"
                  >
                    Dispute
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <label className="block text-sm font-semibold text-slate-700" htmlFor="dispute-reason">
                    What went wrong?
                  </label>
                  <textarea
                    id="dispute-reason"
                    value={disputeReason}
                    onChange={(e) => {
                      setDisputeReason(e.target.value);
                      setActionError("");
                    }}
                    rows={3}
                    maxLength={500}
                    placeholder="e.g. The therapist did not join the session."
                    className="w-full rounded-2xl bg-slate-50 px-4 py-3 text-sm outline-none ring-1 ring-slate-200 focus:bg-white focus:ring-2 focus:ring-rose-400"
                  />
                  <div className="flex flex-wrap justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDispute(false);
                        setActionError("");
                      }}
                      disabled={!!actionBusy}
                      className={ghostBtn}
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={raiseDispute}
                      disabled={!!actionBusy}
                      className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                    >
                      {actionBusy === "dispute" ? (
                        <>
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Submitting…
                        </>
                      ) : (
                        "Submit dispute"
                      )}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Dispute in review banner */}
          {!cancelledMode && !danger && inDispute && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-rose-200 bg-rose-50 p-5">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-rose-800">Your dispute is in review</h2>
                <p className="mt-0.5 text-sm text-rose-700">Our team is looking into it. Use the chat to share details or screenshots.</p>
              </div>
              <button type="button" onClick={scrollToChat} className="rounded-full bg-rose-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-rose-700">
                Open chat
              </button>
            </section>
          )}

          {/* Main content */}
          {cancelledMode ? (
            <div className="grid items-start gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-7">
                <Card title="Refund tracking">
                  {trackingError && (
                    <p className="mb-4 flex items-center gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 ring-1 ring-amber-100">
                      <Icon d={I.alert} className="h-4 w-4 shrink-0" />
                      {trackingError}
                    </p>
                  )}
                  <TrackBody
                    a={b}
                    banner={view === "done" ? result?.message || `Your session with ${booking.therapist} on ${booking.dateText} has been cancelled.` : ""}
                    onHelp={scrollToChat}
                  />
                </Card>

                <Card title="Booking details">
                  <DetailsBody a={b} cancel={cancel} />
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
                    <Link href="/doctors" className={ghostBtn}>
                      Book another session
                    </Link>
                    <Link href="/support" className={ghostBtn}>
                      Contact support
                    </Link>
                  </div>
                </Card>
              </div>

              <div ref={chatRef} className="lg:sticky lg:top-24 lg:col-span-5">
                <section className="flex h-[560px] flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white lg:h-[620px]">
                  <RefundChat a={b} cid={cid} ticket={live?.cancellation?.chat?.ticket_number} />
                </section>
              </div>
            </div>
          ) : danger ? (
            <div className="mx-auto max-w-3xl">
              <Card title="Cancel your session">
                <CancelBody
                  a={booking}
                  reason={reason}
                  setReason={(r) => {
                    setReason(r);
                    setCancelError("");
                  }}
                  note={note}
                  setNote={setNote}
                  error={cancelError}
                  busy={busy}
                  policy={policy}
                />
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
                  <button
                    type="button"
                    onClick={() => {
                      setViewOverride("details");
                      setCancelError("");
                    }}
                    disabled={busy}
                    className={ghostBtn}
                  >
                    <Icon d={I.back} className="h-4 w-4" /> Keep booking
                  </button>
                  <button
                    type="button"
                    onClick={confirmCancel}
                    disabled={busy}
                    className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-70"
                  >
                    {busy ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Cancelling…
                      </>
                    ) : policy?.paid ? (
                      `Cancel and get ${money(policy.amount)}`
                    ) : (
                      "Yes, cancel booking"
                    )}
                  </button>
                </div>
              </Card>
            </div>
          ) : (
            <div className="grid items-start gap-6 lg:grid-cols-3">
              <Card title="Booking details" className="lg:col-span-2">
                <DetailsBody a={b} cancel={cancel} />
              </Card>

              <div className="space-y-6">
                <Card title="Manage booking" className="space-y-4">
                  {cancel.can ? (
                    <div className="space-y-4">
                      <p className="text-sm text-slate-600">Plans changed? You can cancel this session online and review your refund eligibility before confirming.</p>
                      <button
                        type="button"
                        onClick={() => setViewOverride("cancel")}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50"
                      >
                        <Icon d={I.ban} className="h-4 w-4" /> Cancel booking
                      </button>
                    </div>
                  ) : (
                    <p className="rounded-2xl bg-slate-50 p-3.5 text-sm text-slate-600">
                      {cancel.why || "Need help with this booking? Our support team is here for you."}
                    </p>
                  )}

                  <div className="space-y-2 border-t border-slate-100 pt-4">
                    <Link href="/support" className={`${ghostBtn} w-full`}>
                      Contact support
                    </Link>
                    <Link href="/doctors" className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white">
                      Book another session
                    </Link>
                  </div>
                </Card>

                {/* Booking chat: session chat (upcoming) / locked (awaiting approval) / dispute chat (disputed) */}
                {showBookingChat && (
                  <div ref={chatRef}>
                    <BookingChat row={rawRow} authFetch={authFetch} therapistName={b.therapist} disputeId={disputeId} />
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      )}
    </div>
  );
}

export default function BookingDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-primary-light/40 pb-12 pt-24"><DetailSkeleton /></div>}>
      <BookingDetailContent />
    </Suspense>
  );
}