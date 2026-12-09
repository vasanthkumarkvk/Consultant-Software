"use client";

// src/components/doctors/BookingFlow.js
// The booking popup: loads the therapist, walks through the steps, saves the draft and takes payment.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { getDraft, saveDraft, removeDraft, recallAbout, rememberAbout } from "@/lib/bookingDrafts";
import { payForBooking } from "./payment";
import { loadProfile } from "@/components/layout/DockNav";
import { DETAIL_PATH, BOOKING_SAVE, BOOKING_DRAFT, ICONS, listOf, fileUrl, initials, patientApi } from "./shared";
import { STEPS, SESSION_NOTES, GENDERS, keyOf, money, feeNumber, prettyDate, clock, hhmm, ageAllowed, buildModes, Heading, Choice, Field, inputCls, BookingSkeleton } from "./BookingSteps";
import SlotPicker from "./SlotPicker";

export default function BookingFlow({ t, token, user, onClose, onDone, onAuthExpired }) {
  // therapist details for this booking (GET /patient/therapists/{id})
  const [detail, setDetail] = useState(null);
  // already booked slots from the same response: { "2026-12-06": [{ start_time, end_time }] }
  const [bookedSlots, setBookedSlots] = useState({});
  const [loadingDetail, setLoadingDetail] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);

  // prefill from the logged-in patient (the backend name is "Patient" until they fill it in)
  const defaultName = user?.name && String(user.name).trim().toLowerCase() !== "patient" ? String(user.name).trim() : "";
  const patientPhone = user?.phone ? String(user.phone).replace(/^\+/, "") : "";

  // Draft kept in this browser (it remembers the step and year of birth, which the server doesn't store).
  const [local] = useState(() => {
    const dr = getDraft(user, t.id);
    return dr ? { step: Math.min(Number(dr.step) || 0, STEPS.length - 1), form: dr.form || {} } : null;
  });
  // "About you" from the last booking on this device (has the year of birth the server doesn't keep)
  const [lastAbout] = useState(() => recallAbout(user));
  const blankForm = {
    session: "",
    mode: "",
    date: "",
    slot: "",
    slotStart: "",
    slotEnd: "",
    slotStartLabel: "",
    slotEndLabel: "",
    plan: "",
    name: lastAbout.name || defaultName || "",
    yob: lastAbout.yob || (user?.dob ? String(user.dob).slice(0, 4) : ""),
    email: user?.email || lastAbout.email || "",
    gender: GENDERS.includes(lastAbout.gender)
      ? lastAbout.gender
      : GENDERS.find((g) => g.toLowerCase() === String(user?.gender || "").toLowerCase()) || "",
  };
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(blankForm);
  const [resumed, setResumed] = useState(false); // filled in from a saved draft
  const [syncing, setSyncing] = useState(true); // checking the server for a saved draft
  const [bookingId, setBookingId] = useState(null);
  const [touched, setTouched] = useState(false);
  const [agree, setAgree] = useState(false);
  const [couponOpen, setCouponOpen] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [discount] = useState(0); // TODO(api): set from coupon validation
  const [paying, setPaying] = useState(false);
  const [saving, setSaving] = useState(false); // a booking/save call is in flight
  const [draft, setDraft] = useState(null); // GET /patient/booking/draft?therapist_id= -> data
  const [draftLoading, setDraftLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(""); // calm, non-error messages (e.g. payment window closed)
  const [receipt, setReceipt] = useState(null); // { paymentId, amount } after a successful payment
  const [done, setDone] = useState(false);

  // keep the latest callback without re-running effects when it changes
  const authRef = useRef(onAuthExpired);
  useEffect(() => {
    authRef.current = onAuthExpired;
  }, [onAuthExpired]);
  const startedRef = useRef(false);

  const set = useCallback((k, v) => setForm((f) => ({ ...f, [k]: v })), []);

  // Pre-fill "About you" from a booking/draft response. Only empty fields are filled,
  // so nothing the patient has typed is ever overwritten.
  const fillAboutFrom = useCallback((b) => {
    const name = String(b.patient_name || "").trim();
    const email = String(b.patient_email || "").trim();
    const gender = GENDERS.find((g) => g.toLowerCase() === String(b.patient_gender || "").trim().toLowerCase());
    setForm((f) => ({
      ...f,
      name: f.name || (name && name.toLowerCase() !== "patient" ? name : ""),
      email: f.email || email,
      gender: f.gender || gender || "",
    }));
  }, []);
  const setSlot = useCallback(
    (s) =>
      setForm((f) => ({
        ...f,
        slot: s ? s.label : "",
        slotStart: s ? s.start : "",
        slotEnd: s ? s.end : "",
        slotStartLabel: s ? s.startLabel : "",
        slotEndLabel: s ? s.endLabel : "",
      })),
    []
  );

  // POST /patient/booking/save. Always sends therapist_id plus whatever this step adds.
  // Resolves true when saved, false when it failed (the error is shown in the dialog).
  const save = useCallback(
    async (payload) => {
      setSaving(true);
      setError("");
      try {
        const j = await patientApi(BOOKING_SAVE, { method: "POST", token, body: { therapist_id: t.id, ...payload } });
        if (j?.data?.id) setBookingId(j.data.id);
        // the server sends back the patient's saved name / email / gender: fill any that are still empty
        if (j?.data) fillAboutFrom(j.data);
        if (j?.data && j.data.total_amount != null) setDraft((dr) => ({ ...(dr || {}), ...j.data }));
        return true;
      } catch (e) {
        if (e.auth) authRef.current?.();
        else setError(e.message || "Couldn't save your booking. Please try again.");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [t.id, token, fillAboutFrom]
  );

  // therapist details (+ booked slots, which come next to `data` in the same response)
  useEffect(() => {
    const ctrl = new AbortController();
    patientApi(`${DETAIL_PATH}/${t.id}`, { token, signal: ctrl.signal })
      .then((j) => {
        if (!j.data) throw new Error("Therapist not found.");
        setDetail(j.data);
        setBookedSlots(j.booked_slots || {});
        setLoadError("");
        setLoadingDetail(false);
      })
      .catch((e) => {
        if (e.name === "AbortError") return;
        if (e.auth) {
          authRef.current?.();
          return;
        }
        setLoadError(e.message || "Couldn't load this therapist.");
        setLoadingDetail(false);
      });
    return () => ctrl.abort();
  }, [t.id, token, attempt]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !paying && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, paying]);

  const d = detail ? { ...t, ...detail } : t;
  const photoSrc = fileUrl(d.photo);
  const price = feeNumber(d.session_fee);
  const duration = Number(d.session_duration) || 30;

  const unavailable = !!detail && (detail.status !== "active" || (detail.onboarding_status && detail.onboarding_status !== "approved"));

  // Opening: ask the server for an unpaid draft with this therapist (GET /patient/booking/draft?therapist_id=).
  //   found     -> fill the form from it and jump to where the patient stopped
  //   not found -> create one (POST /patient/booking/save { therapist_id }), and if this
  //                browser has a local draft, send those answers so the server matches
  useEffect(() => {
    if (!detail || unavailable || startedRef.current) return;
    startedRef.current = true;
    (async () => {
      let server = null;
      // GET /patient/profile runs alongside the draft check, so "About you" is ready when shown
      const profileReq = loadProfile();
      try {
        const j = await patientApi(`${BOOKING_DRAFT}?therapist_id=${encodeURIComponent(t.id)}`, { token });
        server = j?.data && (j.data.status || "draft") === "draft" ? j.data : null;
      } catch (e) {
        if (e.auth) return authRef.current?.();
        // couldn't check: carry on as a new booking
      }
      const profile = await profileReq;

      // "About you", most specific first: this booking's draft, then what the patient typed in
      // their last booking, then the saved profile (GET /patient/profile).
      const fromServer = server ? formFromServer(server, detail) : {};
      const merged = {
        ...blankForm,
        ...dropEmpty(aboutFromProfile(profile)),
        ...dropEmpty(aboutFromLast(lastAbout)),
        ...dropEmpty(local?.form || {}),
        ...dropEmpty(fromServer),
      };
      // a saved slot in the past, or one someone else has booked since, can't be used:
      // keep everything else and ask for a new time
      const slotGone =
        (merged.date && merged.date < keyOf(new Date())) ||
        (merged.date && merged.slotStart && isSlotBooked(bookedSlots, merged.date, merged.slotStart, merged.slotEnd));
      if (slotGone) Object.assign(merged, { date: "", slot: "", slotStart: "", slotEnd: "", slotStartLabel: "", slotEndLabel: "", plan: "" });

      if (server) {
        setBookingId(server.id);
        setDraft(server);
        fillAboutFrom(server);
      } else {
        const ok = await save({});
        if (ok && local) {
          const f = merged;
          if (f.mode && f.session) await save({ mode_of_session: f.mode, plan_type: f.session });
          if (f.date) await save({ booking_date: f.date });
          if (f.slotStartLabel) await save({ start_time: f.slotStartLabel, end_time: f.slotEndLabel });
          if (f.plan) await save({ sessions_count: 1, session_type: String(f.mode || "").toLowerCase() || undefined });
          if (f.name && f.email && f.gender)
            await save({ patient_name: f.name.trim(), patient_email: f.email.trim(), ...(patientPhone ? { patient_phone: patientPhone } : {}), patient_gender: f.gender });
        }
      }

      setForm(merged);
      if (server || local) {
        // details filled from the profile aren't on this booking yet: stop at "About you" so the
        // patient can check them, and Continue saves them with the booking
        const aboutOnServer = server && server.patient_name && server.patient_email && server.patient_gender;
        const reached = server && !aboutOnServer ? Math.min(stepFor(merged), 4) : stepFor(merged);
        setStep(local ? Math.min(local.step, reached) : reached);
        setResumed(reached > 0);
      }
      setSyncing(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, unavailable]);

  // Review step: reload the server draft so the total is the server's number
  useEffect(() => {
    if (step !== 5 || done || syncing) return;
    let cancelled = false;
    setDraftLoading(true);
    patientApi(`${BOOKING_DRAFT}?therapist_id=${encodeURIComponent(t.id)}`, { token })
      .then((j) => {
        if (cancelled) return;
        setDraft(j.data || null);
        if (j.data?.id) setBookingId(j.data.id);
      })
      .catch((e) => {
        if (cancelled) return;
        if (e.auth) authRef.current?.();
        else setError(e.message || "Couldn't load your booking.");
      })
      .finally(() => !cancelled && setDraftLoading(false));
    return () => {
      cancelled = true;
    };
  }, [step, done, token, syncing, t.id]);

  const sessionTypes = useMemo(
    () => listOf(detail?.session_types).map((s) => ({ id: s, label: `${s} therapy`, note: SESSION_NOTES[s] || "" })),
    [detail]
  );
  const modes = useMemo(() => buildModes(detail?.modes), [detail]);

  const age = form.yob.length === 4 ? new Date().getFullYear() - Number(form.yob) : null;
  const yobValid = age !== null && age >= 5 && age <= 110;
  const errors = {
    name: form.name.trim().length < 2 ? "Enter your full name" : "",
    yob: !yobValid ? "Enter a valid 4-digit year" : !ageAllowed(age, d.age_groups) ? `This therapist sees ages ${listOf(d.age_groups).join(", ")}` : "",
    email: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) ? "Enter a valid email address" : "",
    gender: !form.gender ? "Choose one option" : "",
  };
  const aboutValid = !errors.name && !errors.yob && !errors.email && !errors.gender;

  // a slot that was picked earlier but is booked now: quietly un-select it (no message),
  // the slot picker shows it greyed out and marked "Booked"
  const slotBooked = !!form.date && !!form.slotStart && isSlotBooked(bookedSlots, form.date, form.slotStart, form.slotEnd);
  useEffect(() => {
    if (slotBooked) setSlot(null);
  }, [slotBooked, setSlot]);

  const canNext = [!!form.session, !!form.mode, !!form.date && !!form.slot && !slotBooked, !!form.plan, aboutValid, agree][step] ?? false;

  // the server draft knows the real amount; fall back to the therapist's fee until it loads
  const draftAmount = draft && draft.total_amount != null && draft.total_amount !== "" ? feeNumber(draft.total_amount) : null;
  const total = Math.max((draftAmount ?? price) - discount, 0);

  const goNext = async () => {
    if (step === 4) setTouched(true);
    if (!canNext || saving) return;

    // date, then start/end time ("10:00 AM")
    if (step === 2) {
      const dateSaved = await save({ booking_date: form.date });
      if (!dateSaved) return;
      const timeSaved = await save({ start_time: form.slotStartLabel, end_time: form.slotEndLabel });
      if (!timeSaved) return;
    }

    // patient details
    if (step === 4) {
      const saved = await save({
        patient_name: form.name.trim(),
        patient_email: form.email.trim(),
        ...(patientPhone ? { patient_phone: patientPhone } : {}),
        patient_gender: form.gender,
      });
      if (!saved) return;
      rememberAbout(user, { name: form.name.trim(), email: form.email.trim(), gender: form.gender, yob: form.yob });
    }

    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const goBack = () => {
    setError("");
    setNotice("");
    if (step === 0) onClose();
    else setStep((s) => s - 1);
  };

  // session type moves on by itself after a short beat
  const pick = (k, v) => {
    set(k, v);
    setError("");
    setTimeout(() => setStep((s) => s + 1), 220);
  };

  // mode + plan type ("Individual") are saved together, then move on
  const pickMode = async (v) => {
    if (saving) return;
    set("mode", v);
    const saved = await save({ mode_of_session: v, plan_type: form.session });
    if (saved) setStep((s) => s + 1);
  };

  // plan: one session (sessions_count drives total_amount on the server)
  const pickPlan = async (v) => {
    if (saving) return;
    set("plan", v);
    const saved = await save({ sessions_count: 1, session_type: String(form.mode || "").toLowerCase() || undefined });
    if (saved) setStep((s) => s + 1);
  };

  // Pay with Razorpay. The booking is confirmed only after the server verifies the payment.
  const pay = async () => {
    if (!agree || paying || draftLoading || syncing) return;
    setPaying(true);
    setError("");
    setNotice("");
    try {
      let id = bookingId;
      if (!id) {
        const j = await patientApi(`${BOOKING_DRAFT}?therapist_id=${encodeURIComponent(t.id)}`, { token });
        id = j?.data?.id;
      }
      if (!id) throw new Error("We couldn't find this booking. Go back one step and continue again.");

      const { booking, paymentId } = await payForBooking({
        token,
        bookingId: id,
        brand: "MediCore",
        description: `${form.session || "Therapy"} session with ${d.name}`,
        prefill: { name: form.name.trim(), email: form.email.trim(), contact: patientPhone ? `+${patientPhone}` : undefined },
      });

      setReceipt({ paymentId: booking?.payment_id || paymentId, amount: booking?.paid_amount ?? total });
      setDone(true);
      removeDraft(user, t.id); // paid -> no longer a draft
      onDone?.(booking);
    } catch (e) {
      if (e.auth) authRef.current?.();
      else if (e.cancelled) setNotice("Payment window closed. Your booking is saved, so you can pay whenever you're ready.");
      else setError(e.message || "The payment didn't go through. Please try again.");
    } finally {
      setPaying(false);
    }
  };

  const modeLabel = modes.find((m) => m.id === form.mode)?.label;
  const sessionLabel = sessionTypes.find((s) => s.id === form.session)?.label;
  const ready = !loadingDetail && !loadError && !unavailable && !syncing;

  // Keep a copy of this booking in the browser until it is paid (for Activities and the year of birth).
  useEffect(() => {
    if (done || !ready) return;
    if (step === 0 && !form.session) return; // nothing filled in yet
    saveDraft(user, detail ? { ...t, ...detail } : t, { step, form });
  }, [step, form, done, ready, user, t, detail]);

  const startOver = () => {
    removeDraft(user, t.id);
    setResumed(false);
    setForm(blankForm);
    setStep(0);
    setAgree(false);
    setError("");
    setNotice("");
  };

  const summary = [
    ["Session", sessionLabel],
    ["Mode", modeLabel],
    ["Date", form.date && prettyDate(form.date)],
    ["Time", form.slot],
  ].filter(([, v]) => v);

  return (
    <div className="bk-fade fixed inset-0 z-[120] flex items-stretch justify-center bg-slate-900/60 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Book a session with ${d.name}`}
        onClick={(e) => e.stopPropagation()}
        className="bk-pop relative flex h-full w-full max-w-5xl flex-col overflow-hidden bg-white shadow-2xl sm:h-[min(680px,92vh)] sm:rounded-[28px] md:flex-row"
      >
        {/* left rail */}
        <aside className="hidden w-[300px] shrink-0 flex-col justify-between bg-slate-900 p-8 text-white md:flex">
          <div>
            <div className="flex items-center gap-3">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl bg-primary-light ring-2 ring-white/20">
                {photoSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoSrc} alt={d.name} className="h-full w-full object-cover object-top" />
                ) : (
                  <span className="grid h-full w-full place-items-center text-lg font-semibold text-slate-900/80">{initials(d.name)}</span>
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-semibold capitalize leading-tight">{d.name}</p>
                <p className="mt-0.5 truncate text-[14px] text-white/60">{d.specialty || "Therapist"}</p>
              </div>
            </div>

            <ol className="mt-10 space-y-1">
              {STEPS.map((s, i) => {
                const state = i < step || done ? "done" : i === step ? "now" : "todo";
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      disabled={i >= step || done}
                      onClick={() => setStep(i)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition ${
                        state === "now" ? "bg-white/10 text-white" : state === "done" ? "text-white/80 hover:bg-white/5" : "text-white/35"
                      }`}
                    >
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold ${
                          state === "done" ? "bg-primary text-slate-900" : state === "now" ? "bg-white text-slate-900" : "ring-1 ring-white/25"
                        }`}
                      >
                        {state === "done" ? <Icon d={ICONS.check} className="h-3 w-3" /> : i + 1}
                      </span>
                      {s.label}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <div>
            {summary.length > 0 && (
              <dl className="mb-5 space-y-1.5 border-t border-white/10 pt-5 text-[14px]">
                {summary.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="text-white/50">{k}</dt>
                    <dd className="text-right font-medium tabular-nums text-white/90">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="flex items-baseline justify-between">
              <span className="text-[14px] text-white/50">Session fee</span>
              <span className="text-xl font-semibold tabular-nums">{money(price)}</span>
            </div>
          </div>
        </aside>

        {/* right: content */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* top bar */}
          <div className="flex items-center justify-between px-5 pb-2 pt-5 sm:px-8 sm:pt-7">
            <button
              type="button"
              onClick={goBack}
              aria-label="Back"
              className={`grid h-10 w-10 place-items-center rounded-full text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 ${done ? "invisible" : ""}`}
            >
              <Icon d={ICONS.back} className="h-4 w-4" />
            </button>
            <p className="text-xs font-medium text-slate-400 md:hidden">
              Step {Math.min(step + 1, STEPS.length)} of {STEPS.length}
            </p>
            <button type="button" onClick={onClose} disabled={paying} aria-label="Close" className="grid h-10 w-10 disabled:opacity-40 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900">
              <Icon d={ICONS.close} className="h-4 w-4" />
            </button>
          </div>

          {/* progress */}
          <div className="mx-5 mt-2 h-1 overflow-hidden rounded-full bg-slate-100 sm:mx-8">
            <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${done ? 100 : ready ? ((step + 1) / STEPS.length) * 100 : 0}%` }} />
          </div>

          {/* resumed draft / "not ready to pay" note */}
          {ready && !done && (resumed || step === 5) && (
            <div className="mx-5 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-primary-light px-4 py-2.5 text-sm text-slate-900 sm:mx-8">
              <span className="min-w-0 flex-1">
                {resumed
                  ? "You're continuing a booking you saved earlier. Your answers are filled in."
                  : "Not ready to pay yet? Close this window. Your booking stays saved under Activities."}
              </span>
              {resumed && (
                <button type="button" onClick={startOver} className="font-semibold text-primary-dark underline-offset-2 hover:underline">
                  Start over
                </button>
              )}
            </div>
          )}

          {notice && ready && !done && (
            <div role="status" className="mx-5 mt-3 rounded-xl bg-slate-100 px-4 py-2.5 text-sm text-slate-700 sm:mx-8">
              {notice}
            </div>
          )}

          {/* errors from the booking API (save / draft / pay) */}
          {error && ready && !done && (
            <div role="alert" className="mx-5 mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700 sm:mx-8">
              <Icon d={ICONS.alert} className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1">{error}</span>
            </div>
          )}

          {/* step body */}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-8 sm:px-8">
            {loadingDetail || (syncing && !loadError && !unavailable) ? (
              <BookingSkeleton />
            ) : loadError ? (
              <div className="mx-auto max-w-md py-10 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-rose-50 text-rose-500">
                  <Icon d={ICONS.alert} className="h-5 w-5" />
                </span>
                <p className="mt-3 text-base font-semibold text-slate-900">{loadError}</p>
                <button type="button" onClick={() => setAttempt((n) => n + 1)} className="mt-4 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary hover:text-slate-900">
                  Try again
                </button>
              </div>
            ) : unavailable ? (
              <div className="mx-auto max-w-md py-10 text-center">
                <p className="text-lg font-semibold text-slate-900">Not taking bookings right now</p>
                <p className="mt-1 text-sm text-slate-500">Please pick another therapist or check back later.</p>
                <button type="button" onClick={onClose} className="mt-5 rounded-full bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-primary hover:text-slate-900">
                  Back to therapists
                </button>
              </div>
            ) : (
              <div key={done ? "done" : step} className="bk-step mx-auto max-w-xl md:mx-0 md:max-w-none">
                {done ? (
                  <div className="mx-auto max-w-md py-10 text-center">
                    <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-primary-light text-primary-dark">
                      <Icon d={ICONS.check} className="h-7 w-7" />
                    </span>
                    <h2 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">Session booked</h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-500">
                      {prettyDate(form.date)}, {form.slot}, with <span className="capitalize">{d.name}</span>. We&apos;ll send the details to {form.email}.
                    </p>
                    {receipt && (
                      <dl className="mx-auto mt-5 max-w-xs space-y-1.5 rounded-2xl bg-slate-50 p-4 text-left text-sm ring-1 ring-slate-200/70">
                        <div className="flex justify-between gap-3">
                          <dt className="text-slate-500">Paid</dt>
                          <dd className="font-semibold tabular-nums text-slate-900">{money(feeNumber(receipt.amount))}</dd>
                        </div>
                        {receipt.paymentId && (
                          <div className="flex justify-between gap-3">
                            <dt className="text-slate-500">Payment ID</dt>
                            <dd className="truncate font-medium tabular-nums text-slate-700">{receipt.paymentId}</dd>
                          </div>
                        )}
                      </dl>
                    )}
                    <div className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
                      <a href="/activities" className="rounded-full px-6 py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50">
                        See my activities
                      </a>
                      <button type="button" onClick={onClose} className="rounded-full bg-slate-900 px-7 py-3 text-sm font-semibold text-white transition hover:bg-primary hover:text-slate-900">
                        Done
                      </button>
                    </div>
                  </div>
                ) : step === 0 ? (
                  <div className="max-w-xl">
                    <Heading title="What kind of session are you looking for?" />
                    <div className="space-y-3">
                      {sessionTypes.length === 0 && <p className="text-sm text-slate-500">This therapist hasn&apos;t listed session types yet.</p>}
                      {sessionTypes.map((s) => (
                        <Choice key={s.id} label={s.label} note={s.note} icon={ICONS.user} selected={form.session === s.id} onClick={() => pick("session", s.id)} />
                      ))}
                    </div>
                  </div>
                ) : step === 1 ? (
                  <div className="max-w-xl">
                    <Heading title="How would you like to meet?" />
                    <div className="space-y-3">
                      {modes.length === 0 && <p className="text-sm text-slate-500">No meeting modes available.</p>}
                      {modes.map((m) => (
                        <Choice key={m.id} label={m.label} note={m.note} icon={m.icon} selected={form.mode === m.id} onClick={() => pickMode(m.id)} />
                      ))}
                    </div>
                  </div>
                ) : step === 2 ? (
                  <div>
                    <Heading title={`When would you like to meet ${String(d.name).split(" ").slice(0, 2).join(" ")}?`} hint={`${duration}-minute sessions. Times are in IST.`} />
                    <SlotPicker
                      days={listOf(d.available_days)}
                      timeSlots={d.time_slots}
                      duration={duration}
                      date={form.date}
                      slot={form.slot}
                      bookedSlots={bookedSlots}
                      onDate={(v) => set("date", v)}
                      onSlot={setSlot}
                    />
                  </div>
                ) : step === 3 ? (
                  <div className="max-w-xl">
                    <Heading title="Select a session plan" hint={`${sessionLabel || "Session"} · ${duration} min`} />
                    {/* TODO(api): render packages (bundles of sessions) if the backend adds them */}
                    <button
                      type="button"
                      onClick={() => pickPlan("single")}
                      aria-pressed={form.plan === "single"}
                      className={`flex w-full items-center justify-between rounded-2xl px-5 py-5 text-left ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        form.plan === "single" ? "bg-primary-light/70 ring-2 ring-primary" : "bg-white ring-slate-200 hover:bg-slate-50 hover:ring-slate-300"
                      }`}
                    >
                      <span>
                        <span className="block text-[16px] font-semibold text-slate-900">Single session</span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-[14px] text-slate-500">
                          <Icon d={ICONS.clock} className="h-3.5 w-3.5" /> {duration} minutes
                        </span>
                      </span>
                      <span className="text-2xl font-semibold tabular-nums tracking-tight text-slate-900">{money(price)}</span>
                    </button>
                  </div>
                ) : step === 4 ? (
                  <div className="max-w-xl">
                    <Heading title="Tell us about yourself" hint="Only your therapist will see this." />
                    <div className="space-y-5">
                      <Field label="Name" error={touched && errors.name}>
                        <input value={form.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" placeholder="Your full name" className={inputCls} />
                      </Field>
                      <div className="grid gap-5 sm:grid-cols-2">
                        <Field label="Year of birth" error={(touched || (yobValid && errors.yob)) && errors.yob}>
                          <div className="relative">
                            <input
                              value={form.yob}
                              onChange={(e) => set("yob", e.target.value.replace(/\D/g, "").slice(0, 4))}
                              inputMode="numeric"
                              placeholder="YYYY"
                              className={`${inputCls} pr-28`}
                            />
                            {yobValid && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-slate-400">{age} years old</span>}
                          </div>
                        </Field>
                        <Field label="Email" error={touched && errors.email}>
                          <input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" placeholder="you@example.com" className={inputCls} />
                        </Field>
                      </div>
                      <div>
                        <span className="mb-1.5 block text-[14px] font-medium text-slate-700">Gender</span>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4" role="radiogroup" aria-label="Gender">
                          {GENDERS.map((g) => (
                            <button
                              key={g}
                              type="button"
                              role="radio"
                              aria-checked={form.gender === g}
                              onClick={() => set("gender", g)}
                              className={`rounded-xl px-3 py-3 text-sm font-medium ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                                form.gender === g ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-400"
                              }`}
                            >
                              {g}
                            </button>
                          ))}
                        </div>
                        {touched && errors.gender && <span className="mt-1.5 block text-xs text-rose-600">{errors.gender}</span>}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid max-w-3xl gap-8 lg:grid-cols-2">
                    <div>
                      <Heading title="Almost there. Review and confirm." />
                      <div className="space-y-2 text-[16px]">
                        <div className="flex justify-between">
                          <span className="text-slate-600">Single session</span>
                          <span className="font-semibold tabular-nums text-slate-900">{draftLoading ? "…" : money(draftAmount ?? price)}</span>
                        </div>
                        {discount > 0 && (
                          <div className="flex justify-between text-primary-dark">
                            <span>Coupon</span>
                            <span className="font-semibold tabular-nums">−{money(discount)}</span>
                          </div>
                        )}
                      </div>

                      {couponOpen ? (
                        <div className="mt-3 flex gap-2">
                          <input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Coupon code" className={`${inputCls} py-2.5`} />
                          {/* TODO(api): validate coupon and set discount */}
                          <button type="button" className="rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-200">
                            Apply
                          </button>
                        </div>
                      ) : (
                        <button type="button" onClick={() => setCouponOpen(true)} className="mt-3 text-sm font-semibold text-primary-dark hover:underline">
                          Add coupon
                        </button>
                      )}

                      <div className="mt-5 flex items-baseline justify-between border-t border-slate-200 pt-4">
                        <span className="text-sm font-medium text-slate-600">Total</span>
                        <span className="text-2xl font-semibold tabular-nums tracking-tight text-slate-900">{draftLoading ? "…" : money(total)}</span>
                      </div>

                      <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl bg-slate-50 p-4 text-[14px] leading-relaxed text-slate-600">
                        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="peer sr-only" />
                        <span
                          className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-1 ${
                            agree ? "border-primary bg-primary text-slate-900" : "border-slate-300 bg-white"
                          }`}
                        >
                          {agree && <Icon d={ICONS.check} className="h-3 w-3" />}
                        </span>
                        <span>
                          I agree to the <a href="/terms" className="font-medium text-slate-900 underline">Terms &amp; Conditions</a>,{" "}
                          <a href="/consent" className="font-medium text-slate-900 underline">Consent to Therapy</a> and{" "}
                          <a href="/refund-policy" className="font-medium text-slate-900 underline">Refund Policy</a>.
                        </span>
                      </label>
                    </div>

                    {/* ticket */}
                    <div className="self-start rounded-3xl bg-slate-50 p-5 ring-1 ring-slate-200/80">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-primary-light">
                          {photoSrc ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={photoSrc} alt="" className="h-full w-full object-cover object-top" />
                          ) : (
                            <span className="grid h-full w-full place-items-center text-sm font-semibold text-slate-900/80">{initials(d.name)}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[16px] font-semibold capitalize text-slate-900">{d.name}</p>
                          <p className="truncate text-[14px] text-slate-500">{d.specialty || "Therapist"}</p>
                        </div>
                      </div>
                      <dl className="mt-4 divide-y divide-slate-200/80 text-sm">
                        {[
                          ["Session", sessionLabel, 0],
                          ["Mode", modeLabel, 1],
                          ["Date", prettyDate(form.date), 2],
                          ["Time", form.slot, 2],
                        ].map(([k, v, target]) => (
                          <div key={k} className="flex items-center justify-between gap-3 py-3">
                            <dt className="text-slate-500">{k}</dt>
                            <dd className="flex items-center gap-2 font-medium tabular-nums text-slate-900">
                              {v}
                              <button type="button" onClick={() => setStep(target)} aria-label={`Change ${k.toLowerCase()}`} className="text-slate-400 transition hover:text-primary-dark">
                                <Icon d={ICONS.edit} className="h-3.5 w-3.5" />
                              </button>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* footer action */}
          {ready && !done && (step === 2 || step === 4 || step === 5) && (
            <div className="border-t border-slate-100 bg-white px-5 py-4 sm:px-8">
              <div className="flex items-center justify-between gap-4">
                <p className="hidden items-center gap-1.5 text-xs text-slate-400 sm:flex">
                  <Icon d={ICONS.lock} className="h-3.5 w-3.5" />
                  {step === 5 ? "Secure payment by Razorpay: UPI, cards, net banking, wallets" : "Private and confidential"}
                </p>
                <button
                  type="button"
                  onClick={step === 5 ? pay : goNext}
                  disabled={(step !== 4 && !canNext) || paying || saving || (step === 5 && (draftLoading || syncing))}
                  className="ml-auto rounded-full bg-slate-900 px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-primary hover:text-slate-900 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:hover:bg-slate-200"
                >
                  {step === 5 ? (paying ? "Opening payment…" : `Pay ${money(total)}`) : saving ? "Saving…" : "Continue"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Server draft -> form                                                   */
/* ---------------------------------------------------------------------- */

const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
const dropEmpty = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v != null));

// "19:00:00" or "07:00 PM" -> minutes from midnight
function minutesOf(v) {
  const s = String(v || "").trim();
  let m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m) return +m[1] * 60 + +m[2];
  m = s.match(/^(\d{1,2}):(\d{2})\s*([AP]M)$/i);
  if (m) return ((+m[1] % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + +m[2];
  return null;
}

// true if [start, end) overlaps any booked slot on that date
// booked = { "2026-12-06": [{ start_time: "17:00", end_time: "18:00" }] }
function isSlotBooked(booked, date, start, end) {
  const list = booked?.[date];
  if (!list?.length) return false;
  const s = minutesOf(start);
  const e = minutesOf(end);
  if (s == null || e == null) return false;
  return list.some((b) => {
    const bs = minutesOf(b.start_time);
    const be = minutesOf(b.end_time);
    return bs != null && be != null && s < be && e > bs;
  });
}

// GET /patient/booking/draft -> the fields the steps use
function formFromServer(b, detail) {
  const out = {};
  const session = listOf(detail?.session_types).find((x) => same(x, b.plan_type));
  if (session) out.session = session;
  const mode = buildModes(detail?.modes).find((m) => same(m.id, b.mode_of_session));
  if (mode) out.mode = mode.id;
  if (b.booking_date) {
    const s = String(b.booking_date);
    out.date = /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : keyOf(new Date(s)); // UTC timestamp -> local (IST) date
  }
  const start = minutesOf(b.start_time);
  const end = minutesOf(b.end_time);
  if (start != null && end != null) {
    Object.assign(out, {
      slot: `${clock(start)} – ${clock(end)}`,
      slotStart: hhmm(start),
      slotEnd: hhmm(end),
      slotStartLabel: clock(start),
      slotEndLabel: clock(end),
    });
  }
  if (out.date && out.slot && Number(b.sessions_count) >= 1) out.plan = "single";
  if (b.patient_name && !same(b.patient_name, "patient")) out.name = b.patient_name;
  if (b.patient_email) out.email = b.patient_email;
  const gender = GENDERS.find((g) => same(g, b.patient_gender));
  if (gender) out.gender = gender;
  return out;
}

// the first step that still needs an answer
function stepFor(f) {
  if (!f.session) return 0;
  if (!f.mode) return 1;
  if (!f.date || !f.slot) return 2;
  if (!f.plan) return 3;
  if (!f.name || !f.email || !f.gender || String(f.yob || "").length !== 4) return 4;
  return 5;
}

// Saved profile -> "About you" fields. Year of birth comes from dob ("1995-04-12" -> "1995").
function aboutFromProfile(p) {
  if (!p) return {};
  const name = String(p.name || "").trim();
  const yob = String(p.dob || "").slice(0, 4);
  return {
    name: name && name.toLowerCase() !== "patient" ? name : "",
    email: String(p.email || "").trim(),
    gender: GENDERS.find((g) => g.toLowerCase() === String(p.gender || "").trim().toLowerCase()) || "",
    yob: /^\d{4}$/.test(yob) ? yob : "",
  };
}

// What the patient typed in their last booking on this device
function aboutFromLast(a) {
  if (!a) return {};
  return {
    name: String(a.name || "").trim(),
    email: String(a.email || "").trim(),
    gender: GENDERS.includes(a.gender) ? a.gender : "",
    yob: /^\d{4}$/.test(String(a.yob || "")) ? String(a.yob) : "",
  };
}