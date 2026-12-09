"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { STEP_LABELS } from "@/lib/bookingDrafts";
import { I } from "../config";
import { longDate, toNumber, money, rupees, cap, modeIcon, cancelState, refundSteps, ago, bookingHref, postSessionKind } from "../helpers";
import { RefChip, StatusPill, DateTile } from "./ui";

/* ------------------------- post-session states ------------------------- */

// therapist marked the session done (awaiting approval) / patient raised a dispute
function postState(a) {
  const kind = postSessionKind(a.rawStatus, a.disputeId);
  if (kind === "disputed") {
    const closed = ["closed", "resolved"].includes(String(a.disputeStatus || "").toLowerCase());
    return {
      kind,
      label: closed ? "Dispute closed" : "Dispute in review",
      pill: "bg-rose-50 text-rose-700 ring-rose-100",
      dot: "bg-rose-500",
      ring: closed ? "ring-1 ring-slate-200" : "ring-1 ring-rose-200 bg-rose-50/40",
      cta: closed ? "View dispute" : "Open dispute chat",
      hint: closed ? "" : "Our team is reviewing your dispute. Share details in the chat.",
    };
  }
  if (kind === "approval") {
    return {
      kind,
      label: "Awaiting your approval",
      pill: "bg-amber-50 text-amber-800 ring-amber-100",
      dot: "bg-amber-500",
      ring: "ring-1 ring-amber-200 bg-amber-50/40",
      cta: "Review & approve",
      hint: "Your therapist marked this session as completed. Please approve it or raise a dispute.",
    };
  }
  return null;
}

/* ------------------------------ list rows ------------------------------ */

export function ActivityItem({ a }) {
  const router = useRouter();
  const post = postState(a);
  const { can: canCancel } = cancelState(a);
  const can = canCancel && !post; // no cancel once the session is over
  const cancelled = a.status === "cancelled";
  const hasRefund = a.refundAmount != null && a.refundAmount !== "";
  const info = cancelled ? refundSteps(a) : null;
  const lastDone = info ? info.steps.filter((s) => s.done).slice(-1)[0] : null;
  const trackable = cancelled && info?.hasRefund;
  const href = bookingHref(a);
  const cancelHref = bookingHref(a, "cancel");
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={() => router.push(href)}
        onKeyDown={(ev) => {
          if (ev.target !== ev.currentTarget) return;
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            router.push(href);
          }
        }}
        aria-label={`View details of booking ${a.ref} with ${a.therapist}`}
        className={`group -mx-2 flex cursor-pointer gap-4 rounded-2xl px-2 py-4 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          post ? `${post.ring} px-4` : "hover:bg-slate-50 focus-visible:bg-slate-50"
        }`}
      >
        <DateTile a={a} />
        <div className="min-w-0 flex-1">
          {a.ref && (
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Booking ID</span>
              <RefChip code={a.ref} />
            </div>
          )}

          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <div className="min-w-0">
              <p className="text-sm text-slate-500">{post ? "Session with" : a.verb}</p>
              <p className={`truncate text-base font-bold text-slate-900 group-hover:text-primary-dark ${cancelled ? "line-through decoration-slate-300" : ""}`}>{a.therapist}</p>
              {a.specialty && <p className="truncate text-sm text-slate-500">{a.specialty}</p>}
            </div>
            {post ? (
              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${post.pill}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${post.dot}`} />
                {post.label}
              </span>
            ) : (
              <StatusPill a={a} />
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Icon d={I.calendar} className="h-4 w-4 text-slate-400" />
              {a.dateText}
            </span>
            {a.time && (
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Icon d={I.clock} className="h-4 w-4 text-slate-400" />
                {a.time}
                {a.duration ? <span className="text-slate-400">· {a.duration}</span> : null}
              </span>
            )}
            {a.mode && (
              <span className="inline-flex items-center gap-1.5">
                <Icon d={modeIcon(a.mode)} className="h-4 w-4 text-slate-400" />
                {a.mode.replace("-", " ")}
              </span>
            )}
            {rupees(a.amount) && (
              <span className="font-semibold tabular-nums text-slate-800">
                {rupees(a.amount)}
                {a.paid && <span className="ml-1.5 text-xs font-medium text-emerald-700">Paid</span>}
              </span>
            )}
          </div>

          {/* approval / dispute hint */}
          {post?.hint && (
            <p className={`mt-2.5 flex items-start gap-2 rounded-xl px-3 py-2 text-xs font-medium ${post.kind === "disputed" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-800"}`}>
              <Icon d={I.alert} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {post.hint}
            </p>
          )}

          {/* cancelled bookings: refund info + current step right in the list */}
          {cancelled && (hasRefund || /refund/.test(a.payStatus)) && (
            <p className="mt-2.5 inline-flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-100">
              <Icon d={I.card} className="h-3.5 w-3.5" />
              {hasRefund ? `Refund ${money(toNumber(a.refundAmount))}` : "Refund"}
              <span className="font-medium text-amber-700">· {lastDone?.label || cap((a.refundStatus || a.payStatus).replace(/_/g, " "))}</span>
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            {post ? (
              <Link
                href={href}
                onClick={(ev) => ev.stopPropagation()}
                className={`inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-xs font-semibold text-white transition ${post.kind === "disputed" ? "bg-rose-600 hover:bg-rose-700" : "bg-amber-600 hover:bg-amber-700"}`}
              >
                {post.cta} <Icon d={I.next} className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <Link href={href} onClick={(ev) => ev.stopPropagation()} className="inline-flex items-center gap-1 text-xs font-semibold text-primary-dark hover:underline">
                {trackable ? "Track refund" : "View details"} <Icon d={I.next} className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </Link>
            )}
            {can && (
              <Link
                href={cancelHref}
                onClick={(ev) => ev.stopPropagation()}
                className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50"
              >
                <Icon d={I.close} className="h-3 w-3" /> Cancel booking
              </Link>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

export function DraftItem({ dr, onDiscard }) {
  const f = dr.form || {};
  const bits = [f.session && `${f.session} session`, f.mode && f.mode.replace("-", " "), f.date && longDate(f.date), f.slot].filter(Boolean);
  const pct = Math.round((((Number(dr.step) || 0) + 1) / STEP_LABELS.length) * 100);
  return (
    <li className="flex flex-wrap items-start gap-4 py-4">
      <span className="grid h-16 w-14 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-700 ring-1 ring-amber-100">
        <Icon d={I.edit} className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <div className="min-w-0">
            <p className="text-sm text-slate-500">Unfinished booking with</p>
            <p className="truncate text-base font-bold text-slate-900">{dr.therapist?.name || "Therapist"}</p>
            {dr.therapist?.specialty && <p className="truncate text-sm text-slate-500">{dr.therapist.specialty}</p>}
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-100">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Draft
          </span>
        </div>
        {bits.length > 0 && <p className="mt-2 text-sm text-slate-600">{bits.join(" · ")}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="h-1.5 w-32 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-xs text-slate-500">
            Stopped at <b className="font-semibold text-slate-700">{STEP_LABELS[dr.step] || "the start"}</b> · saved {ago(dr.updatedAt)}
          </p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href={`/doctors?book=${encodeURIComponent(dr.therapist?.id)}`} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white">
            Continue appointment
          </Link>
          <button onClick={onDiscard} className="rounded-full px-4 py-2 text-sm font-semibold text-slate-500 ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-rose-600">
            Discard
          </button>
        </div>
      </div>
    </li>
  );
}