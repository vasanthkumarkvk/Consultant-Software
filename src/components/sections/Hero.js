"use client";

import { useRef, useState } from "react";
import { appFont as inter } from "@/app/fonts";
import Icon from "@/components/ui/Icon";
import { content } from "@/data/site";


function Waves() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-[900px] overflow-hidden">
      <svg
        className="animate-wave absolute -left-[5%] top-0 h-full w-[110%]"
        viewBox="0 0 1440 700"
        preserveAspectRatio="none"
        fill="none"
      >
        <path d="M0 260C240 160 420 180 640 250S1040 380 1240 300 1400 200 1440 220V700H0Z" fill="var(--color-primary-light)" />
      </svg>
      <svg
        className="animate-wave-slow absolute -left-[5%] top-0 h-full w-[110%]"
        viewBox="0 0 1440 700"
        preserveAspectRatio="none"
        fill="none"
      >
        <path d="M0 400C200 340 420 320 660 380S1080 480 1280 420 1400 370 1440 380V700H0Z" fill="var(--color-secondary-light)" />
      </svg>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Patient / doctor card — manual horizontal scroll (swipe, trackpad,      */
/* tabs, arrows or dots). Scroll-snap keeps each slide perfectly aligned.  */
/* ---------------------------------------------------------------------- */

const TABS = [
  {
    id: "patient",
    label: "For patients",
    icon: "M8 7V3m8 4V3M4 11h16M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
    heading: "Book your appointment in seconds",
    body: "Pick a specialist, choose a slot and confirm instantly — no phone calls, no waiting on hold.",
    points: ["Same-day slots available", "200+ verified specialists", "Instant confirmation"],
    cta: { label: "Book an appointment", href: "#doctors" },
  },
  {
    id: "doctor",
    label: "For doctors",
    icon: "M12 12a4.5 4.5 0 100-9 4.5 4.5 0 000 9zM4.5 20a7.5 7.5 0 0115 0M18 8v4M16 10h4",
    heading: "Bring your practice online, today",
    body: "Join MediCore's network and manage your schedule, patients and payments from one dashboard.",
    points: ["Free onboarding & setup", "Reach 1,284+ active patients", "Set your own hours"],
    cta: { label: "Join as a doctor", href: "/jobapply" },
  },
];

function AppointmentSwitch() {
  const trackRef = useRef(null);
  const [active, setActive] = useState(0);

  const onScroll = () => {
    const el = trackRef.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    setActive((a) => (a === i ? a : Math.max(0, Math.min(TABS.length - 1, i))));
  };

  const goTo = (i) => {
    const el = trackRef.current;
    if (!el) return;
    const next = Math.max(0, Math.min(TABS.length - 1, i));
    el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
  };

  return (
    <div className="relative w-full max-w-[440px] overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-[0_30px_70px_-30px_rgba(15,40,50,0.30)] ring-1 ring-white/60">
      {/* soft top glow */}

      {/* segmented tabs */}
      <div className="relative px-6 pt-6">
        <div className="relative grid grid-cols-2 rounded-2xl bg-slate-100/80 p-1">
          <span
            aria-hidden="true"
            className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-xl bg-white shadow-sm ring-1 ring-slate-200/70 transition-transform duration-300 ease-out"
            style={{ transform: `translateX(${active * 100}%)` }}
          />
          {TABS.map((t, i) => (
            <button
              key={t.id}
              type="button"
              onClick={() => goTo(i)}
              aria-pressed={active === i}
              className={`relative z-10 flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[14px] font-semibold transition-colors duration-300 ${
                active === i ? "text-primary-dark" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <Icon d={t.icon} className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* scrollable slides */}
      <div
        ref={trackRef}
        onScroll={onScroll}
        className="relative mt-2 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {TABS.map((data) => (
          <div key={data.id} className="flex w-full shrink-0 snap-center flex-col px-6 pb-6 pt-5">
            <h3 className="text-[22px] font-bold leading-tight tracking-tight text-slate-900">{data.heading}</h3>
            <p className="mt-2.5 min-h-[44px] text-sm leading-relaxed text-slate-500">{data.body}</p>

            <ul className="mt-5 space-y-2.5">
              {data.points.map((p) => (
                <li key={p} className="flex items-center gap-3 text-sm font-medium text-slate-700">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-100">
                    <Icon d="M5 13l4 4L19 7" className="h-3 w-3" />
                  </span>
                  {p}
                </li>
              ))}
            </ul>

            <a
              href={data.cta.href}
              className="group mt-auto flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-semibold text-slate-900 shadow-sm shadow-primary/20 transition hover:bg-primary-dark hover:text-white"
              style={{ marginTop: "1.5rem" }}
            >
              {data.cta.label}
              <Icon d="M5 12h14M13 6l6 6-6 6" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </a>
          </div>
        ))}
      </div>

      {/* footer: dots + trust line + arrows */}
      <div className="relative grid grid-cols-[auto_1fr_auto] items-center gap-3 border-t border-slate-100 px-6 py-4">
        <div className="flex items-center gap-1.5">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              type="button"
              onClick={() => goTo(i)}
              aria-label={`Show ${t.label}`}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === active ? "w-6 bg-primary" : "w-1.5 bg-slate-200 hover:bg-slate-300"
              }`}
            />
          ))}
        </div>

        <p className="truncate text-center text-xs font-medium text-slate-400">Trusted by 200+ hospitals &amp; clinics</p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => goTo(active - 1)}
            disabled={active === 0}
            aria-label="Previous"
            className="grid h-8 w-8 place-items-center rounded-full border border-slate-200 text-slate-500 transition hover:border-primary hover:text-primary-dark disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:text-slate-500"
          >
            <Icon d="M15 18l-6-6 6-6" className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => goTo(active + 1)}
            disabled={active === TABS.length - 1}
            aria-label="Next"
            className="grid h-8 w-8 place-items-center rounded-full border border-slate-200 text-slate-500 transition hover:border-primary hover:text-primary-dark disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:text-slate-500"
          >
            <Icon d="M9 6l6 6-6 6" className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Hero                                                                    */
/* ---------------------------------------------------------------------- */

export default function Hero() {
  return (
    <section id="home" className={`${inter.className} relative mt-[50px] antialiased`}>
      <Waves />

      <div className="relative mx-auto mt-30 grid max-w-6xl items-start gap-12 px-5 pb-20 pt-10 sm:pt-16 lg:grid-cols-12 lg:gap-8">
        {/* left: content */}
        <div className="lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-white px-4 py-1.5 text-xs font-semibold text-primary-dark">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-primary-dark" />
            </span>
            {content.badge}
          </div>

          <h1 className="mt-6 text-4xl font-extrabold leading-[1.05] tracking-tight text-slate-900 sm:text-6xl">
            {content.titleTop}
            <span className="block text-primary-dark">{content.titleAccent}</span>
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
            {content.subtitle}
          </p>

          <ul className="mt-8 grid max-w-md grid-cols-1 gap-3 sm:grid-cols-2">
            {content.points.map((p) => (
              <li key={p} className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-primary text-slate-900">
                  <Icon d="M5 13l4 4L19 7" className="h-3 w-3" />
                </span>
                {p}
              </li>
            ))}
          </ul>

          <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
            {content.stats.map((s, i) => (
              <div key={s.label} className="flex items-center gap-8">
                <div>
                  <p className="text-2xl font-extrabold tracking-tight text-slate-900">{s.value}</p>
                  <p className="text-xs font-medium text-slate-500">{s.label}</p>
                </div>
                {i < content.stats.length - 1 && (
                  <span className="hidden h-9 w-px bg-slate-300 sm:block" />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* right: patient / doctor card, top-aligned with the badge */}
        <div className="flex lg:col-span-5 lg:justify-end">
          <AppointmentSwitch />
        </div>
      </div>
    </section>
  );
}