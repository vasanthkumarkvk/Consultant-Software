"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/context/AuthContext";

const BARS = [8, 14, 10, 18, 12, 20, 9, 16, 22, 11, 17, 8, 19, 13, 21, 10, 15, 9, 18, 12, 20, 14, 8, 16];

export default function TherapistCard({ therapist: t, onBook }) {
  const router = useRouter();
  const { token, ready, openLogin } = useAuth();
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) a.pause();
    else a.play();
  };

  // Step 2 (booking) will go here. For now it just calls onBook if you pass one.
  const proceed = () => {
    onBook?.(t);
  };

  const handleBook = () => {
    if (token) proceed();
    else openLogin(proceed); // login first, then continue with booking
  };

  return (
    <article className="w-full max-w-[300px] overflow-hidden rounded-3xl border border-slate-200 bg-white">
      {/* header */}
      <div className="flex items-start justify-between bg-amber-100 p-5">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-slate-700">
            <Icon d="M5 13l4 4L19 7" className="h-3 w-3" />
            Verified
          </span>
          <h3 className="mt-3 text-base font-extrabold uppercase text-slate-900">{t.name}</h3>
          <p className="text-xs text-slate-600">{t.specialty}</p>
        </div>
        {t.photo && (
          <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={t.photo} alt={t.name} className="h-full w-full object-cover" />
          </div>
        )}
      </div>

      <div className="space-y-4 p-4">
        {/* issues */}
        <div className="flex flex-wrap gap-2">
          {(t.issues || []).map((i) => (
            <span key={i} className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700">
              {i}
            </span>
          ))}
        </div>

        {/* intro audio */}
        <div className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-3">
          <button
            onClick={togglePlay}
            disabled={!t.audio}
            aria-label={playing ? "Pause intro" : "Play intro"}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-900 text-white disabled:opacity-40"
          >
            {playing ? (
              <Icon d="M8 5v14M16 5v14" className="h-3.5 w-3.5" />
            ) : (
              <Icon d="M8 5l11 7-11 7z" className="h-3.5 w-3.5" />
            )}
          </button>
          <div className="flex h-6 flex-1 items-center gap-[3px]">
            {BARS.map((h, i) => (
              <span
                key={i}
                style={{ height: h }}
                className={`w-[3px] rounded-full ${playing ? "bg-teal-600" : "bg-slate-400"}`}
              />
            ))}
          </div>
          <span className="text-[12px] font-semibold text-slate-500">Intro</span>
          {t.audio && (
            <audio
              ref={audioRef}
              src={t.audio}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
            />
          )}
        </div>

        {/* stats */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-sm font-bold text-slate-900">{t.hours ?? 0}</p>
            <p className="text-[12px] text-slate-400">Therapy hrs</p>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5">
            <p className="text-sm font-bold text-slate-900">{(t.languages || []).join(", ")}</p>
            <p className="text-[12px] text-slate-400">Languages</p>
          </div>
        </div>

        {/* footer */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <div>
            <p className="text-xl font-extrabold text-slate-900">₹{Number(t.fee).toLocaleString("en-IN")}</p>
            <p className="text-[12px] text-slate-400">per session</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => router.push(`/therapists/${t.id}`)}
              className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Profile
            </button>
            <button
              onClick={handleBook}
              disabled={!ready}
              className="rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              Book now
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}