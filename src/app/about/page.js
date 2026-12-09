// src/app/about/page.js
// URL: /about ("About" in the menu). Static page; all text comes from src/data/about.js
// and the numbers from src/data/site.js (content.stats), so nothing here calls an API.

import Link from "next/link";
import { content } from "@/data/site";
import { visitSteps, modules, audiences, stories, bookingSteps, safeguards, faqs } from "@/data/about";

export const metadata = {
  title: "About · MediCore",
  description: "What MediCore is, how booking works, and what it does for patients, doctors and hospital staff.",
};

const WRAP = "mx-auto max-w-7xl px-5 sm:px-8";

function SectionHead({ title, text }) {
  return (
    <div className="max-w-2xl">
      <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[32px] sm:leading-tight">{title}</h2>
      {text && <p className="mt-3 text-slate-600">{text}</p>}
    </div>
  );
}

export default function AboutPage() {
  return (
    <main className="bg-primary-light/40 pb-16 pt-28 text-slate-900">
      {/* Intro */}
      <section className={WRAP}>
        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <div>
            <h1 className="max-w-3xl text-4xl font-bold leading-[1.08] tracking-tight sm:text-6xl">Hospital software that follows the patient, not the department.</h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">
              {content.brand} keeps one visit in one place: the booking, the doctor&apos;s notes, the tests and the payment. Patients see their own history. Staff stop
              re-typing the same details at every counter.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/doctors" className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white">
                Find a doctor
              </Link>
              <Link href="/therapist/login" className="rounded-full px-6 py-3 text-sm font-semibold text-primary-dark ring-1 ring-primary/40 transition hover:bg-primary-light">
                I&apos;m a doctor
              </Link>
            </div>
          </div>

          <dl className="grid grid-cols-2 overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200">
            {[...content.stats, { label: "Hospitals & clinics", value: "200+" }].map((s, i) => (
              <div key={s.label} className={`p-6 ${i % 2 === 0 ? "border-r border-slate-200" : ""} ${i < 2 ? "border-b border-slate-200" : ""}`}>
                <dt className="text-sm text-slate-500">{s.label}</dt>
                <dd className="mt-1 text-3xl font-bold tabular-nums text-primary-dark">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* One visit, start to finish: the page's main visual */}
      <section className={`${WRAP} mt-24`}>
        <SectionHead title="One morning, one patient" text="What a single OPD visit looks like when every desk works from the same record." />
        <ol className="mt-10 grid rounded-[28px] bg-primary-dark p-2 text-white sm:grid-cols-5">
          {visitSteps.map((s, i) => (
            <li key={s.time} className={`px-5 py-6 ${i < visitSteps.length - 1 ? "border-b border-white/15 sm:border-b-0 sm:border-r" : ""}`}>
              <span className="block text-3xl font-bold tabular-nums text-secondary">{s.time}</span>
              <span className="mt-4 block text-lg font-semibold">{s.title}</span>
              <span className="mt-1 block text-[15px] leading-relaxed text-primary-light">{s.text}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Booking, from the patient's side */}
      <section className={`${WRAP} mt-24 grid gap-10 lg:grid-cols-[1fr_1.6fr]`}>
        <div>
          <SectionHead title="Booking takes about two minutes" text="No phone calls and no waiting for a callback. The slot you pick is yours once you've paid." />
          <p className="mt-6 rounded-2xl bg-white p-5 text-[15px] leading-relaxed text-slate-600 ring-1 ring-slate-200">
            <b className="text-slate-900">Stopped halfway?</b> Your answers are kept as a draft. Come back later and carry on from the same step.
          </p>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2">
          {bookingSteps.map((s, i) => (
            <li key={s.title} className="rounded-3xl bg-white p-6 ring-1 ring-slate-200">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-primary-light text-sm font-bold text-primary-dark">{i + 1}</span>
              <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
              <p className="mt-1 text-[15px] leading-relaxed text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* What it covers */}
      <section className={`${WRAP} mt-24 grid gap-10 lg:grid-cols-[1fr_2fr]`}>
        <SectionHead title="What it covers" text={`${modules.length} parts that share one database, so a change at one counter shows up at the others.`} />
        <ul className="grid gap-x-10 sm:grid-cols-2">
          {modules.map((m) => (
            <li key={m.name} className="border-t border-slate-200 py-5">
              <Link href={m.where} className="group block">
                <span className="text-lg font-semibold text-slate-900 group-hover:text-primary-dark">{m.name}</span>
                <span className="mt-1 block text-[15px] leading-relaxed text-slate-600">{m.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Privacy and safety */}
      <section className="mt-24 bg-white py-20">
        <div className={WRAP}>
          <SectionHead title="Your details stay where they belong" text="Health information is personal. This is how MediCore handles it." />
          <div className="mt-10 grid gap-px overflow-hidden rounded-3xl bg-slate-200 ring-1 ring-slate-200 sm:grid-cols-2 lg:grid-cols-4">
            {safeguards.map((g) => (
              <div key={g.title} className="bg-white p-6">
                <h3 className="font-semibold text-slate-900">{g.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{g.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Who uses it */}
      <section className={`${WRAP} mt-24`}>
        <SectionHead title="Who uses it" />
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {audiences.map((a, i) => (
            <div key={a.who} className={`flex flex-col rounded-3xl p-7 ${i === 0 ? "bg-primary text-slate-900" : "bg-white ring-1 ring-slate-200"}`}>
              <h3 className="text-xl font-bold">{a.who}</h3>
              <p className={`mt-2 flex-1 leading-relaxed ${i === 0 ? "text-slate-800" : "text-slate-600"}`}>{a.text}</p>
              <Link
                href={a.href}
                className={`mt-6 self-start rounded-full px-5 py-2.5 text-sm font-semibold transition ${i === 0 ? "bg-secondary text-slate-900 hover:bg-secondary-light" : "text-primary-dark ring-1 ring-primary/40 hover:bg-primary-light"}`}
              >
                {a.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Patient stories */}
      <section className={`${WRAP} mt-24`}>
        <SectionHead title="From our patients" />
        <div className="mt-8 grid gap-10 lg:grid-cols-[1.5fr_1fr]">
          <figure>
            <blockquote className="text-2xl font-medium leading-snug text-slate-900 sm:text-[34px] sm:leading-[1.25]">“{stories.featured.quote}”</blockquote>
            <figcaption className="mt-5 text-slate-500">
              <span className="font-semibold text-slate-800">{stories.featured.name}</span>, {stories.featured.detail}
            </figcaption>
          </figure>
          <div className="space-y-8 lg:border-l lg:border-slate-200 lg:pl-10">
            {stories.more.map((s, i) => (
              <figure key={i}>
                <blockquote className="text-lg leading-relaxed text-slate-700">“{s.quote}”</blockquote>
                <figcaption className="mt-3 text-sm text-slate-500">
                  <span className="font-semibold text-slate-800">{s.name}</span>, {s.detail}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
        {/* {stories.placeholder && (
          <p className="mt-8 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-100">
            Placeholder stories. Replace them with real patient feedback in src/data/about.js, then set placeholder to false to hide this note.
          </p>
        )} */}
      </section>

      {/* FAQ */}
      <section className={`${WRAP} mt-24 grid gap-10 lg:grid-cols-[1fr_2fr]`}>
        <SectionHead title="Questions people ask" text="Can't find your answer? The front desk can help with anything about your visit." />
        <div className="divide-y divide-slate-200 border-y border-slate-200">
          {faqs.map((f) => (
            <details key={f.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold text-slate-900 marker:hidden [&::-webkit-details-marker]:hidden">
                {f.q}
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-primary-dark ring-1 ring-slate-200 transition group-open:rotate-45">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
              </summary>
              <p className="mt-3 max-w-3xl leading-relaxed text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Close */}
      <section className={`${WRAP} mt-24`}>
        <div className="flex flex-col items-start justify-between gap-6 rounded-[28px] bg-primary p-8 text-slate-900 sm:flex-row sm:items-center sm:p-12">
          <div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Need to see a doctor?</h2>
            <p className="mt-2 text-slate-800">Choose a doctor, pick a time and pay. Your slot is confirmed as soon as you do.</p>
          </div>
          <Link href="/doctors" className="shrink-0 rounded-full bg-secondary px-6 py-3 text-sm font-semibold text-slate-900 transition hover:bg-secondary-light">
            Find a doctor
          </Link>
        </div>
      </section>
    </main>
  );
}