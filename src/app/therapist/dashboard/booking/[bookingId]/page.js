"use client";

// src/app/therapist/dashboard/booking/[bookingId]/page.js
// URL: /therapist/dashboard/booking/{key}
// ONE booking on its own page: details, status update (completed / no-show / cancel),
// "Join session" link, and the session chat / dispute chat with the patient.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { appFont as figtree } from "@/app/fonts";
import {
  API,
  ICON,
  Ico,
  DetailGroup,
  DetailRow,
  PhaseChip,
  StatusPanel,
  btnBase,
  softBtn,
  primaryBtn,
  fetchAppointments,
  patchStatus,
  getToken,
  readJson,
  phaseOf,
  useNow,
  fmtDay,
  fmtTime,
  fmtShortDay,
  fmtStamp,
  fmtPhone,
  initials,
  money,
  nice,
} from "../../appointments";
import TherapistBookingChat from "./TherapistBookingChat";

const TOKEN_KEY = "therapist_token";
const USER_KEY = "therapist_user";
const BACK_URL = "/therapist/dashboard?view=appointments";

export default function TherapistBookingPage() {
  const router = useRouter();
  const params = useParams();
  const targetKey = decodeURIComponent(String(params?.bookingId ?? ""));

  const tick = useNow(1000);
  const [skew, setSkew] = useState(0);
  const now = tick + skew;

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const expire = useCallback(() => {
    [localStorage, sessionStorage].forEach((s) => {
      s.removeItem(TOKEN_KEY);
      s.removeItem(USER_KEY);
    });
    router.replace("/therapist/login");
  }, [router]);

  // authenticated fetch for the chat (join / send / messages)
  const call = useCallback(
    async (path, { method = "GET", body } = {}) => {
      const token = getToken();
      if (!token) {
        expire();
        throw new Error("Please log in again.");
      }
      const res = await fetch(`${API}${path}`, {
        method,
        headers: { Accept: "application/json", Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 401) {
        expire();
        throw new Error("Session expired. Please log in again.");
      }
      const json = await readJson(res);
      if (!res.ok || json.status === false) throw new Error(json.message || `Request failed (${res.status})`);
      return json;
    },
    [expire]
  );

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const r = await fetchAppointments("all", expire);
        if (r) {
          setRows(r.rows);
          if (r.skew != null) setSkew(r.skew);
          setError("");
        }
      } catch (e) {
        if (!silent) setError(e?.message || "Couldn't load this booking.");
      } finally {
        if (!silent) setLoading(false);
        setLoaded(true);
      }
    },
    [expire]
  );

  useEffect(() => {
    if (!getToken()) {
      router.replace("/therapist/login");
      return;
    }
    load();
  }, [load, router]);

  const s = useMemo(() => rows.find((r) => r.key === targetKey || String(r.id) === targetKey || r.reference === targetKey) || null, [rows, targetKey]);
  const phase = s ? phaseOf(s, now) : null;
  const refresh = useCallback(() => load(true), [load]);

  // After saving, reload from the server: backend moves "completed" to "pending_approval"
  // (waiting for the patient to approve), so we must not set "completed" locally.
  const saveStatus = useCallback(
    async (row, status, note) => {
      await patchStatus(row, status, note, expire);
      setNotice(
        status === "completed"
          ? "Session marked as completed. Waiting for the patient's approval."
          : status === "no_show"
          ? "Marked as patient no-show."
          : "Session cancelled."
      );
      await load(true);
    },
    [expire, load]
  );

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(id);
  }, [notice]);

  const range = s && s.startMs != null ? `${fmtTime(s.startMs)} - ${fmtTime(s.endMs)}` : "Time not set";
  const live = phase === "live";

  return (
    <div className={`${figtree.className} min-h-screen bg-slate-50/60 antialiased`}>
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button onClick={() => router.push(BACK_URL)} className={softBtn}>
            <Ico d={ICON.back} /> Appointments
          </button>
          <p className="text-base font-extrabold tracking-tight text-slate-900">Booking</p>
          <button onClick={() => load()} disabled={loading} className={softBtn}>
            <Ico d={ICON.refresh} className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        {notice && (
          <div role="status" className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-100">
            <span className="flex items-center gap-2">
              <Ico d={ICON.check} /> {notice}
            </span>
            <button onClick={() => setNotice("")} aria-label="Dismiss" className="rounded-full p-1 hover:bg-emerald-100">
              <Ico d={ICON.close} className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {!loaded && loading ? (
          <div className="animate-pulse space-y-4">
            <div className="h-40 rounded-3xl bg-slate-200/70" />
            <div className="h-96 rounded-3xl bg-slate-200/70" />
          </div>
        ) : error && !s ? (
          <div className="rounded-3xl bg-white p-8 text-center ring-1 ring-slate-200/70">
            <p className="font-bold text-slate-900">We couldn&apos;t load this booking</p>
            <p className="mt-1 text-sm text-slate-500">{error}</p>
            <button onClick={() => load()} className={`${primaryBtn} mt-4`}>
              Try again
            </button>
          </div>
        ) : !s ? (
          <div className="rounded-3xl bg-white p-8 text-center ring-1 ring-slate-200/70">
            <p className="font-bold text-slate-900">Booking not found</p>
            <p className="mt-1 text-sm text-slate-500">This booking isn&apos;t in your appointments list.</p>
            <button onClick={() => router.push(BACK_URL)} className={`${softBtn} mt-4`}>
              Back to appointments
            </button>
          </div>
        ) : (
          <>
            {/* banner */}
            <section className="rounded-3xl bg-[#00786f] p-6 text-white sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15 text-lg font-bold ring-1 ring-white/25">{initials(s.patientName)}</span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-100">Booking {s.reference ? `· ${s.reference}` : ""}</p>
                    <h1 className="truncate text-2xl font-extrabold tracking-tight sm:text-3xl">{s.patientName}</h1>
                    <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-emerald-50">
                      <span className="inline-flex items-center gap-2">
                        <Ico d={ICON.calendar} /> {s.date ? fmtDay(s.date) : "Date not set"}
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <Ico d={ICON.clock} /> {range}
                        {s.duration ? <span className="font-medium text-emerald-100">· {s.duration} min</span> : null}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-3">
                  <PhaseChip s={s} phase={phase} now={now} />
                  {!s.inPerson && s.link && (
                    live ? (
                      <a href={s.link} target="_blank" rel="noreferrer" className={`${btnBase} bg-white text-emerald-800 hover:bg-emerald-50`}>
                        <Ico d={ICON.video} /> Join session
                      </a>
                    ) : (
                      <button disabled className={`${btnBase} bg-white/15 text-white ring-1 ring-white/25`}>
                        <Ico d={ICON.lock} /> {phase === "scheduled" && s.startMs != null ? `Join opens at ${fmtTime(s.startMs)}` : "Join closed"}
                      </button>
                    )
                  )}
                </div>
              </div>
            </section>

            {/* dispute banner */}
            {s.status === "disputed" && (
              <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 ring-1 ring-rose-200">
                <Ico d={ICON.alert} /> The patient raised a dispute for this session. Please reply in the dispute chat.
              </div>
            )}

            <div className="grid items-start gap-6 lg:grid-cols-5">
              {/* left: status + details */}
              <div className="space-y-6 lg:col-span-2">
                <section className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/70">
                  <h2 className="mb-3 text-lg font-extrabold tracking-tight text-slate-900">Update status</h2>
                  <StatusPanel key={`${s.key}-${s.status}`} s={s} phase={phase} now={now} onSave={saveStatus} />
                </section>

                <section className="space-y-5 rounded-3xl bg-white p-5 ring-1 ring-slate-200/70">
                  <DetailGroup title="Patient">
                    <DetailRow label="Name" value={s.patientName} />
                    <DetailRow label="Gender" value={s.gender} />
                    <DetailRow label="Age" value={s.age} />
                    <DetailRow label="Phone" value={s.phone ? fmtPhone(s.phone) : ""} copy copyValue={s.phone} />
                    <DetailRow label="Email" value={s.email} copy />
                  </DetailGroup>

                  <DetailGroup title="Session">
                    <DetailRow label="Type" value={s.sessionType ? `${s.sessionType} session` : ""} />
                    <DetailRow label="Mode" value={s.inPerson ? "In person" : s.modeLabel ? `${s.modeLabel} session` : "Video session"} />
                    <DetailRow label="Duration" value={s.duration ? `${s.duration} minutes` : ""} />
                    <DetailRow label="Date" value={s.date ? fmtShortDay(s.date) : ""} />
                  </DetailGroup>

                  <DetailGroup title="Booking">
                    <DetailRow label="Booking ID" value={s.reference} copy mono />
                    <DetailRow label="Booked on" value={fmtStamp(s.bookedAt)} />
                    <DetailRow label="Amount" value={money(s.amount)} />
                    <DetailRow label="Payment" value={s.payment ? nice(s.payment) : ""} />
                  </DetailGroup>

                  {s.patientNote && (
                    <section>
                      <h3 className="mb-2 text-sm font-extrabold text-slate-900">Patient's note</h3>
                      <p className="rounded-2xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-600 ring-1 ring-slate-200/80 [overflow-wrap:anywhere]">{s.patientNote}</p>
                    </section>
                  )}
                </section>
              </div>

              {/* right: chat (session chat, or dispute chat when disputed) */}
              <div className="lg:sticky lg:top-20 lg:col-span-3">
                <TherapistBookingChat booking={s} call={call} refresh={refresh} patientName={s.patientName} />
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}