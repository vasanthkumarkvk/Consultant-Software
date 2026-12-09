"use client";

import Icon from "@/components/ui/Icon";
import { REFUND_DAYS, CANCEL_REASONS, I } from "../config";
import { toNumber, money, rupees, cap, modeIcon, fmtAny, policyFor, refundSteps } from "../helpers";
import { RefChip, PolicyBox } from "./ui";

/* ------------------------------ booking details / cancel / refund tracking ------------------------------ */

export function Row({ icon, label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="flex shrink-0 items-center gap-2 text-sm text-slate-500">
        {icon && <Icon d={icon} className="h-4 w-4 text-slate-400" />}
        {label}
      </dt>
      <dd className="min-w-0 text-right text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

export function DetailsBody({ a, cancel }) {
  const payTone =
    a.payStatus === "paid"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
      : /refund/.test(a.payStatus)
      ? "bg-amber-50 text-amber-700 ring-amber-100"
      : a.payStatus === "failed"
      ? "bg-rose-50 text-rose-700 ring-rose-100"
      : "bg-slate-100 text-slate-600 ring-slate-200";

  return (
    <div className="space-y-5">
      <section className="flex items-center gap-3 rounded-2xl bg-slate-50 p-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary-light text-primary-dark">
          <Icon d={I.user} className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-400">Your therapist</p>
          <p className="truncate text-base font-bold text-slate-900">{a.therapist}</p>
          {a.specialty && <p className="truncate text-sm text-slate-500">{a.specialty}</p>}
        </div>
      </section>

      {/* upcoming + cancellable: show the policy right here too */}
      {cancel.can && <PolicyBox p={policyFor(a)} paid={a.paid} />}

      <section>
        <h3 className="text-sm font-bold text-slate-900">Session</h3>
        <dl className="mt-1 divide-y divide-slate-100">
          <Row icon={I.calendar} label="Date">
            {a.dateText}
          </Row>
          <Row icon={I.clock} label="Time">
            <span className="tabular-nums">{a.time || "—"}</span>
          </Row>
          {a.duration && <Row label="Duration">{a.duration}</Row>}
          {a.mode && (
            <Row icon={modeIcon(a.mode)} label="Mode">
              {a.mode.replace("-", " ")} session
            </Row>
          )}
          {a.sessionType && <Row label="Session type">{cap(a.sessionType)}</Row>}
          {a.status === "cancelled" && a.cancelReason && <Row label="Cancel reason">{a.cancelReason}</Row>}
        </dl>
      </section>

      <section>
        <h3 className="text-sm font-bold text-slate-900">Payment</h3>
        <dl className="mt-1 divide-y divide-slate-100">
          <Row icon={I.card} label="Amount">
            {rupees(a.amount) || "—"}
          </Row>
          <Row label="Payment status">
            <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${payTone}`}>{cap(a.payStatus.replace(/_/g, " ")) || "—"}</span>
          </Row>
          {a.refundAmount != null && a.refundAmount !== "" && (
            <Row label="Refund">
              {money(toNumber(a.refundAmount))}
              {a.refundStatus && <span className="ml-1.5 text-xs font-medium text-slate-500">({cap(a.refundStatus)})</span>}
            </Row>
          )}
          <Row label="Booking reference">
            <RefChip code={a.ref} />
          </Row>
        </dl>
      </section>

      {!cancel.can && a.status !== "cancelled" && (
        <p className="flex items-start gap-2 rounded-2xl bg-primary-light p-3 text-sm text-slate-900">
          <Icon d={I.help} className="mt-0.5 h-4 w-4 shrink-0" />
          {cancel.why || "Need to change this session? Contact support and share the booking reference above."}
        </p>
      )}
    </div>
  );
}

export function CancelBody({ a, reason, setReason, note, setNote, error, busy, policy }) {
  const needNote = reason === "Other";
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-2xl bg-rose-50 p-4 ring-1 ring-rose-100">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-rose-600 ring-1 ring-rose-100">
          <Icon d={I.alert} className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="font-bold text-rose-900">Cancel this session?</p>
          <p className="mt-0.5 text-sm text-rose-800/80">
            {a.therapist} · {a.dateText}
            {a.time ? ` · ${a.time}` : ""}
          </p>
          <p className="mt-1 text-xs font-semibold text-rose-700">This can&apos;t be undone.</p>
        </div>
      </div>

      <PolicyBox p={policy} paid={a.paid} />

      <fieldset disabled={busy}>
        <legend className="text-sm font-bold text-slate-900">
          Why are you cancelling? <span className="text-rose-500">*</span>
        </legend>
        <div className="mt-3 grid gap-2" role="radiogroup" aria-label="Reason for cancelling">
          {CANCEL_REASONS.map((r) => {
            const on = reason === r;
            return (
              <label
                key={r}
                className={`flex cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-sm transition ${
                  on ? "bg-primary-light font-semibold text-slate-900 ring-2 ring-primary" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                }`}
              >
                <input type="radio" name="cancel-reason" value={r} checked={on} onChange={() => setReason(r)} className="h-4 w-4 shrink-0 accent-primary-dark" />
                {r}
              </label>
            );
          })}
        </div>
      </fieldset>

      <label className="block">
        <span className="text-sm font-bold text-slate-900">
          Anything else you&apos;d like to tell us? {needNote ? <span className="text-rose-500">*</span> : <span className="font-normal text-slate-400">(optional)</span>}
        </span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          disabled={busy}
          rows={3}
          maxLength={500}
          placeholder="Your feedback helps us improve"
          className="mt-2 w-full resize-y rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-primary"
        />
      </label>

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 ring-1 ring-rose-100">
          <Icon d={I.alert} className="h-4 w-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

/* Flipkart-style refund tracking: steps update one by one as the admin processes the cancellation */
export function TrackBody({ a, banner, onHelp }) {
  const { steps, failed, hasRefund, doneCount } = refundSteps(a);
  const allDone = doneCount >= steps.length;
  const amt = toNumber(a.refundAmount);
  const base = a.cancelledAt ? new Date(a.cancelledAt) : null;
  const expected = base && !Number.isNaN(base.getTime()) ? new Date(base.getTime() + REFUND_DAYS * 86400000) : null;

  const headline = allDone ? (hasRefund ? "Refund credited" : "Booking cancelled") : failed ? "There's an issue with your refund" : "Refund in progress";
  const tone = allDone ? "bg-emerald-50 ring-emerald-100" : failed ? "bg-rose-50 ring-rose-100" : "bg-amber-50 ring-amber-100";

  return (
    <div className="space-y-5">
      {banner && (
        <div className="flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-100">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
            <Icon d={I.check} className="h-5 w-5" />
          </span>
          <div>
            <p className="font-bold text-emerald-900">Booking cancelled</p>
            <p className="mt-0.5 text-sm text-emerald-800/80">{banner}</p>
          </div>
        </div>
      )}

      <div className={`rounded-2xl p-4 ring-1 ${tone}`}>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{headline}</p>
            <p className="mt-1 text-sm text-slate-700">
              {a.therapist} · {a.dateText}
            </p>
            {hasRefund && !allDone && expected && (
              <p className="mt-1 text-xs text-slate-600">
                Expected by <b className="font-semibold text-slate-800">{expected.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</b>
              </p>
            )}
          </div>
          {hasRefund && amt > 0 && (
            <div className="shrink-0 text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Refund</p>
              <p className="text-3xl font-extrabold tabular-nums text-slate-900">{money(amt)}</p>
            </div>
          )}
        </div>
      </div>

      <section>
        <h3 className="text-sm font-bold text-slate-900">Cancellation and refund status</h3>
        <ol className="mt-4">
          {steps.map((s, i) => {
            const last = i === steps.length - 1;
            const current = !s.done && i === doneCount;
            const bad = current && failed;
            return (
              <li key={s.label} className="relative flex gap-4 pb-7 last:pb-0">
                {!last && <span className={`absolute left-[15px] top-8 h-[calc(100%-2rem)] w-0.5 ${s.done ? "bg-emerald-400" : "bg-slate-200"}`} />}
                <span
                  className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${
                    s.done ? "bg-emerald-500 text-white" : bad ? "bg-rose-500 text-white ring-4 ring-rose-100" : current ? "bg-primary-light text-primary-dark ring-4 ring-primary-light/60" : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {s.done ? <Icon d={I.check} className="h-4 w-4" /> : bad ? <Icon d={I.alert} className="h-4 w-4" /> : i + 1}
                  {current && !bad && <span className="absolute inset-0 animate-ping rounded-full bg-primary/30" />}
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className={`text-sm font-bold ${s.done || current ? "text-slate-900" : "text-slate-400"}`}>{bad ? "Issue with your refund" : s.label}</p>
                    {s.at && <p className="text-xs tabular-nums text-slate-400">{fmtAny(s.at)}</p>}
                  </div>
                  <p className={`mt-0.5 text-xs leading-relaxed ${bad ? "text-rose-700" : "text-slate-500"}`}>
                    {bad ? "Our payments team is looking into it. Chat with us if you need quick help." : s.note}
                  </p>
                  {current && !bad && <span className="mt-1.5 inline-block rounded-full bg-primary-light px-2.5 py-0.5 text-[11px] font-bold text-primary-dark ring-1 ring-primary/20">In progress</span>}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {onHelp && (
        <button
          type="button"
          onClick={onHelp}
          className="flex w-full items-center gap-3 rounded-2xl bg-slate-50 p-4 text-left ring-1 ring-slate-200/70 transition hover:bg-slate-100"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-light text-primary-dark">
            <Icon d={I.headset} className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-slate-900">Problem with your refund?</span>
            <span className="block text-xs text-slate-500">Chat with our payments team and raise a ticket</span>
          </span>
          <Icon d={I.next} className="h-4 w-4 text-slate-400" />
        </button>
      )}
    </div>
  );
}