"use client";

import { useState } from "react";

const MOODS = [
  { emoji: "", label: "" },
  { emoji: "😞", label: "Poor" },
  { emoji: "😕", label: "Fair" },
  { emoji: "🙂", label: "Good" },
  { emoji: "😊", label: "Very good" },
  { emoji: "🤩", label: "Excellent" },
];

const POSITIVE_TAGS = ["Great listener", "Helpful advice", "Felt comfortable", "On time", "Clear audio", "Professional"];
const NEGATIVE_TAGS = ["Joined late", "Audio issues", "Felt rushed", "Not helpful", "Unclear advice"];

function StarIcon({ filled, className = "h-9 w-9" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 2.5l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.52l-5.88 3.09 1.12-6.55L2.48 9.42l6.58-.96L12 2.5z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Stars({ value, hover = 0, onPick, onHover, readOnly = false, size = "h-9 w-9" }) {
  return (
    <div className="flex items-center gap-1" onMouseLeave={() => onHover?.(0)}>
      {[1, 2, 3, 4, 5].map((s) => {
        const active = s <= (hover || value);
        const color = active ? "text-amber-400" : "text-slate-300";
        if (readOnly) {
          return (
            <span key={s} className={color}>
              <StarIcon filled={active} className={size} />
            </span>
          );
        }
        return (
          <button
            key={s}
            type="button"
            onClick={() => onPick(s)}
            onMouseEnter={() => onHover?.(s)}
            onFocus={() => onHover?.(s)}
            onBlur={() => onHover?.(0)}
            aria-label={`${s} star${s > 1 ? "s" : ""}`}
            className={`${color} rounded-full p-0.5 transition duration-150 hover:scale-125 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-dark`}
          >
            <StarIcon filled={active} className={size} />
          </button>
        );
      })}
    </div>
  );
}

export function FeedbackSkeleton() {
  return (
    <section className="animate-pulse rounded-3xl border border-slate-200/80 bg-white p-5">
      <div className="flex items-center gap-4">
        <div className="h-12 w-12 rounded-2xl bg-slate-100" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-48 rounded bg-slate-100" />
          <div className="h-3 w-32 rounded bg-slate-100" />
        </div>
      </div>
    </section>
  );
}

export default function FeedbackCard({ therapistName, existingFeedback = null, onSubmit }) {
  const [rating, setRating] = useState(existingFeedback?.rating || 0);
  const [hover, setHover] = useState(0);
  const [tags, setTags] = useState(existingFeedback?.tags || []);
  const [comment, setComment] = useState(existingFeedback?.comment || "");
  const [submitted, setSubmitted] = useState(!!existingFeedback);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const shown = hover || rating;
  const mood = MOODS[shown] || MOODS[0];
  const tagList = rating > 0 && rating <= 2 ? NEGATIVE_TAGS : POSITIVE_TAGS;

  const toggleTag = (t) => setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const pickRating = (s) => {
    // positive <-> negative tag set maaruna, old tags clear
    const wasNeg = rating > 0 && rating <= 2;
    const nowNeg = s <= 2;
    if (rating && wasNeg !== nowNeg) setTags([]);
    setRating(s);
    setError("");
  };

  const handleSubmit = async () => {
    if (!rating) return setError("Please select a star rating.");
    setBusy(true);
    setError("");
    try {
      if (onSubmit) await onSubmit({ rating, comment: comment.trim(), tags });
      setSubmitted(true);
    } catch (e) {
      setError(e?.message || "Couldn't submit your feedback. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (dismissed) return null;

  /* ---------- Already submitted: read-only strip (no edit) ---------- */
  if (submitted) {
    const m = MOODS[rating] || MOODS[0];
    return (
      <section className="flex items-start gap-4 rounded-3xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-white p-5">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-2xl">{m.emoji}</span>
        <div className="min-w-0">
          <p className="text-base font-bold text-emerald-800">Thanks for your feedback!</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <Stars value={rating} readOnly size="h-4 w-4" />
            <span className="text-sm font-medium text-slate-500">{m.label}</span>
          </div>
          {tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <span key={t} className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200">
                  {t}
                </span>
              ))}
            </div>
          )}
          {comment && <p className="mt-2 text-sm text-slate-600 [overflow-wrap:anywhere]">&ldquo;{comment}&rdquo;</p>}
        </div>
      </section>
    );
  }

  /* ---------- Rating form ---------- */
  return (
    <section className="relative overflow-hidden rounded-3xl border border-primary/40 bg-white">
      <div className="h-1.5 w-full bg-gradient-to-r from-primary via-primary-dark to-secondary" />

      <div className="p-5 sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary-dark">Session completed</p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">How was your session with {therapistName || "your therapist"}?</h2>
            <p className="mt-0.5 text-sm text-slate-500">Your feedback helps us keep the care quality high.</p>
          </div>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            Maybe later
          </button>
        </div>

        {/* Mood + stars */}
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl bg-primary-light/40 px-4 py-6">
          <div key={shown} className="grid h-16 place-items-center text-5xl transition-transform duration-200">
            {mood.emoji || "⭐"}
          </div>
          <Stars value={rating} hover={hover} onPick={pickRating} onHover={setHover} />
          <p className="h-5 text-sm font-semibold text-slate-600">{mood.label || "Tap a star to rate"}</p>
        </div>

        {/* Tags + comment appear after rating */}
        {rating > 0 && (
          <div className="mt-5 space-y-4">
            <div>
              <p className="text-sm font-semibold text-slate-700">{rating <= 2 ? "What went wrong?" : "What went well?"}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {tagList.map((t) => {
                  const on = tags.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleTag(t)}
                      aria-pressed={on}
                      className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                        on ? "bg-primary-dark text-white ring-1 ring-primary-dark" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {on && "✓ "}
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="feedback-comment" className="text-sm font-semibold text-slate-700">
                Anything else? <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <textarea
                id="feedback-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="Share your experience…"
                className="mt-2 w-full resize-none rounded-2xl bg-slate-50 px-4 py-3 text-sm outline-none ring-1 ring-slate-200 focus:bg-white focus:ring-2 focus:ring-primary-dark"
              />
              <p className="mt-1 text-right text-xs text-slate-400">{comment.length}/500</p>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={busy || !rating}
            className="inline-flex min-w-[10rem] items-center justify-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-900/30 border-t-slate-900" /> Submitting…
              </>
            ) : (
              "Submit feedback"
            )}
          </button>
        </div>
      </div>
    </section>
  );
}