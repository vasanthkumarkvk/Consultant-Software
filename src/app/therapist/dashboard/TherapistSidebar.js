"use client";

// src/app/therapist/dashboard/TherapistSidebar.js
// The same left menu as the dashboard, for pages outside dashboard/page.js (e.g. the booking page).
// Every item navigates to /therapist/dashboard?view=KEY, which opens that tab.
//
//   const { profile } = useTherapistProfile(onUnauthorized);
//   <TherapistSidebar t={profile} active="appointments" onLogout={logout} />

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";
const FILE_BASE = API.replace(/\/api\/?$/, "") + "/storage/";
const TOKEN_KEY = "therapist_token";
const USER_KEY = "therapist_user";

const ICON = {
  logout: "M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9",
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  user: "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
  appointments: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2zM9 16l2 2 4-4",
  wallet: "M3 7a2 2 0 012-2h14v4M3 7v10a2 2 0 002 2h16V9H5a2 2 0 01-2-2zM17 14h.01",
  chat: "M21 12a8 8 0 01-11.6 7.1L3 21l1.9-5.4A8 8 0 1121 12z",
  lock: "M7 11V7a5 5 0 0110 0v4M5 11h14v10H5z",
};

function Ico({ d, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const NAV = [
  { key: "dashboard", label: "Dashboard", icon: ICON.home },
  { key: "profile", label: "My profile", icon: ICON.user },
  { key: "sessions", label: "Sessions", icon: ICON.calendar },
  { key: "appointments", label: "Appointments", icon: ICON.appointments, afterApproval: true },
  { key: "earnings", label: "Earnings", icon: ICON.wallet, afterApproval: true },
  { key: "contact", label: "Contact support", icon: ICON.chat },
];

const fileUrl = (p) => (p ? (/^https?:\/\//i.test(p) ? p : `${FILE_BASE}${p}`) : null);
const initials = (name) => {
  const p = String(name || "?").trim().split(/\s+/);
  return `${p[0]?.[0] || "?"}${p.length > 1 ? p[p.length - 1][0] : ""}`.toUpperCase();
};

/** Therapist profile for the sidebar: shows the login data at once, then the full profile from the API. */
export function useTherapistProfile(onUnauthorized) {
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(USER_KEY) || sessionStorage.getItem(USER_KEY);
      if (raw) setProfile(JSON.parse(raw));
    } catch {
      /* ignore */
    }

    const token = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
    if (!token) return;
    const ctrl = new AbortController();
    fetch(`${API}/therapist/profile`, { headers: { Accept: "application/json", Authorization: `Bearer ${token}` }, signal: ctrl.signal })
      .then(async (res) => {
        if (res.status === 401) {
          onUnauthorized?.();
          return;
        }
        const j = await res.json().catch(() => ({}));
        const data = j.data?.therapist || j.data || null;
        if (res.ok && data && typeof data === "object") setProfile((prev) => ({ ...prev, ...data }));
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [onUnauthorized]);

  return { profile };
}

export default function TherapistSidebar({ t, active = "appointments", onLogout, onNavigate }) {
  const router = useRouter();
  const profile = t || {};
  const approved = String(profile.onboarding_status || "").toLowerCase() === "approved";
  const photo = fileUrl(profile.photo);

  const go = (key) => {
    onNavigate?.();
    router.push(key === "dashboard" ? "/therapist/dashboard" : `/therapist/dashboard?view=${key}`);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-2 pt-1">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-emerald-600 text-lg font-extrabold text-white shadow-[0_8px_20px_-8px_rgba(0,120,111,0.7)]">+</span>
        <p className="text-lg font-extrabold tracking-tight text-slate-900">Therapist</p>
      </div>

      <p className="mt-8 px-3 text-xs font-semibold text-slate-400">Menu</p>
      <nav className="mt-2 space-y-1">
        {NAV.map((n) => {
          const isActive = n.key === active;
          const waitsForApproval = n.afterApproval && !approved;
          return (
            <button
              key={n.key}
              type="button"
              disabled={waitsForApproval}
              onClick={() => go(n.key)}
              aria-current={isActive ? "page" : undefined}
              className={`group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                isActive ? "bg-emerald-50 text-emerald-700" : waitsForApproval ? "cursor-not-allowed text-slate-400" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Ico d={n.icon} className="h-[18px] w-[18px] shrink-0" />
              <span className="flex-1">{n.label}</span>
              {waitsForApproval && (
                <span title="Opens after the admin approves your profile" className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-400">
                  <Ico d={ICON.lock} className="h-2.5 w-2.5" /> Locked
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto space-y-2 pt-6">
        <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/60">
          {photo ? (
            <img src={photo} alt={profile.name || ""} className="h-10 w-10 shrink-0 rounded-full object-cover" />
          ) : (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">{initials(profile.name)}</span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">{profile.name || "Therapist"}</p>
            <p className="truncate text-xs text-slate-500">{profile.email || "—"}</p>
          </div>
        </div>
        <button
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <Ico d={ICON.logout} /> Log out
        </button>
      </div>
    </div>
  );
}