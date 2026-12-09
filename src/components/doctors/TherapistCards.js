"use client";

// src/components/doctors/TherapistCards.js
// Therapist card, its photo + audio intro, the loading skeleton and the profile popup.

import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { STEP_LABELS } from "@/lib/bookingDrafts";
import { ICONS, WRAP, listOf, fileUrl, toneFor, initials, fee, hours, splitList } from "./shared";

// Only one intro plays at a time.
let currentAudio = null;

/* ---------------------------------------------------------------------- */
/* Photo                                                                  */
/* ---------------------------------------------------------------------- */

export function Photo({ t, textSize = "text-3xl", className = "" }) {
  const src = fileUrl(t.photo);
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={t.name} onError={() => setFailed(true)} className={`h-full w-full object-cover object-top ${className}`} />;
  }
  return (
    <div className={`grid h-full w-full place-items-center font-semibold tracking-tight text-slate-800/80 ${textSize} ${toneFor(t.id).avatar}`}>
      {initials(t.name)}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Audio intro with waveform                                              */
/* ---------------------------------------------------------------------- */

export function IntroPlayer({ id, src }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const bars = useMemo(() => {
    const seed = Math.abs(Number(id) || 7);
    return Array.from({ length: 30 }, (_, i) => 5 + ((seed * 37 + i * 53 + (i % 4) * 11) % 15));
  }, [id]);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      if (currentAudio && currentAudio !== a) currentAudio.pause();
      currentAudio = a;
      a.play().catch(() => {});
    } else {
      a.pause();
    }
  };

  const seek = (e) => {
    const a = audioRef.current;
    if (!a || !a.duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * a.duration;
  };

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-100">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause introduction" : "Play introduction"}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-900 text-white transition hover:bg-primary hover:text-slate-900"
      >
        <Icon d={playing ? ICONS.pause : ICONS.play} className="h-3 w-3" />
      </button>
      <div onClick={seek} className="flex h-7 flex-1 cursor-pointer items-center gap-[2px]" role="presentation">
        {bars.map((h, i) => (
          <span
            key={i}
            style={{ height: h + 4 }}
            className={`w-[3px] rounded-full transition-colors ${i / bars.length < progress ? "bg-primary" : "bg-slate-300"}`}
          />
        ))}
      </div>
      <span className="shrink-0 text-[12px] font-medium text-slate-500">Intro</span>
      <audio
        ref={audioRef}
        src={src}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          setProgress(a.duration ? a.currentTime / a.duration : 0);
        }}
      />
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Therapist card                                                         */
/* ---------------------------------------------------------------------- */

// Fit as many issue chips as roughly fit one line (whole words, never cut off); the rest go to "+N more".
function fitChips(items, budget = 24) {
  const out = [];
  let used = 0;
  for (const x of items) {
    const cost = String(x).length + 3;
    if (out.length && used + cost > budget) break;
    out.push(x);
    used += cost;
  }
  return out;
}

// `draft`: the patient's unfinished booking with this doctor (from src/lib/bookingDrafts.js), or undefined.
export function TherapistCard({ t, booked, draft, onProfile, onBook }) {
  const tone = toneFor(t.id);
  const audio = fileUrl(t.audio_intro);
  const langs = listOf(t.languages);
  const issues = splitList(t.issues);
  const shown = fitChips(issues);
  const more = issues.length - shown.length;

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-3xl bg-white transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_50px_-26px_rgba(15,40,50,0.45)] ${
        draft ? "ring-2 ring-amber-300" : "ring-1 ring-slate-200/80"
      }`}
    >
      {draft && (
        <div className="flex items-center gap-2 bg-amber-50 px-5 py-2 text-xs font-semibold text-amber-800">
          <Icon d={ICONS.edit} className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Saved at {STEP_LABELS[draft.step] || "the first step"}</span>
        </div>
      )}

      {/* who */}
      <div className={`flex items-center gap-4 px-5 py-5 ${tone.bg}`}>
        <button
          type="button"
          onClick={() => onProfile(t)}
          aria-label={`View ${t.name}'s profile`}
          className="h-[76px] w-[76px] shrink-0 overflow-hidden rounded-2xl shadow-sm ring-4 ring-white/70 transition group-hover:scale-[1.03]"
        >
          <Photo t={t} textSize="text-2xl" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/75 px-2 py-0.5 text-[11.5px] font-semibold text-slate-700">
              <Icon d={ICONS.check} className="h-3 w-3 text-primary-dark" />
              Verified
            </span>
            {draft && <span className="inline-flex items-center rounded-full bg-amber-400 px-2 py-0.5 text-[11.5px] font-bold text-amber-950">Draft</span>}
          </div>
          <h3 className="truncate text-[18px] font-semibold capitalize leading-tight tracking-tight text-slate-900" title={t.name}>
            {t.name}
          </h3>
          <p className="mt-0.5 truncate text-[14px] text-slate-700/80" title={t.specialty || ""}>
            {t.specialty || "Therapist"}
          </p>
        </div>
      </div>

      {/* details */}
      <div className="flex flex-1 flex-col gap-4 p-5">
        {/* helps with: one row on every card, so all cards line up */}
        <div className="flex h-8 items-center gap-1.5 overflow-hidden">
          {shown.length ? (
            <>
              {shown.map((x) => (
                <span key={x} title={x} className="min-w-0 truncate whitespace-nowrap rounded-full bg-primary-light px-3 py-1 text-xs font-medium text-primary-dark">
                  {x}
                </span>
              ))}
              {more > 0 && (
                <button type="button" onClick={() => onProfile(t)} className="shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold text-primary-dark hover:underline">
                  +{more} more
                </button>
              )}
            </>
          ) : (
            <span className="text-xs text-slate-400">General therapy</span>
          )}
        </div>

        {audio ? (
          <IntroPlayer id={t.id} src={audio} />
        ) : (
          <div className="rounded-2xl bg-slate-50 px-3 py-3 text-center text-xs text-slate-400 ring-1 ring-slate-100">Intro not available</div>
        )}

        <dl className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <dt className="text-[12px] text-slate-500">Therapy hrs</dt>
            <dd className="text-sm font-semibold tabular-nums text-slate-900">{hours(t.therapy_hours) || "—"}</dd>
          </div>
          <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2.5" title={langs.join(", ")}>
            <dt className="text-[12px] text-slate-500">{langs.length > 1 ? "Languages" : "Language"}</dt>
            <dd className="truncate text-sm font-semibold text-slate-900">
              {langs.length ? langs[0] : "—"}
              {langs.length > 1 && <span className="font-medium text-slate-500"> +{langs.length - 1}</span>}
            </dd>
          </div>
        </dl>

        {/* price + profile, then one full-width action (same layout on every card) */}
        <div className="mt-auto border-t border-slate-100 pt-4">
          <div className="flex items-end justify-between gap-3">
            <div className="leading-tight">
              <p className="text-xl font-semibold tabular-nums tracking-tight text-slate-900">{fee(t.session_fee)}</p>
              <p className="text-xs text-slate-400">per session</p>
            </div>
            <button
              type="button"
              onClick={() => onProfile(t)}
              className="shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 transition hover:bg-slate-900 hover:text-white hover:ring-slate-900"
            >
              View profile
            </button>
          </div>
          {draft ? (
            <button
              type="button"
              onClick={() => onBook(t)}
              className="mt-3 w-full whitespace-nowrap rounded-full bg-primary px-5 py-3 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white"
            >
              Continue appointment
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onBook(t)}
              disabled={booked}
              className={`mt-3 w-full whitespace-nowrap rounded-full px-5 py-3 text-sm font-semibold transition ${
                booked ? "bg-primary-light text-primary-dark" : "bg-slate-900 text-white hover:bg-primary hover:text-slate-900"
              }`}
            >
              {booked ? "Booked" : "Book now"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function CardSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200/80">
      <div className="flex items-center gap-4 bg-slate-100 px-5 py-5">
        <div className="h-[76px] w-[76px] shrink-0 rounded-2xl bg-white/70" />
        <div className="flex-1 space-y-2.5">
          <div className="h-4 w-16 rounded-full bg-white/70" />
          <div className="h-4 w-32 rounded bg-white/70" />
          <div className="h-3 w-24 rounded bg-white/70" />
        </div>
      </div>
      <div className="space-y-4 p-5">
        <div className="h-8 w-3/4 rounded-full bg-slate-100" />
        <div className="h-12 w-full rounded-2xl bg-slate-100" />
        <div className="grid grid-cols-2 gap-2">
          <div className="h-14 rounded-xl bg-slate-100" />
          <div className="h-14 rounded-xl bg-slate-100" />
        </div>
        <div className="border-t border-slate-100 pt-4">
          <div className="flex items-end justify-between">
            <div className="h-9 w-20 rounded bg-slate-100" />
            <div className="h-9 w-28 rounded-full bg-slate-100" />
          </div>
          <div className="mt-3 h-11 w-full rounded-full bg-slate-100" />
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Profile side sheet                                                     */
/* ---------------------------------------------------------------------- */

const SLOT_HINT = { morning: "Before noon", afternoon: "12 PM to 5 PM", evening: "After 5 PM", night: "After 8 PM" };

function SheetSection({ title, children }) {
  return (
    <section className="border-t border-slate-100 pt-6">
      <h4 className="text-base font-semibold text-slate-900">{title}</h4>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function ChipList({ items, tone = "slate" }) {
  const cls = tone === "teal" ? "bg-primary-light text-primary-dark ring-primary/20" : "bg-slate-50 text-slate-700 ring-slate-200";
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((x, i) => (
        <span key={`${x}-${i}`} className={`max-w-full rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ${cls} ${WRAP}`}>
          {x}
        </span>
      ))}
    </div>
  );
}

function Fact({ label, value, sub }) {
  if (!value) return null;
  return (
    <div className="min-w-0 rounded-2xl bg-white/80 px-4 py-3 ring-1 ring-white">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-0.5 text-base font-semibold leading-snug text-slate-900 ${WRAP}`}>
        {value}
      </p>
      {sub && <p className="truncate text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

// Opens from the right: everything about one therapist, with Book a session pinned at the bottom.
export function ProfileModal({ t, booked, onClose, onBook }) {
  useEffect(() => {
    if (!t) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [t, onClose]);

  if (!t) return null;
  const audio = fileUrl(t.audio_intro);
  const tone = toneFor(t.id);
  const langs = listOf(t.languages);
  const issues = splitList(t.issues);
  const concerns = listOf(t.concerns);
  const quals = listOf(t.affiliations);
  const modes = listOf(t.modes);
  const types = listOf(t.session_types);
  const slots = listOf(t.time_slots);
  const ages = listOf(t.age_groups);
  const minutes = Number(t.session_duration) || 0;
  const hasWays = modes.length || types.length || slots.length || ages.length;

  return (
    <div className="modal-fade fixed inset-0 z-[100] flex justify-end bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${t.name} profile`}
        className="side-in flex h-full w-full max-w-[760px] flex-col bg-white shadow-[0_0_60px_-10px_rgba(15,40,50,0.35)] sm:rounded-l-[32px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* top bar */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-6 py-4 sm:px-8">
          <p className="text-sm font-medium text-slate-500">Therapist profile</p>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full text-slate-500 ring-1 ring-slate-200 transition hover:bg-slate-50 hover:text-slate-900">
            <Icon d={ICONS.close} className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* who */}
          <div className={`px-6 pb-6 pt-7 sm:px-8 ${tone.bg}`}>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="h-28 w-28 shrink-0 overflow-hidden rounded-3xl ring-4 ring-white/80 sm:h-32 sm:w-32">
                <Photo t={t} textSize="text-5xl" />
              </div>
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-xs font-semibold text-slate-700">
                  <Icon d={ICONS.shield} className="h-3.5 w-3.5 text-primary-dark" />
                  Verified therapist
                </span>
                <h3 className="mt-2 text-3xl font-semibold capitalize leading-tight tracking-tight text-slate-900 sm:text-4xl">{t.name}</h3>
                <p className="mt-1 text-base text-slate-700/80">{t.specialty || "Therapist"}</p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
              <Fact label="Session fee" value={fee(t.session_fee)} sub={minutes ? `${minutes} min session` : "per session"} />
              <Fact label="Therapy given" value={hours(t.therapy_hours) ? `${hours(t.therapy_hours)}` : ""} sub="hours so far" />
              <Fact label={langs.length > 1 ? "Languages" : "Language"} value={langs.join(", ")} />
              <Fact label="Sessions" value={modes.join(" & ")} sub={types.slice(0, 2).join(", ")} />
            </div>
          </div>

          <div className="space-y-6 px-6 py-7 sm:px-8">
            {audio && (
              <section>
                <h4 className="mb-3 text-base font-semibold text-slate-900">Hear them introduce themselves</h4>
                <IntroPlayer id={t.id} src={audio} />
              </section>
            )}

            {t.about && (
              <SheetSection title="About">
                <p className={`whitespace-pre-line text-base leading-relaxed text-slate-600 ${WRAP}`}>{t.about}</p>
              </SheetSection>
            )}

            {issues.length > 0 && (
              <SheetSection title="Issues they help with">
                <ChipList items={issues} tone="teal" />
              </SheetSection>
            )}

            {concerns.length > 0 && (
              <SheetSection title="What clients often bring">
                <ChipList items={concerns} />
              </SheetSection>
            )}

            {hasWays ? (
              <SheetSection title="How sessions work">
                <dl className="grid gap-3 sm:grid-cols-2">
                  {modes.length > 0 && (
                    <div className="rounded-2xl bg-slate-50 p-4">
                      <dt className="text-sm text-slate-500">Ways to meet</dt>
                      <dd className="mt-2 flex flex-wrap gap-2">
                        {modes.map((m) => (
                          <span key={m} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-medium text-slate-800 ring-1 ring-slate-200">
                            <Icon d={/person/i.test(m) ? ICONS.pin : ICONS.video} className="h-4 w-4 text-primary-dark" />
                            {m}
                          </span>
                        ))}
                      </dd>
                    </div>
                  )}
                  {types.length > 0 && (
                    <div className="rounded-2xl bg-slate-50 p-4">
                      <dt className="text-sm text-slate-500">Session types</dt>
                      <dd className="mt-2 text-base font-semibold text-slate-900">{types.join(", ")}</dd>
                    </div>
                  )}
                  {slots.length > 0 && (
                    <div className="rounded-2xl bg-slate-50 p-4">
                      <dt className="text-sm text-slate-500">Usually available</dt>
                      <dd className="mt-2 space-y-0.5">
                        {slots.map((s) => (
                          <p key={s} className="text-base font-semibold text-slate-900">
                            {s} <span className="text-sm font-normal text-slate-500">{SLOT_HINT[String(s).toLowerCase()] || ""}</span>
                          </p>
                        ))}
                      </dd>
                    </div>
                  )}
                  {ages.length > 0 && (
                    <div className="rounded-2xl bg-slate-50 p-4">
                      <dt className="text-sm text-slate-500">Age groups</dt>
                      <dd className="mt-2 text-base font-semibold text-slate-900">{ages.join(", ")}</dd>
                    </div>
                  )}
                </dl>
              </SheetSection>
            ) : null}

            {quals.length > 0 && (
              <SheetSection title="Qualifications">
                <ChipList items={quals} />
              </SheetSection>
            )}
          </div>
        </div>

        {/* book */}
        <div className="flex items-center justify-between gap-4 border-t border-slate-100 bg-white px-6 py-4 sm:px-8">
          <div className="leading-none">
            <p className="text-2xl font-semibold tabular-nums tracking-tight text-slate-900">{fee(t.session_fee)}</p>
            <p className="mt-1 text-sm text-slate-500">{minutes ? `${minutes} min session` : "per session"}</p>
          </div>
          <button
            type="button"
            onClick={() => onBook(t)}
            disabled={booked}
            className={`shrink-0 whitespace-nowrap rounded-full px-6 py-3.5 text-base font-semibold transition sm:px-7 ${booked ? "bg-primary-light text-primary-dark" : "bg-primary text-slate-900 hover:bg-primary-dark hover:text-white"}`}
          >
            {booked ? "Booked" : "Book a session"}
          </button>
        </div>
      </aside>
    </div>
  );
}