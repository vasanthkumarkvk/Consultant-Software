// src/components/layout/LegalPage.js
// Shared layout for /privacy and /terms (text lives in src/data/legal.js).

import Link from "next/link";
import { LAST_UPDATED } from "@/data/legal";

export default function LegalPage({ doc }) {
  return (
    <main className="min-h-screen bg-primary-light/40 pb-16 pt-28 text-slate-900">
      <article className="mx-auto max-w-3xl px-5">
        <p className="text-sm text-slate-400">Last updated {LAST_UPDATED}</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{doc.title}</h1>
        <p className="mt-3 text-slate-600">{doc.intro}</p>

        <div className="mt-8 space-y-8 rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8">
          {doc.sections.map((s) => (
            <section key={s.h}>
              <h2 className="text-lg font-bold tracking-tight">{s.h}</h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-slate-600 marker:text-primary-dark">
                {s.p.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <p className="mt-6 text-sm text-slate-500">
          Questions about this page?{" "}
          <Link href="/support" className="font-semibold text-primary-dark hover:underline">
            Contact Team support
          </Link>
          .
        </p>
      </article>
    </main>
  );
}