// src/app/support/page.js
// URL: /support ("Team support" in the footer and in the profile menu)
// Contact details come from src/data/support.js.

import Link from "next/link";
import { support, emergency, supportFaq } from "@/data/support";
import ContactForm from "./ContactForm";

export const metadata = {
  title: "Team support · MediCore",
  description: "Call or write to the MediCore support team for help with bookings, payments and your account.",
};

function Icon({ d, className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const I = {
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  mail: "M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zM22 6l-10 7L2 6",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
};

export default function SupportPage() {
  return (
    <main className="min-h-screen bg-primary-light/40 pb-16 pt-28 text-slate-900">
      <div className="mx-auto max-w-6xl px-5">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Team support</h1>
        <p className="mt-2 max-w-2xl text-slate-500">Questions about a booking, a payment or your account? Call us or send a message, and a real person from our team will help.</p>

        {/* Ways to reach us */}
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          <a href={support.phoneHref} className="group rounded-3xl bg-primary p-6 text-slate-900 transition hover:bg-primary-dark hover:text-white">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-white/40 group-hover:bg-white/15">
              <Icon d={I.phone} />
            </span>
            <p className="mt-4 text-sm text-slate-800 group-hover:text-primary-light">Call support</p>
            <p className="text-2xl font-bold tabular-nums">{support.phone}</p>
            <p className="mt-1 text-sm text-slate-800 group-hover:text-primary-light">{support.hours}</p>
          </a>
          <a href={`mailto:${support.email}`} className="rounded-3xl border border-slate-200/80 bg-white p-6 transition hover:border-primary/40">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-primary-light text-primary-dark">
              <Icon d={I.mail} />
            </span>
            <p className="mt-4 text-sm text-slate-500">Email</p>
            <p className="break-all text-lg font-bold">{support.email}</p>
            <p className="mt-1 text-sm text-slate-500">{support.responseTime}</p>
          </a>
          <Link href="/activities" className="rounded-3xl border border-slate-200/80 bg-white p-6 transition hover:border-primary/40">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-primary-light text-primary-dark">
              <Icon d={I.calendar} />
            </span>
            <p className="mt-4 text-sm text-slate-500">Your bookings</p>
            <p className="text-lg font-bold">My activities</p>
            <p className="mt-1 text-sm text-slate-500">See upcoming sessions, past sessions and unfinished bookings.</p>
          </Link>
        </div>

        {/* Emergency */}
        <div className="mt-4 flex items-start gap-3 rounded-2xl bg-rose-50 px-5 py-4 text-sm text-rose-800 ring-1 ring-rose-100">
          <Icon d={I.alert} className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            In an emergency, or if you feel you might harm yourself, don&apos;t wait for a session. Call <b>{emergency.general.number}</b>, or the{" "}
            {emergency.mentalHealth.label} on <b>{emergency.mentalHealth.number}</b>.
          </p>
        </div>

        <div className="mt-10 grid items-start gap-8 lg:grid-cols-[1.2fr_1fr]">
          {/* FAQ */}
          <section>
            <h2 className="text-xl font-bold tracking-tight">Common questions</h2>
            <div className="mt-4 divide-y divide-slate-200 rounded-3xl border border-slate-200/80 bg-white">
              {supportFaq.map((f) => (
                <details key={f.q} className="group px-5 py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-slate-900">
                    {f.q}
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500 transition group-open:rotate-45">
                      <Icon d="M12 5v14M5 12h14" className="h-4 w-4" />
                    </span>
                  </summary>
                  <p className="mt-2 text-slate-600">{f.a}</p>
                </details>
              ))}
            </div>
          </section>

          {/* Message */}
          <section className="rounded-3xl border border-slate-200/80 bg-white p-6">
            <h2 className="text-xl font-bold tracking-tight">Send us a message</h2>
            <p className="mt-1 text-sm text-slate-500">This opens your email app with your message filled in.</p>
            <ContactForm email={support.email} />
          </section>
        </div>
      </div>
    </main>
  );
}