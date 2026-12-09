"use client";

// src/components/layout/SiteFooter.js
// One footer for every patient-facing page (added once in src/app/layout.js).
// Hidden on the doctor and admin dashboards, which have their own layouts.
// Support hours and the legal links live in src/data/support.js.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { support, footerLinks } from "@/data/support";

const HIDE_ON = ["/admin", "/therapist"];

const HEADSET = "M3 14v-2a9 9 0 0118 0v2M21 15a2 2 0 01-2 2h-1v-6h1a2 2 0 012 2v2zM3 15a2 2 0 002 2h1v-6H5a2 2 0 00-2 2v2zM18 17v1a3 3 0 01-3 3h-3";

function Ico({ d }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export default function SiteFooter() {
  const pathname = usePathname() || "";
  if (HIDE_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  return (
    // bottom padding keeps the last line clear of the floating bottom menu
    <footer className="bg-primary pb-28 pt-14 text-slate-900">
      <div className="mx-auto max-w-6xl px-5">
        {/* Help */}
        <div className="flex flex-col gap-6 rounded-3xl bg-white/40 p-6 ring-1 ring-slate-900/10 sm:p-8 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xl font-semibold text-slate-900 sm:text-2xl">Need help with a booking?</p>
            <p className="mt-1 text-slate-800">Our team is here {support.hours.replace(/^Mon/, "Monday").replace("Sat", "Saturday")}.</p>
          </div>
          <Link
            href="/support"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-secondary px-6 py-3 text-sm font-semibold text-slate-900 transition hover:bg-secondary-light"
          >
            <Ico d={HEADSET} />
            Team support
          </Link>
        </div>

        {/* Legal */}
        <div className="mt-10 flex flex-col gap-4 text-xs text-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-white text-primary-dark">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </span>
              <span className="text-base font-bold text-slate-900">MediCore</span>
            </Link>
            <span>© 2027. All rights reserved.</span>
          </div>
          <div className="flex gap-5 text-sm">
            {footerLinks.legal.map((l) => (
              <Link key={l.href} href={l.href} className="transition hover:text-slate-950 hover:underline">
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}