"use client";

// src/app/activities/page.js
// URL: /activities — everything for the patient on ONE page (no separate cancel page):
//   tabs: All / Upcoming / Completed / Drafts / Cancelled (Cancelled shows the refund amount + status)
//   click a booking -> RIGHT SIDE SHEET (details -> cancel -> reason -> policy check -> confirm -> done)
//   cancelled booking -> sheet has 3 tabs:
//       1. Refund tracking  (Flipkart-style steps: requested -> confirmed by admin -> refund initiated -> credited)
//       2. Details
//       3. Help             (chat-style payment ticket with quick options)
//
// Cancellation policy (checked against the session start time, shown live):
//   24 hours or more left  -> FULL refund
//   less than 24 hours left -> 50% refund
// The backend calculates the real amount; this page only previews it and shows the server's answer.
//
// Data:
//   GET  {API}/patient/activities       -> header, stats, next_session, this_month, profile, activities[]
//        each cancelled activity can carry: cancelled_at, refund_amount, refund_status, payment_status,
//        refund_timeline: [{ label, note, at, done }]   (optional - if missing, steps are derived from refund_status)
//   GET  {API}/patient/booking/draft    -> latest unpaid booking (Drafts tab)
//   POST {API}/patient/booking/cancel   -> body { booking_id, reason, feedback } -> refund amount
//   GET  {API}/patient/refund/{cancellation_id}/tracking -> { data: { cancellation, tracking: [{ step, title, status, date }] } }
//   GET  {API}/patient/refund/{cancellation_id}/messages -> { data: [{ id, sender_type, message, created_at }] }
//   POST {API}/patient/refund/{cancellation_id}/send     -> body { message }  (bot reply is saved by the backend)
//   {cancellation_id} comes from /patient/activities (field `cancellation_id`) or from the cancel response.
//
// Refund status values understood (refund_status or payment_status):
//   pending / requested        -> step 1 done (waiting for admin)
//   approved / confirmed       -> step 2 done
//   initiated / processing     -> step 3 done
//   refunded / completed       -> all steps done
//   failed / rejected          -> shows an issue on the current step

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/components/layout/DockNav";
import { Avatar, ProfileEditor } from "@/components/layout/PatientProfile";
import { listDrafts, onDraftsChange, dismissDraft, draftFromServer, mergeDrafts } from "@/lib/bookingDrafts";
import { ACTIVITIES_PATH, DRAFT_PATH, CANCEL_PATH, FULL_REFUND_HOURS, PARTIAL_REFUND_PERCENT, FORCE_CANCELLATION_ID, SIMULATE_CANCEL, I } from "./config";
import { toNumber, money, modeIcon, sleep, cancelState, policyFor, FILTERS, fromApi } from "./helpers";
import { RefChip, Card, Stat, Skeleton } from "./components/ui";
import { ActivityItem, DraftItem } from "./components/ActivityList";
import { BookingDetails } from "./components/BookingSheet";

/* ------------------------------ page ------------------------------ */

export default function ActivitiesPage() {
  const { ready, isLoggedIn, user, openLogin, authFetch, saveProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("all");
  const [localDrafts, setLocalDrafts] = useState([]);
  const [serverRow, setServerRow] = useState(null);
  const [draftTick, setDraftTick] = useState(0);
  const [open, setOpen] = useState(null); // { a, view }

  const fetchAll = useCallback(async () => {
    try {
      const [act, dr] = await Promise.all([authFetch(ACTIVITIES_PATH), authFetch(DRAFT_PATH).catch(() => null)]);
      return { data: act?.data || {}, serverDraft: dr?.data || null };
    } catch (e) {
      if (/log in/i.test(e?.message || "")) return null;
      return { error: e?.message || "Couldn't load your activities." };
    }
  }, [authFetch]);

  const apply = (r) => {
    if (!r) return;
    if (r.error) {
      setError(r.error);
      return;
    }
    setError("");
    setData(r.data);
    setServerRow(r.serverDraft);
  };

  useEffect(() => {
    if (!ready || !isLoggedIn) return;
    let cancelled = false;
    fetchAll().then((r) => !cancelled && apply(r));
    return () => {
      cancelled = true;
    };
  }, [ready, isLoggedIn, fetchAll]);

  useEffect(() => {
    if (!ready || !isLoggedIn) return;
    const sync = () => {
      setLocalDrafts(listDrafts(user));
      setDraftTick((n) => n + 1);
    };
    const t = setTimeout(sync, 0);
    const off = onDraftsChange(sync);
    return () => {
      clearTimeout(t);
      off();
    };
  }, [ready, isLoggedIn, user]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 8000);
    return () => clearTimeout(t);
  }, [notice]);

  const load = () => {
    setLoading(true);
    fetchAll()
      .then(apply)
      .finally(() => setLoading(false));
  };

  // POST /patient/booking/cancel { booking_id, reason, feedback } -> { message, refund, refundStatus }
  const cancelBooking = useCallback(
    async (a, reason, note) => {
      if (SIMULATE_CANCEL) {
        await sleep(900);
        const p = policyFor(a);
        return { message: "", refund: p.paid ? p.amount : null, refundStatus: "pending" };
      }
      const res = await authFetch(CANCEL_PATH, {
        method: "POST",
        body: { booking_id: a.bookingId, reason, feedback: note || "" },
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

  const onCancelled = (a, refund) => {
    setNotice(`Booking ${a.ref} has been cancelled.${refund ? ` Refund of ${money(refund)} is on its way.` : ""}`);
    setFilter("cancelled"); // jump to the Cancelled tab so the patient sees it + the refund
    load();
  };

  const drafts = useMemo(
    () => mergeDrafts(localDrafts, draftFromServer(serverRow)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localDrafts, serverRow, draftTick]
  );

  const items = useMemo(
    () =>
      (Array.isArray(data?.activities) ? data.activities.map(fromApi) : []).map((x) =>
        x.status === "cancelled" && x.cancellationId == null && FORCE_CANCELLATION_ID != null ? { ...x, cancellationId: FORCE_CANCELLATION_ID } : x
      ),
    [data]
  );

  // dev hint: cancelled bookings without a cancellation id can't open the refund tracking / chat
  useEffect(() => {
    items.filter((x) => x.status === "cancelled" && x.cancellationId == null).forEach((x) => console.warn(`[activities] booking ${x.ref} is cancelled but /patient/activities sent no cancellation_id. Fields:`, x.apiKeys));
  }, [items]);

  const nextBooking = useMemo(() => {
    const up = items.filter((a) => a.status === "upcoming").sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    return up[0] || null;
  }, [items]);

  const counts = useMemo(
    () => ({
      all: items.length,
      upcoming: items.filter((a) => a.status === "upcoming").length,
      completed: items.filter((a) => a.status === "completed").length,
      cancelled: items.filter((a) => a.status === "cancelled").length,
    }),
    [items]
  );

  const grouped = useMemo(() => {
    if (filter === "drafts") return [];
    const list = items.filter((a) => filter === "all" || a.status === filter);
    const up = list.filter((a) => a.status === "upcoming").sort((a, b) => a.date.localeCompare(b.date));
    const past = list.filter((a) => a.status !== "upcoming").sort((a, b) => b.date.localeCompare(a.date));
    const groups = [];
    if (up.length) groups.push({ key: "Coming up", rows: up });
    past.forEach((a) => {
      const g = groups.find((x) => x.key === a.monthYear);
      if (g) g.rows.push(a);
      else groups.push({ key: a.monthYear, rows: [a] });
    });
    return groups;
  }, [items, filter]);

  const header = data?.header || {};
  const st = data?.stats || {};
  const next = data?.next_session || null;
  const month = data?.this_month || {};
  const profile = data?.profile || {};
  const draftTotal = Math.max(Number(st.drafts?.total) || 0, drafts.length);
  const profileName = profile.name || user?.name || "";
  const profilePhone = profile.phone || user?.phone || "";
  const showDrafts = (filter === "all" || filter === "drafts") && drafts.length > 0;

  const countOf = (id) => (id === "drafts" ? drafts.length : counts[id]);

  return (
    <div className="min-h-screen bg-[#f6f9f8] pb-12 pt-24 text-slate-900">
      {!ready ? (
        <Skeleton />
      ) : !isLoggedIn ? (
        <main className="mx-auto grid max-w-6xl place-items-center px-4 py-16">
          <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-teal-50 text-teal-700">
              <Icon d={I.calendar} className="h-7 w-7" />
            </span>
            <h1 className="mt-5 text-2xl font-bold tracking-tight">Your sessions and bookings</h1>
            <p className="mt-2 text-slate-500">Log in with your mobile number to see the sessions you&apos;ve completed and the ones coming up.</p>
            <button onClick={() => openLogin()} className="mt-6 w-full rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white transition hover:bg-teal-800">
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
            <p className="mt-4 font-semibold text-slate-900">We couldn&apos;t load your activities</p>
            <p className="mt-1 text-sm text-slate-500">{error}</p>
            <button onClick={load} disabled={loading} className="mt-5 rounded-full bg-teal-700 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60">
              {loading ? "Trying…" : "Try again"}
            </button>
          </div>
        </main>
      ) : !data ? (
        <Skeleton />
      ) : (
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{header.title || "Your activities"}</h1>
              {header.subtitle && <p className="mt-1 text-slate-500">{header.subtitle}</p>}
            </div>
            <button
              onClick={load}
              disabled={loading}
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

          {notice && (
            <p role="status" className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-100">
              <span className="flex items-center gap-2">
                <Icon d={I.check} className="h-4 w-4 shrink-0" />
                {notice}
              </span>
              <button onClick={() => setNotice("")} aria-label="Dismiss" className="rounded-full p-1 transition hover:bg-emerald-100">
                <Icon d={I.close} className="h-3.5 w-3.5" />
              </button>
            </p>
          )}

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Sessions completed" value={st.sessions_completed?.total ?? 0} hint={st.sessions_completed?.this_month_text} icon={I.check} />
            <Stat label="Upcoming" value={st.upcoming?.total ?? 0} hint={st.upcoming?.next_text || "Nothing booked"} icon={I.calendar} />
            <Stat label="Time in therapy" value={st.time_in_therapy?.hours_text || "0 h"} hint={st.time_in_therapy?.minutes_text} icon={I.clock} />
            <Stat label="Drafts" value={draftTotal} hint={draftTotal ? "Waiting for payment" : st.drafts?.text || "No unfinished bookings"} icon={I.edit} />
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-3">
            <Card
              className="order-2 lg:order-none lg:col-span-2"
              title="Session activity"
              action={
                <div className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-slate-100 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setFilter(f.id)}
                      className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition ${filter === f.id ? "bg-white text-teal-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                    >
                      {f.label}
                      {countOf(f.id) > 0 && <span className={`ml-1 text-xs tabular-nums ${f.id === "drafts" ? "text-amber-600" : f.id === "cancelled" ? "text-rose-500" : "text-slate-400"}`}>{countOf(f.id)}</span>}
                    </button>
                  ))}
                </div>
              }
            >
              {/* what the Cancelled tab is about */}
              {filter === "cancelled" && counts.cancelled > 0 && (
                <p className="mb-2 flex items-start gap-2 rounded-2xl bg-slate-50 p-3 text-xs text-slate-600">
                  <Icon d={I.card} className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  Cancelled bookings and their refunds. Tap one to track the refund step by step. {FULL_REFUND_HOURS}+ hours before the session: full refund. Less than {FULL_REFUND_HOURS} hours: {PARTIAL_REFUND_PERCENT}% refund.
                </p>
              )}

              {showDrafts && (
                <div className="mb-2">
                  <p className="py-2 text-sm font-semibold text-amber-700">Drafts: finish and pay to confirm the slot</p>
                  <ul className="divide-y divide-slate-100">
                    {drafts.map((dr) => (
                      <DraftItem key={dr.therapist?.id} dr={dr} onDiscard={() => dismissDraft(user, dr.therapist?.id, dr.serverId)} />
                    ))}
                  </ul>
                </div>
              )}

              {grouped.length === 0 && !showDrafts ? (
                <div className="grid place-items-center py-14 text-center">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                    <Icon d={I.calendar} className="h-6 w-6" />
                  </span>
                  <p className="mt-3 font-semibold text-slate-800">{filter === "drafts" ? "No unfinished bookings" : `No ${filter === "all" ? "" : `${filter} `}sessions yet`}</p>
                  <Link href="/doctors" className="mt-1 text-sm font-semibold text-teal-700 hover:underline">
                    Book a session
                  </Link>
                </div>
              ) : (
                <div className="space-y-2">
                  {grouped.map((g) => (
                    <div key={g.key}>
                      <p className="py-2 text-sm font-semibold text-slate-500">{g.key}</p>
                      <ul className="divide-y divide-slate-100">
                        {g.rows.map((a) => (
                          <ActivityItem key={a.id} a={a} onOpen={(row, view = "details") => setOpen({ a: row, view })} />
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <div className="contents lg:block lg:space-y-6">
              <section className="order-1 rounded-3xl bg-teal-700 p-6 text-white lg:order-none">
                <p className="text-sm font-semibold text-teal-100">Next session</p>
                {next ? (
                  <>
                    <p className="mt-2 text-2xl font-bold leading-tight">{next.therapist_name}</p>
                    {next.specialty && <p className="text-sm text-teal-100">{next.specialty}</p>}
                    <div className="mt-4 space-y-1.5 text-sm">
                      {next.date_text && (
                        <p className="flex items-center gap-2">
                          <Icon d={I.calendar} className="h-4 w-4 shrink-0 text-teal-200" />
                          {next.date_text}
                        </p>
                      )}
                      {next.time_slot && (
                        <p className="flex items-center gap-2 tabular-nums">
                          <Icon d={I.clock} className="h-4 w-4 shrink-0 text-teal-200" />
                          {next.time_slot}
                        </p>
                      )}
                      {next.mode && (
                        <p className="flex items-center gap-2">
                          <Icon d={modeIcon(next.mode)} className="h-4 w-4 shrink-0 text-teal-200" />
                          {next.mode}
                        </p>
                      )}
                    </div>

                    {nextBooking?.ref && (
                      <div className="mt-4 border-t border-white/20 pt-4">
                        <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-teal-100">Booking ID</p>
                        <RefChip code={nextBooking.ref} light />
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                          <button
                            type="button"
                            onClick={() => setOpen({ a: nextBooking, view: "details" })}
                            className="inline-flex items-center gap-1 rounded-full bg-white px-4 py-2 text-xs font-bold text-teal-800 transition hover:bg-teal-50"
                          >
                            View details <Icon d={I.next} className="h-3.5 w-3.5" />
                          </button>
                          {cancelState(nextBooking).can && (
                            <button type="button" onClick={() => setOpen({ a: nextBooking, view: "cancel" })} className="text-xs font-semibold text-teal-100 underline-offset-2 transition hover:text-white hover:underline">
                              Cancel booking
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-xl font-bold">Nothing booked yet</p>
                    <Link href="/doctors" className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-teal-800 transition hover:bg-teal-50">
                      Book a session <Icon d={I.arrow} className="h-4 w-4" />
                    </Link>
                  </>
                )}
              </section>

              <Card title="This month" className="order-3 lg:order-none">
                <dl className="grid grid-cols-2 gap-4">
                  <div>
                    <dt className="text-sm text-slate-500">Sessions done</dt>
                    <dd className="text-2xl font-bold tabular-nums">{month.sessions_done ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-slate-500">Minutes</dt>
                    <dd className="text-2xl font-bold tabular-nums">{month.minutes ?? 0}</dd>
                  </div>
                </dl>
                <p className="mt-4 flex items-start gap-2 rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">
                  <Icon d={I.heart} className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                  Regular sessions help progress stick. Keep going at your own pace.
                </p>
              </Card>

              <Card
                className="order-4 lg:order-none"
                title="Your profile"
                action={
                  <button onClick={() => setEditing(true)} className="text-sm font-semibold text-teal-700 hover:underline">
                    Edit
                  </button>
                }
              >
                <div className="flex items-center gap-3">
                  <Avatar user={{ ...user, name: profileName }} size="md" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{profileName || "Add your name"}</p>
                    {profilePhone && <p className="truncate text-sm tabular-nums text-slate-500">+{String(profilePhone).replace(/^\+/, "")}</p>}
                    {user?.email && <p className="truncate text-sm text-slate-500">{user.email}</p>}
                    {(user?.city || user?.state) && <p className="truncate text-sm text-slate-500">{[user.city, user.state].filter(Boolean).join(", ")}</p>}
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </main>
      )}

      {open && <BookingDetails key={`${open.a.id}-${open.view}`} a={open.a} initialView={open.view} onClose={() => setOpen(null)} onCancel={cancelBooking} onCancelled={onCancelled} />}
      {editing && <ProfileEditor user={user} onSave={saveProfile} onClose={() => setEditing(false)} />}
    </div>
  );
}