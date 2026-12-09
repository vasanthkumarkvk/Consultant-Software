"use client";

// src/app/admin/(panel)/therapists/page.js
// URL: /admin/therapists
// Single file · light · airy. Big stat-tabs (each stage has its own soft colour)
// + an inbox-style workspace: list on the left, live detail pane on the right.
// "View full details" opens a clean centred dialog with every field the API returns
// (tabs: Overview, Professional, Payout, Documents, Activity).
// Uses the Bearer token saved at login (localStorage / sessionStorage "token").

import { useCallback, useEffect, useMemo, useState } from "react";
import { appFont as figtree } from "@/app/fonts";

const FONT = figtree.className;

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";
const FILE_BASE = API.replace(/\/api\/?$/, "") + "/storage/";
const STALE_AFTER_DAYS = 7;

const NO_SB = "[scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden";
const WRAP = "[overflow-wrap:anywhere]";

/* ---------------------------------------------------------------------- */
/* Stages                                                                  */
/* ---------------------------------------------------------------------- */

const ICONS = {
  clock: "M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4",
  badge: "M22 11.1V12a10 10 0 11-5.9-9.1M22 4L12 14l-3-3",
  trash: "M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6",
};

const TABS = [
  {
    id: "pending",
    label: "Invited",
    caption: "Setting up their profile",
    desc: "Invited therapists who are still filling in their profile.",
    sort: "oldest",
    icon: ICONS.clock,
    a: {
      page: "bg-amber-50/40",
      tile: "bg-amber-100 text-amber-700",
      text: "text-amber-700",
      ring: "ring-amber-300/70",
      bar: "bg-amber-400",
      soft: "bg-amber-50 text-amber-800",
      hero: "bg-amber-50",
      dot: "bg-amber-500",
    },
  },
  {
    id: "profile_completed",
    label: "Ready for review",
    caption: "Waiting for your approval",
    desc: "Profiles are complete. Check the details, then approve to take them live.",
    sort: "oldest",
    icon: ICONS.shield,
    a: {
      page: "bg-sky-50/40",
      tile: "bg-sky-100 text-sky-700",
      text: "text-sky-700",
      ring: "ring-sky-300/70",
      bar: "bg-sky-400",
      soft: "bg-sky-50 text-sky-800",
      hero: "bg-sky-50",
      dot: "bg-sky-500",
    },
  },
  {
    id: "approved",
    label: "Approved",
    caption: "Live on the platform",
    desc: "Live on the platform and open for sessions.",
    sort: "newest",
    icon: ICONS.badge,
    a: {
      page: "bg-emerald-50/50",
      tile: "bg-emerald-100 text-emerald-700",
      text: "text-emerald-700",
      ring: "ring-emerald-300/70",
      bar: "bg-emerald-400",
      soft: "bg-emerald-50 text-emerald-800",
      hero: "bg-emerald-50",
      dot: "bg-emerald-500",
    },
  },
  {
    id: "deleted",
    label: "Deleted",
    caption: "Removed from the platform",
    desc: "Therapists you've removed. You can restore them or permanently delete them.",
    sort: "newest",
    icon: ICONS.trash,
    a: {
      page: "bg-rose-50/40",
      tile: "bg-rose-100 text-rose-700",
      text: "text-rose-700",
      ring: "ring-rose-300/70",
      bar: "bg-rose-400",
      soft: "bg-rose-50 text-rose-800",
      hero: "bg-rose-50",
      dot: "bg-rose-500",
    },
  },
];

/* ---------------------------------------------------------------------- */
/* Helpers                                                                 */
/* ---------------------------------------------------------------------- */

const TINTS = [
  "bg-primary-light text-primary-dark",
  "bg-sky-100 text-sky-800",
  "bg-violet-100 text-violet-800",
  "bg-amber-100 text-amber-800",
  "bg-rose-100 text-rose-800",
  "bg-emerald-100 text-emerald-800",
];
const tintFor = (id) => TINTS[Math.abs(Number(id) || 0) % TINTS.length];

const initials = (t) => {
  const parts = String(t.name || "?").trim().split(/\s+/);
  return `${parts[0]?.[0] || "?"}${parts.length > 1 ? parts[parts.length - 1][0] : ""}`.toUpperCase();
};

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

const fmtDateTime = (d) =>
  d
    ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })
    : "—";

const money = (v) => {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  return Number.isFinite(n) ? `₹${n.toLocaleString("en-IN")}` : String(v);
};

const hoursLabel = (v) => (v != null && v !== "" ? `${v} hrs` : "—");

const listOf = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
const fileUrl = (p) => (p ? (/^https?:\/\//i.test(p) ? p : `${FILE_BASE}${p}`) : null);
const stateOf = (t) => String(t.onboarding_status || "pending").toLowerCase();
const isDeleted = (t) => !!t.deleted_at;

const ID_LABELS = {
  aadhaar: "Aadhaar",
  pan: "PAN card",
  voter_id: "Voter ID",
  driving_license: "Driving licence",
  passport: "Passport",
};
const idLabel = (v) => (v ? ID_LABELS[String(v).toLowerCase()] || String(v).replace(/_/g, " ") : "");

const daysSince = (d) => {
  if (!d) return null;
  const n = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  return Number.isFinite(n) ? Math.max(n, 0) : null;
};

const agoLabel = (d) => {
  const n = daysSince(d);
  if (n === null) return "—";
  if (n === 0) return "Today";
  if (n === 1) return "Yesterday";
  return `${n}d ago`;
};

const payoutDone = (t) => !!(t.upi_id && t.qr_code && t.bank_name && t.account_holder_name && t.account_number && t.ifsc_code && t.branch);
const idDone = (t) => !!(t.id_proof_type && t.id_proof_front && t.id_proof_back);

const checklistOf = (t) => [
  { label: "Profile photo", ok: !!t.photo },
  { label: "About and specialty", ok: !!(t.about && t.specialty) },
  { label: "Languages and concerns", ok: listOf(t.languages).length > 0 && listOf(t.concerns).length > 0 },
  { label: "Session fee and hours", ok: !!t.session_fee && t.therapy_hours != null && t.therapy_hours !== "" },
  { label: "Payout details", ok: payoutDone(t) },
  { label: "Audio introduction", ok: !!t.audio_intro },
  { label: "ID proof", ok: idDone(t) },
  { label: "Agreement accepted", ok: !!t.agreement_accepted },
];

const completeness = (t) => {
  const c = checklistOf(t);
  return Math.round((c.filter((i) => i.ok).length / c.length) * 100);
};

/* ---------------------------------------------------------------------- */
/* API helper                                                              */
/* ---------------------------------------------------------------------- */

async function api(path, { method = "GET", body } = {}) {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;

  const res = await fetch(`${API}${cleanPath}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = {};
  }

  if (res.status === 401) {
    ["token", "user"].forEach((k) => {
      localStorage.removeItem(k);
      sessionStorage.removeItem(k);
    });
    window.location.href = "/admin/login";
    throw { status: 401, message: "Session expired" };
  }

  if (!res.ok || json.status === false) {
    throw { status: res.status, message: json.message || `Request failed with status ${res.status}`, errors: json.errors };
  }
  return json;
}

/* ---------------------------------------------------------------------- */
/* Icons                                                                   */
/* ---------------------------------------------------------------------- */

const P = {
  search: "M21 21l-4.3-4.3M11 19a8 8 0 100-16 8 8 0 000 16z",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 13l4 4L19 7",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  mail: "M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zM22 6l-10 7L2 6",
  phone: "M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8.1 9.9a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.8.7a2 2 0 011.7 2z",
  users: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8",
  file: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M9 13h6M9 17h6",
  back: "M15 18l-6-6 6-6",
  chevron: "M9 6l6 6-6 6",
  layers: "M4 7h16M4 12h16M4 17h10",
  wallet: "M20 12V8H6a2 2 0 010-4h12v4M4 6v12a2 2 0 002 2h14v-4M18 12a2 2 0 100 4h4v-4z",
  power: "M18.36 6.64a9 9 0 11-12.73 0M12 2v10",
  trash: "M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6",
  restore: "M3 12a9 9 0 109-9 9 9 0 00-6.36 2.64L3 8M3 3v5h5",
  external: "M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3",
  eye: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 100-6 3 3 0 000 6z",
  eyeOff: "M17.9 17.9A10.9 10.9 0 0112 20c-7 0-11-8-11-8a18.5 18.5 0 015.1-5.9M9.9 4.2A9.1 9.1 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.2 3.2M1 1l22 22",
};

function Ico({ d, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/* ---------------------------------------------------------------------- */
/* Small pieces                                                            */
/* ---------------------------------------------------------------------- */

function Avatar({ t, size = "h-11 w-11 text-sm", round = "rounded-full" }) {
  const src = fileUrl(t.photo);
  if (src) return <img src={src} alt={t.name} className={`${size} ${round} shrink-0 object-cover`} />;
  return <span className={`grid ${size} ${round} shrink-0 place-items-center font-bold ${tintFor(t.id)}`}>{initials(t)}</span>;
}

function Chips({ items, empty = "Not added" }) {
  const list = listOf(items);
  if (!list.length) return <span className="text-sm text-slate-400">{empty}</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {list.map((x, i) => (
        <span key={`${x}-${i}`} className={`max-w-full rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 ${WRAP}`}>
          {x}
        </span>
      ))}
    </div>
  );
}

const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 disabled:opacity-70";
const approveBtn = `${btnBase} bg-emerald-600 text-white shadow-[0_8px_20px_-8px_rgba(5,150,105,0.45)] hover:bg-emerald-700 focus-visible:ring-emerald-600/25`;
const softBtn = `${btnBase} bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 focus-visible:ring-slate-300/50`;
const dangerBtn = `${btnBase} bg-rose-600 text-white shadow-[0_8px_20px_-8px_rgba(225,29,72,0.6)] hover:bg-rose-700 focus-visible:ring-rose-600/25`;
const warnBtn = `${btnBase} bg-amber-500 text-white shadow-[0_8px_20px_-8px_rgba(245,158,11,0.6)] hover:bg-amber-600 focus-visible:ring-amber-500/25`;

/* ---------------------------------------------------------------------- */
/* Stat-tabs                                                               */
/* ---------------------------------------------------------------------- */

function StatTabs({ tab, setTab, counts, loading }) {
  return (
    <div role="tablist" aria-label="Therapist stages" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {TABS.map((t) => {
        const on = t.id === tab;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={on}
            onClick={() => setTab(t.id)}
            className={`group relative flex items-center gap-4 overflow-hidden rounded-3xl px-5 py-4 text-left transition duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-300/40 ${
              on ? `bg-white shadow-[0_18px_40px_-20px_rgba(15,23,42,0.28)] ring-1 ${t.a.ring}` : "bg-white/50 ring-1 ring-slate-200/60 hover:bg-white/80"
            }`}
          >
            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl transition ${on ? t.a.tile : "bg-slate-100 text-slate-400 group-hover:text-slate-500"}`}>
              <Ico d={t.icon} className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-sm font-bold ${on ? "text-slate-900" : "text-slate-500"}`}>{t.label}</span>
              <span className="block truncate text-xs text-slate-400">{t.caption}</span>
            </span>
            <span className={`text-3xl font-extrabold tabular-nums tracking-tight ${on ? "text-slate-900" : "text-slate-300"}`}>{loading ? "–" : counts[t.id]}</span>
            <span aria-hidden="true" className={`absolute inset-x-6 bottom-0 h-[3px] origin-center rounded-full transition-transform duration-300 ${t.a.bar} ${on ? "scale-x-100" : "scale-x-0"}`} />
          </button>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Overlays                                                                */
/* ---------------------------------------------------------------------- */

function useEscape(onClose) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
}

function Dialog({ onClose, children }) {
  useEscape(onClose);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <div
      className={`${FONT} fixed inset-0 z-[60] flex items-end justify-center bg-white/60 backdrop-blur-md sm:items-center sm:p-6`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[420px] overflow-hidden rounded-t-[32px] bg-white shadow-[0_30px_90px_-20px_rgba(15,23,42,0.3)] ring-1 ring-slate-200/70 sm:rounded-[32px]">{children}</div>
    </div>
  );
}

function ApproveDialog({ t, busy, error, onCancel, onConfirm }) {
  return (
    <Dialog onClose={busy ? () => {} : onCancel}>
      <div className="p-7 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
          <Ico d={ICONS.shield} className="h-6 w-6" />
        </span>
        <h2 className="mt-5 text-xl font-extrabold tracking-tight text-slate-900">Approve {t.name}?</h2>
        <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-slate-500">Their profile goes live and they can start taking sessions right away.</p>
        {error && <p className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-left text-sm font-medium text-red-700">{error}</p>}
        <div className="mt-6 flex gap-3">
          <button onClick={onCancel} disabled={busy} className={`${softBtn} flex-1`}>
            Cancel
          </button>
          <button onClick={onConfirm} disabled={busy} className={`${approveBtn} flex-1`}>
            {busy ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Approving…
              </>
            ) : (
              "Approve"
            )}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function ApprovedDialog({ t, onClose, onViewApproved }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <Dialog onClose={onClose}>
      <div className="p-7 text-center">
        <div className="relative mx-auto h-16 w-16">
          <span className="absolute inset-0 animate-ping rounded-full bg-emerald-200/60" style={{ animationDuration: "1.8s", animationIterationCount: 2 }} />
          <span className={`absolute inset-0 grid place-items-center rounded-full bg-emerald-500 text-white transition-all duration-500 ease-out ${on ? "scale-100 opacity-100" : "scale-50 opacity-0"}`}>
            <Ico d={P.check} className="h-7 w-7" />
          </span>
        </div>
        <h2 className="mt-5 text-xl font-extrabold tracking-tight text-slate-900">{t.name} is live</h2>
        <p className="mx-auto mt-1.5 max-w-xs text-sm text-slate-500">Their profile is visible on the platform and they can accept sessions.</p>
        <div className="mt-6 flex gap-3">
          <button onClick={onClose} className={`${softBtn} flex-1`}>
            Keep reviewing
          </button>
          <button onClick={onViewApproved} className={`${approveBtn} flex-1`}>
            View approved
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function ConfirmDialog({ open, title, text, confirmLabel = "Confirm", busy, error, tone = "danger", onCancel, onConfirm, icon }) {
  if (!open) return null;
  const btn = tone === "danger" ? dangerBtn : tone === "warn" ? warnBtn : approveBtn;
  const tile = tone === "danger" ? "bg-rose-50 text-rose-600 ring-rose-100" : tone === "warn" ? "bg-amber-50 text-amber-600 ring-amber-100" : "bg-emerald-50 text-emerald-600 ring-emerald-100";
  return (
    <Dialog onClose={busy ? () => {} : onCancel}>
      <div className="p-7 text-center">
        <span className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl ring-1 ${tile}`}>
          <Ico d={icon || P.alert} className="h-6 w-6" />
        </span>
        <h2 className="mt-5 text-xl font-extrabold tracking-tight text-slate-900">{title}</h2>
        <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-slate-500">{text}</p>
        {error && <p className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-left text-sm font-medium text-red-700">{error}</p>}
        <div className="mt-6 flex gap-3">
          <button onClick={onCancel} disabled={busy} className={`${softBtn} flex-1`}>
            Cancel
          </button>
          <button onClick={onConfirm} disabled={busy} className={`${btn} flex-1`}>
            {busy ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Working…
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function Toast({ toast, onDone }) {
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(onDone, 3500);
    return () => clearTimeout(id);
  }, [toast, onDone]);
  if (!toast) return null;
  const ok = toast.type === "success";
  return (
    <div className={`${FONT} fixed bottom-5 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-white py-2.5 pl-3 pr-5 shadow-[0_16px_50px_-14px_rgba(15,23,42,0.3)] ring-1 ring-slate-200`}>
      <span className={`grid h-6 w-6 place-items-center rounded-full ${ok ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"}`}>
        <Ico d={ok ? P.check : P.alert} className="h-3.5 w-3.5" />
      </span>
      <p className="text-sm font-semibold text-slate-700">{toast.msg}</p>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Left: list                                                              */
/* ---------------------------------------------------------------------- */

function ListMeta({ t, tab }) {
  if (tab === "pending") {
    const stale = (daysSince(t.created_at) ?? 0) >= STALE_AFTER_DAYS;
    return (
      <div className="flex flex-col items-end gap-1">
        <span className="text-xs font-semibold text-slate-400">{agoLabel(t.created_at)}</span>
        {stale && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">Follow up</span>}
      </div>
    );
  }
  if (tab === "profile_completed") {
    const checks = checklistOf(t);
    const done = checks.filter((c) => c.ok).length;
    const all = done === checks.length;
    return (
      <div className="flex flex-col items-end gap-1">
        <span className="text-xs font-semibold text-slate-400">{agoLabel(t.profile_completed_at || t.updated_at)}</span>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${all ? "bg-emerald-100 text-emerald-800" : "bg-sky-100 text-sky-800"}`}>{done}/{checks.length} checks</span>
      </div>
    );
  }
  if (tab === "deleted") {
    return (
      <div className="flex flex-col items-end gap-1">
        <span className="text-xs font-semibold text-slate-400">{agoLabel(t.deleted_at)}</span>
        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">Deleted</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <span className="text-sm font-bold tabular-nums text-slate-800">{money(t.session_fee)}</span>
      <span className={`text-[11px] font-semibold ${String(t.status || "").toLowerCase() === "active" ? "text-emerald-600" : "text-slate-400"}`}>
        ● {String(t.status || "").toLowerCase() === "active" ? "Live" : "Inactive"}
      </span>
    </div>
  );
}

function TherapistList({ rows, tab, selectedId, onSelect, a }) {
  return (
    <ul className="space-y-2 p-3" aria-label="Therapists">
      {rows.map((t) => {
        const on = t.id === selectedId;
        return (
          <li key={t.id}>
            <button
              onClick={() => onSelect(t.id)}
              aria-current={on}
              className={`flex w-full items-center gap-3.5 rounded-2xl px-3.5 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 ${
                on ? `bg-white shadow-[0_10px_30px_-16px_rgba(15,23,42,0.35)] ring-1 ${a.ring}` : "hover:bg-white/70"
              }`}
            >
              <Avatar t={t} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-900">{t.name}</span>
                <span className="block truncate text-xs text-slate-500">{t.specialty || t.email || "—"}</span>
              </span>
              <ListMeta t={t} tab={tab} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------------------------------------------------------------- */
/* Right: detail pane                                                      */
/* ---------------------------------------------------------------------- */

function Block({ title, children }) {
  return (
    <section className="border-t border-slate-200/70 py-6 first:border-0 first:pt-0">
      <h4 className="mb-3 text-sm font-bold text-slate-900">{title}</h4>
      {children}
    </section>
  );
}

function Defs({ rows }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs font-medium text-slate-400">{k}</dt>
          <dd className={`mt-0.5 text-sm font-semibold text-slate-800 ${WRAP}`}>{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function StatusCard({ t, tab, a, onApprove }) {
  const checks = checklistOf(t);
  const missing = checks.filter((c) => !c.ok);
  const pct = completeness(t);

  if (tab === "pending") {
    const days = daysSince(t.created_at) ?? 0;
    const stale = days >= STALE_AFTER_DAYS;
    return (
      <div className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/70">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-400">Invited {fmtDate(t.created_at)}</p>
            <p className="mt-0.5 text-lg font-extrabold tracking-tight text-slate-900">
              {stale ? `Waiting ${days} days` : "Setting up their profile"}
            </p>
          </div>
          <p className="text-3xl font-extrabold tabular-nums text-slate-900">{pct}<span className="text-base text-slate-400">%</span></p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full rounded-full ${a.bar}`} style={{ width: `${Math.max(pct, 3)}%` }} />
        </div>
        {missing.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-medium text-slate-400">Still missing</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {missing.map((m) => (
                <span key={m.label} className={`rounded-full px-3 py-1 text-xs font-semibold ${a.soft}`}>{m.label}</span>
              ))}
            </div>
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-2.5">
          {t.phone && (
            <a href={`tel:${t.phone}`} className={softBtn}>
              <Ico d={P.phone} /> Call
            </a>
          )}
          {t.email && (
            <a href={`mailto:${t.email}`} className={softBtn}>
              <Ico d={P.mail} /> Email a reminder
            </a>
          )}
        </div>
      </div>
    );
  }

  if (tab === "profile_completed") {
    return (
      <div className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/70">
        <div className="flex items-center justify-between gap-3">
          <p className="text-lg font-extrabold tracking-tight text-slate-900">Review checklist</p>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${missing.length ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
            {missing.length ? `${missing.length} to double-check` : "All set"}
          </span>
        </div>
        <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {checks.map((c) => (
            <li key={c.label} className="flex items-center gap-2.5 text-sm">
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${c.ok ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                <Ico d={c.ok ? P.check : P.close} className="h-3 w-3" />
              </span>
              <span className={c.ok ? "font-medium text-slate-700" : "font-semibold text-amber-700"}>{c.label}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
          <p className="text-sm text-slate-500">Submitted {agoLabel(t.profile_completed_at || t.updated_at).toLowerCase()}</p>
          <button onClick={() => onApprove(t)} className={approveBtn}>
            <Ico d={P.check} /> Approve therapist
          </button>
        </div>
      </div>
    );
  }

  if (tab === "deleted") {
    return (
      <div className="rounded-3xl bg-white p-5 ring-1 ring-slate-200/70">
        <div className="flex items-center justify-between gap-3">
          <p className="text-lg font-extrabold tracking-tight text-slate-900">Deleted</p>
          <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">
            {agoLabel(t.deleted_at)}
          </span>
        </div>
        <p className="mt-2 text-sm text-slate-500">
          This therapist was removed on {fmtDate(t.deleted_at)}. Restore them to bring them back, or force delete to remove them permanently.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-3">
      {[
        ["Session fee", money(t.session_fee)],
        ["Therapy hours", hoursLabel(t.therapy_hours)],
        ["Live since", fmtDate(t.admin_approved_at)],
      ].map(([k, v]) => (
        <div key={k} className="rounded-3xl bg-white p-4 ring-1 ring-slate-200/70">
          <p className="text-xs font-medium text-slate-400">{k}</p>
          <p className="mt-1 truncate text-lg font-extrabold tracking-tight text-slate-900">{v}</p>
        </div>
      ))}
    </div>
  );
}

function DetailPane({ t, tab, a, onApprove, onBack, onFull, onToggleStatus, onDelete, onRestore, onForceDelete }) {
  const live = String(t.status || "").toLowerCase() === "active";
  const isApproved = tab === "approved";
  const isDeletedTab = tab === "deleted";

  return (
    <div className="flex h-full flex-col">
      <div className={`min-h-0 flex-1 overflow-y-auto ${NO_SB}`}>
        <div className={`${a.hero} px-6 pb-6 pt-5 sm:px-8`}>
          <button onClick={onBack} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-slate-500 lg:hidden">
            <Ico d={P.back} /> Back
          </button>
          <div className="flex items-center gap-4">
            <Avatar t={t} size="h-20 w-20 text-2xl" round="rounded-[28px]" />
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-extrabold tracking-tight text-slate-900">{t.name}</h2>
              <p className="truncate text-sm text-slate-500">{t.specialty || "Specialty not added"}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${a.soft}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${a.dot}`} />
                  {TABS.find((x) => x.id === tab).label}
                </span>
                {isApproved && (
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${live ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{live ? "Active" : "Inactive"}</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-2 px-6 sm:px-8">
          <div className="-mt-1 pb-6">
            <StatusCard t={t} tab={tab} a={a} onApprove={onApprove} />
          </div>

          <Block title="Contact and rates">
            <Defs
              rows={[
                ["Email", t.email],
                ["Phone", t.phone],
                ["Session fee", money(t.session_fee)],
                ["Therapy hours", hoursLabel(t.therapy_hours)],
              ]}
            />
          </Block>

          <Block title="About">
            <p className={`line-clamp-3 text-sm leading-relaxed text-slate-600 ${WRAP}`}>{t.about || <span className="text-slate-400">Not added</span>}</p>
          </Block>

          <Block title="Languages"><Chips items={t.languages} /></Block>

          {isApproved && (
            <Block title="Danger zone">
              <div className="rounded-3xl bg-rose-50/60 p-4 ring-1 ring-rose-100">
                <p className="text-sm font-semibold text-rose-900">Manage this therapist</p>
                <p className="mt-1 text-xs text-rose-700/80">
                  Toggle their availability or remove them from the platform. Deleted therapists can be restored later.
                </p>
                <div className="mt-3.5 flex flex-wrap gap-2.5">
                  <button onClick={() => onToggleStatus(t)} className={live ? warnBtn : approveBtn}>
                    <Ico d={P.power} /> {live ? "Set inactive" : "Set active"}
                  </button>
                  <button onClick={() => onDelete(t)} className={dangerBtn}>
                    <Ico d={P.trash} /> Delete
                  </button>
                </div>
              </div>
            </Block>
          )}

          {isDeletedTab && (
            <Block title="Restore or remove">
              <div className="rounded-3xl bg-rose-50/60 p-4 ring-1 ring-rose-100">
                <p className="text-sm font-semibold text-rose-900">Recover this therapist</p>
                <p className="mt-1 text-xs text-rose-700/80">
                  Restoring brings them back into the approved list with their previous status. Force delete permanently removes them and cannot be undone.
                </p>
                <div className="mt-3.5 flex flex-wrap gap-2.5">
                  <button onClick={() => onRestore(t)} className={approveBtn}>
                    <Ico d={P.restore} /> Restore
                  </button>
                  <button onClick={() => onForceDelete(t)} className={dangerBtn}>
                    <Ico d={P.trash} /> Force delete
                  </button>
                </div>
              </div>
            </Block>
          )}

          <div className="pb-6" />
        </div>
      </div>

      <div className="shrink-0 border-t border-slate-200/70 bg-white px-6 py-4 sm:px-8">
        <button
          onClick={() => onFull(t)}
          className="group flex w-full items-center gap-4 rounded-3xl bg-white p-3.5 text-left ring-1 ring-slate-200 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-22px_rgba(15,23,42,0.35)] hover:ring-slate-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-slate-300/50"
        >
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${a.tile}`}>
            <Ico d={P.layers} className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-slate-900">View full details</span>
            <span className="block truncate text-xs text-slate-500">Payout, ID proof, agreement and activity</span>
          </span>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-slate-500 ring-1 ring-slate-200 transition duration-300 group-hover:translate-x-0.5 group-hover:text-slate-900">
            <Ico d={P.chevron} />
          </span>
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Full details dialog (minimal, centred, tabbed)                          */
/* ---------------------------------------------------------------------- */

const FULL_TABS = [
  { id: "overview", label: "Overview" },
  { id: "professional", label: "Professional" },
  { id: "payout", label: "Payout" },
  { id: "documents", label: "Documents" },
  { id: "activity", label: "Activity" },
];

function Group({ title, children }) {
  return (
    <section className="mb-8 last:mb-0">
      <h4 className="mb-3 text-sm font-bold text-slate-900">{title}</h4>
      {children}
    </section>
  );
}

function Fields({ rows }) {
  return (
    <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs font-medium text-slate-400">{k}</dt>
          <dd className={`mt-0.5 text-sm font-semibold text-slate-800 ${WRAP}`}>{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function Pill({ ok, yes = "Yes", no = "No" }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${ok ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-emerald-500" : "bg-slate-400"}`} />
      {ok ? yes : no}
    </span>
  );
}

function ImageCard({ label, path, hint }) {
  const src = fileUrl(path);
  const [failed, setFailed] = useState(false);
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-400">{label}</p>
        {src && (
          <a href={src} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900">
            Open <Ico d={P.external} className="h-3 w-3" />
          </a>
        )}
      </div>
      {src && !failed ? (
        <a href={src} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl bg-slate-50 ring-1 ring-slate-200 transition hover:ring-slate-300">
          <img src={src} alt={label} onError={() => setFailed(true)} className="h-44 w-full object-contain p-2" />
        </a>
      ) : (
        <div className="grid h-44 place-items-center rounded-2xl bg-slate-50 px-4 text-center text-sm text-slate-400 ring-1 ring-slate-200">
          {src ? "Couldn't load the image" : "Not uploaded"}
        </div>
      )}
      {hint && <p className="mt-1.5 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function FullDetails({ t, onClose, onApprove, onToggleStatus, onDelete, onRestore, onForceDelete }) {
  const [on, setOn] = useState(false);
  const [tabF, setTabF] = useState("overview");
  const [reveal, setReveal] = useState(false);
  useEscape(onClose);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const id = requestAnimationFrame(() => setOn(true));
    return () => {
      document.body.style.overflow = prev;
      cancelAnimationFrame(id);
    };
  }, []);

  const isDeletedRow = isDeleted(t);
  // A deleted therapist keeps onboarding_status "approved" on the server,
  // so show them under the "deleted" stage here.
  const state = isDeletedRow ? "deleted" : stateOf(t);
  const meta = TABS.find((x) => x.id === state) || TABS[0];
  const live = String(t.status || "").toLowerCase() === "active";
  const audio = fileUrl(t.audio_intro);
  const checks = checklistOf(t);
  const acct = t.account_number ? String(t.account_number) : "";
  const shownAcct = !acct ? "—" : reveal ? acct : `${"•".repeat(Math.max(acct.length - 4, 0))}${acct.slice(-4)}`;
  const activeIdx = FULL_TABS.findIndex((x) => x.id === tabF);

  return (
    <div
      className={`${FONT} fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/25 backdrop-blur-sm transition-opacity duration-200 sm:items-center sm:p-6 ${on ? "opacity-100" : "opacity-0"}`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`${t.name} details`}
    >
      <div
        className={`flex w-full max-w-3xl flex-col overflow-hidden bg-white shadow-[0_40px_100px_-30px_rgba(15,23,42,0.45)] ring-1 ring-slate-200/70 transition duration-200 sm:max-h-[88vh] sm:rounded-3xl ${
          on ? "translate-y-0 scale-100 opacity-100" : "translate-y-2 scale-[0.98] opacity-0"
        }`}
      >
        {/* Header */}
        <div className="px-6 pt-6 sm:px-8">
          <div className="flex items-start gap-4">
            <Avatar t={t} size="h-14 w-14 text-lg" round="rounded-2xl" />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-xl font-extrabold tracking-tight text-slate-900">{t.name}</h2>
              <p className="truncate text-sm text-slate-500">{t.specialty || "Specialty not added"}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${meta.a.soft}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${meta.a.dot}`} />
                  {meta.label}
                </span>
                {state === "approved" && (
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${live ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{live ? "Active" : "Inactive"}</span>
                )}
                <span className="text-xs text-slate-400">ID #{t.id}</span>
              </div>
            </div>
            <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-900">
              <Ico d={P.close} />
            </button>
          </div>

          {/* Tabs */}
          <div role="tablist" aria-label="Details sections" className={`-mx-2 mt-5 flex gap-1 overflow-x-auto border-b border-slate-200/80 px-2 ${NO_SB}`}>
            {FULL_TABS.map((x, i) => {
              const sel = x.id === tabF;
              return (
                <button
                  key={x.id}
                  role="tab"
                  aria-selected={sel}
                  onClick={() => setTabF(x.id)}
                  className={`relative shrink-0 px-3 py-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 ${sel ? "text-slate-900" : "text-slate-400 hover:text-slate-600"}`}
                >
                  {x.label}
                  <span aria-hidden="true" className={`absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-slate-900 transition-opacity ${sel ? "opacity-100" : "opacity-0"}`} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div key={tabF} role="tabpanel" className={`min-h-0 flex-1 overflow-y-auto px-6 py-6 sm:min-h-[380px] sm:px-8 ${NO_SB}`}>
          {tabF === "overview" && (
            <>
              <Group title="Contact and rates">
                <Fields
                  rows={[
                    ["Email", t.email],
                    ["Phone", t.phone],
                    ["Session fee", money(t.session_fee)],
                    ["Therapy hours", hoursLabel(t.therapy_hours)],
                  ]}
                />
              </Group>
              <Group title="About">
                <p className={`whitespace-pre-line text-sm leading-relaxed text-slate-600 ${WRAP}`}>{t.about || <span className="text-slate-400">Not added</span>}</p>
              </Group>
              <Group title="Audio introduction">
                {audio ? <audio controls src={audio} className="w-full" /> : <span className="text-sm text-slate-400">Not uploaded</span>}
              </Group>
              <Group title="Profile checks">
                <ul className="grid gap-2.5 sm:grid-cols-2">
                  {checks.map((c) => (
                    <li key={c.label} className="flex items-center gap-2.5 text-sm">
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${c.ok ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"}`}>
                        <Ico d={c.ok ? P.check : P.close} className="h-3 w-3" />
                      </span>
                      <span className={c.ok ? "text-slate-700" : "font-semibold text-amber-700"}>{c.label}</span>
                    </li>
                  ))}
                </ul>
              </Group>
            </>
          )}

          {tabF === "professional" && (
            <>
              <Group title="Qualifications and affiliations"><Chips items={t.affiliations} /></Group>
              <Group title="Languages"><Chips items={t.languages} /></Group>
              <Group title="Concerns treated"><Chips items={t.concerns} /></Group>
              <Group title="Issues"><Chips items={t.issues} /></Group>
            </>
          )}

          {tabF === "payout" && (
            <>
              <Group title="UPI">
                <Fields rows={[["UPI ID", t.upi_id]]} />
              </Group>
              <Group title="Bank account">
                <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                  {[
                    ["Bank name", t.bank_name],
                    ["Account holder", t.account_holder_name],
                    ["IFSC code", t.ifsc_code],
                    ["Branch", t.branch],
                  ].map(([k, v]) => (
                    <div key={k} className="min-w-0">
                      <dt className="text-xs font-medium text-slate-400">{k}</dt>
                      <dd className={`mt-0.5 text-sm font-semibold text-slate-800 ${WRAP}`}>{v || "—"}</dd>
                    </div>
                  ))}
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-slate-400">Account number</dt>
                    <dd className="mt-0.5 flex items-center gap-2 text-sm font-semibold text-slate-800">
                      <span className={`tabular-nums ${WRAP}`}>{shownAcct}</span>
                      {acct && (
                        <button
                          type="button"
                          onClick={() => setReveal((v) => !v)}
                          aria-label={reveal ? "Hide account number" : "Show account number"}
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Ico d={reveal ? P.eyeOff : P.eye} className="h-4 w-4" />
                        </button>
                      )}
                    </dd>
                  </div>
                </dl>
              </Group>
              <Group title="Payment QR code">
                <div className="max-w-xs">
                  <ImageCard label="QR code" path={t.qr_code} />
                </div>
              </Group>
            </>
          )}

          {tabF === "documents" && (
            <>
              <Group title="ID proof">
                <div className="mb-5">
                  <Fields rows={[["Type", idLabel(t.id_proof_type)]]} />
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <ImageCard label="Front" path={t.id_proof_front} hint={t.id_proof_type ? `${idLabel(t.id_proof_type)} front image` : undefined} />
                  <ImageCard label="Back" path={t.id_proof_back} hint={t.id_proof_type ? `${idLabel(t.id_proof_type)} back image` : undefined} />
                </div>
              </Group>
              <Group title="Profile photo">
                <div className="max-w-xs">
                  <ImageCard label="Photo" path={t.photo} />
                </div>
              </Group>
            </>
          )}

          {tabF === "activity" && (
            <>
              <Group title="Agreement">
                <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-slate-400">Status</dt>
                    <dd className="mt-1"><Pill ok={!!t.agreement_accepted} yes="Accepted" no="Not accepted" /></dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-400">Signature</dt>
                    <dd className={`mt-0.5 text-sm font-semibold italic text-slate-800 ${WRAP}`}>{t.agreement_signature || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-400">Accepted on</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-800">{fmtDateTime(t.agreement_accepted_at)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-400">IP address</dt>
                    <dd className="mt-0.5 text-sm font-semibold tabular-nums text-slate-800">{t.agreement_ip || "—"}</dd>
                  </div>
                </dl>
              </Group>
              <Group title="Onboarding">
                <Fields
                  rows={[
                    ["Stage", TABS.find((x) => x.id === stateOf(t))?.label || t.onboarding_status],
                    ["Profile step", t.profile_step != null ? `${t.profile_step} of 5` : "—"],
                    ["Account status", t.status ? String(t.status).charAt(0).toUpperCase() + String(t.status).slice(1) : "—"],
                    ["Profile completed", fmtDateTime(t.profile_completed_at)],
                    ["Approved on", fmtDateTime(t.admin_approved_at)],
                    ["Approved by", t.admin_approved_by ? `Admin #${t.admin_approved_by}` : "—"],
                  ]}
                />
                {t.rejection_reason && <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">Rejection reason: {t.rejection_reason}</p>}
              </Group>
              <Group title="Record">
                <Fields
                  rows={[
                    ["Registered", fmtDateTime(t.created_at)],
                    ["Last updated", fmtDateTime(t.updated_at)],
                    ["User ID", t.user_id != null ? String(t.user_id) : "—"],
                    ...(isDeletedRow ? [["Deleted on", fmtDateTime(t.deleted_at)]] : []),
                  ]}
                />
              </Group>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 bg-white px-6 py-4 sm:px-8">
          <div className="flex items-center gap-2">
            <button onClick={onClose} className={softBtn}>
              Close
            </button>
            <span className="hidden text-xs text-slate-400 sm:inline">
              {activeIdx + 1} of {FULL_TABS.length}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {state === "profile_completed" && onApprove && (
              <button onClick={() => onApprove(t)} className={approveBtn}>
                <Ico d={P.check} /> Approve therapist
              </button>
            )}
            {state === "approved" && (
              <>
                <button onClick={() => onToggleStatus(t)} className={live ? warnBtn : approveBtn}>
                  <Ico d={P.power} /> {live ? "Set inactive" : "Set active"}
                </button>
                <button onClick={() => onDelete(t)} className={`${softBtn} !text-rose-600 hover:!bg-rose-50`}>
                  <Ico d={P.trash} /> Delete
                </button>
              </>
            )}
            {state === "deleted" && (
              <>
                <button onClick={() => onForceDelete(t)} className={`${softBtn} !text-rose-600 hover:!bg-rose-50`}>
                  <Ico d={P.trash} /> Force delete
                </button>
                <button onClick={() => onRestore(t)} className={approveBtn}>
                  <Ico d={P.restore} /> Restore
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* States                                                                  */
/* ---------------------------------------------------------------------- */

const EMPTY = {
  pending: { icon: ICONS.clock, title: "No one is waiting on a profile", text: "Newly invited therapists appear here until they finish setting up." },
  profile_completed: { icon: ICONS.shield, title: "Nothing to review", text: "When a therapist completes their profile, they'll show up here." },
  approved: { icon: ICONS.badge, title: "No approved therapists yet", text: "Approved therapists appear here." },
  deleted: { icon: ICONS.trash, title: "No deleted therapists", text: "Therapists you remove will show up here so you can restore them." },
};

function Centered({ icon, title, text, action }) {
  return (
    <div className="grid place-items-center px-6 py-20 text-center">
      <div>
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-white text-slate-400 ring-1 ring-slate-200">
          <Ico d={icon} className="h-6 w-6" />
        </span>
        <p className="mt-4 text-base font-bold text-slate-900">{title}</p>
        {text && <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">{text}</p>}
        {action}
      </div>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-2 p-3">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex animate-pulse items-center gap-3.5 rounded-2xl px-3.5 py-3">
          <div className="h-11 w-11 rounded-full bg-slate-200/70" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-1/2 rounded bg-slate-200/70" />
            <div className="h-3 w-1/3 rounded bg-slate-200/70" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Page                                                                    */
/* ---------------------------------------------------------------------- */

export default function TherapistsPage() {
  const [list, setList] = useState([]);
  const [deletedList, setDeletedList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletedLoading, setDeletedLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletedError, setDeletedError] = useState("");

  const [tab, setTab] = useState("pending");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("oldest");
  const [selectedId, setSelectedId] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [fullT, setFullT] = useState(null);

  const [approveT, setApproveT] = useState(null);
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState("");
  const [doneT, setDoneT] = useState(null);
  const [toast, setToast] = useState(null);

  const [statusTarget, setStatusTarget] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreError, setRestoreError] = useState("");

  const [forceTarget, setForceTarget] = useState(null);
  const [forceBusy, setForceBusy] = useState(false);
  const [forceError, setForceError] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const json = await api("/admin/therapists");
      const data = Array.isArray(json.data) ? json.data : [];
      // Deleted therapists live in the Deleted tab only.
      setList(data.filter((t) => !isDeleted(t)));
    } catch (err) {
      if (err.status !== 401) setError(err.message || "Couldn't load therapists. Try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDeleted = useCallback(async (silent = false) => {
    if (!silent) setDeletedLoading(true);
    setDeletedError("");
    try {
      const json = await api("/admin/therapists/deleted");
      setDeletedList(Array.isArray(json.data) ? json.data : []);
    } catch (err) {
      if (err.status !== 401) setDeletedError(err.message || "Couldn't load deleted therapists. Try again.");
    } finally {
      setDeletedLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    loadDeleted();
  }, [load, loadDeleted]);

  const clearToast = useCallback(() => setToast(null), []);
  const notify = (msg, type = "success") => setToast({ msg, type, id: Date.now() });

  const counts = useMemo(() => {
    const c = { pending: 0, profile_completed: 0, approved: 0, deleted: deletedList.length };
    list.forEach((t) => {
      const s = stateOf(t);
      if (c[s] !== undefined) c[s] += 1;
    });
    return c;
  }, [list, deletedList]);

  const rows = useMemo(() => {
    const source = tab === "deleted" ? deletedList : list;
    const term = q.trim().toLowerCase();
    const out = source.filter((t) => {
      if (tab !== "deleted" && stateOf(t) !== tab) return false;
      if (!term) return true;
      return [t.name, t.email, t.phone, t.specialty].some((v) => (v || "").toLowerCase().includes(term));
    });
    out.sort((a, b) => {
      if (sort === "name") return String(a.name || "").localeCompare(String(b.name || ""));
      const key = tab === "deleted" ? "deleted_at" : "created_at";
      const da = new Date(a[key] || 0).getTime();
      const db = new Date(b[key] || 0).getTime();
      return sort === "oldest" ? da - db : db - da;
    });
    return out;
  }, [list, deletedList, tab, q, sort]);

  const meta = TABS.find((t) => t.id === tab);
  const a = meta.a;
  const selected = rows.find((t) => t.id === selectedId) || rows[0] || null;
  const busy = tab === "deleted" ? deletedLoading : loading;
  const activeError = tab === "deleted" ? deletedError : error;
  const retry = () => (tab === "deleted" ? loadDeleted() : load());

  const changeTab = (id) => {
    setTab(id);
    setSort(TABS.find((t) => t.id === id)?.sort || "newest");
    setSelectedId(null);
    setDetailOpen(false);
    if (id === "deleted") loadDeleted(true);
  };

  const openApprove = (t) => {
    setApproveError("");
    setFullT(null);
    setApproveT(t);
  };

  const approve = async () => {
    if (!approveT) return;
    setApproving(true);
    setApproveError("");
    try {
      const json = await api(`/admin/therapists/${approveT.id}/approve`, { method: "POST" });
      const patch = {
        onboarding_status: "approved",
        status: "active",
        admin_approved_at: new Date().toISOString(),
        ...(json?.data && typeof json.data === "object" ? json.data : {}),
      };
      setList((l) => l.map((x) => (x.id === approveT.id ? { ...x, ...patch } : x)));
      setDoneT({ ...approveT, ...patch });
      setApproveT(null);
      setSelectedId(null);
      setDetailOpen(false);
      load(true);
    } catch (err) {
      if (err.status !== 401) setApproveError(err.message || "Couldn't approve this therapist. Try again.");
    } finally {
      setApproving(false);
    }
  };

  const openStatus = (t) => {
    setStatusError("");
    setFullT(null);
    setStatusTarget(t);
  };

  const toggleStatus = async () => {
    if (!statusTarget) return;
    setStatusBusy(true);
    setStatusError("");
    const nextStatus = String(statusTarget.status || "").toLowerCase() === "active" ? "inactive" : "active";
    try {
      const json = await api(`/admin/therapists/${statusTarget.id}/status`, {
        method: "PUT",
        body: { status: nextStatus },
      });
      const patch = {
        status: nextStatus,
        ...(json?.data && typeof json.data === "object" ? json.data : {}),
      };
      setList((l) => l.map((x) => (x.id === statusTarget.id ? { ...x, ...patch } : x)));
      setStatusTarget(null);
      notify(json?.message || `Therapist set ${nextStatus}.`);
      load(true);
    } catch (err) {
      if (err.status !== 401) setStatusError(err.message || "Couldn't change status. Try again.");
    } finally {
      setStatusBusy(false);
    }
  };

  /* ---- Delete (soft) → appears in Deleted tab ---- */

  const openDelete = (t) => {
    setDeleteError("");
    setFullT(null);
    setDeleteTarget(t);
  };

  const removeTherapist = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      const json = await api(`/admin/therapists/${deleteTarget.id}`, { method: "DELETE" });

      // Move to the Deleted tab right away so the count and list update instantly.
      const removed = {
        ...deleteTarget,
        ...(json?.data && typeof json.data === "object" ? json.data : {}),
        deleted_at: json?.data?.deleted_at || new Date().toISOString(),
      };
      setList((l) => l.filter((x) => x.id !== removed.id));
      setDeletedList((l) => [removed, ...l.filter((x) => x.id !== removed.id)]);

      if (selectedId === removed.id) {
        setSelectedId(null);
        setDetailOpen(false);
      }
      setDeleteTarget(null);
      notify(json?.message || "Therapist deleted.");

      // Sync with the server in the background.
      load(true);
      loadDeleted(true);
    } catch (err) {
      if (err.status !== 401) setDeleteError(err.message || "Couldn't delete. Try again.");
    } finally {
      setDeleteBusy(false);
    }
  };

  /* ---- Restore → back to the main list ---- */

  const openRestore = (t) => {
    setRestoreError("");
    setFullT(null);
    setRestoreTarget(t);
  };

  const restoreTherapist = async () => {
    if (!restoreTarget) return;
    setRestoreBusy(true);
    setRestoreError("");
    try {
      const json = await api(`/admin/therapists/${restoreTarget.id}/restore`, { method: "POST" });
      const patched = {
        ...restoreTarget,
        ...(json?.data && typeof json.data === "object" ? json.data : {}),
        deleted_at: null,
      };
      setDeletedList((l) => l.filter((x) => x.id !== restoreTarget.id));
      setList((l) => {
        const exists = l.some((x) => x.id === patched.id);
        return exists ? l.map((x) => (x.id === patched.id ? { ...x, ...patched } : x)) : [...l, patched];
      });
      if (selectedId === restoreTarget.id) {
        setSelectedId(null);
        setDetailOpen(false);
      }
      setRestoreTarget(null);
      notify(json?.message || "Therapist restored.");
      load(true);
      loadDeleted(true);
    } catch (err) {
      if (err.status !== 401) setRestoreError(err.message || "Couldn't restore. Try again.");
    } finally {
      setRestoreBusy(false);
    }
  };

  /* ---- Force delete (permanent) ---- */

  const openForce = (t) => {
    setForceError("");
    setFullT(null);
    setForceTarget(t);
  };

  const forceDeleteTherapist = async () => {
    if (!forceTarget) return;
    setForceBusy(true);
    setForceError("");
    try {
      const json = await api(`/admin/therapists/${forceTarget.id}/force`, { method: "DELETE" });
      setDeletedList((l) => l.filter((x) => x.id !== forceTarget.id));
      setList((l) => l.filter((x) => x.id !== forceTarget.id)); // keep in sync
      if (selectedId === forceTarget.id) {
        setSelectedId(null);
        setDetailOpen(false);
      }
      setForceTarget(null);
      notify(json?.message || "Therapist permanently deleted.");
      loadDeleted(true);
      load(true);
    } catch (err) {
      if (err.status !== 401) setForceError(err.message || "Couldn't permanently delete. Try again.");
    } finally {
      setForceBusy(false);
    }
  };

  const waitingLong = tab === "pending" ? rows.filter((t) => (daysSince(t.created_at) ?? 0) >= STALE_AFTER_DAYS).length : 0;
  const sub =
    tab === "deleted"
      ? meta.desc
      : waitingLong > 0
      ? `${waitingLong} ${waitingLong === 1 ? "therapist has" : "therapists have"} been waiting over a week. A quick call or email usually helps.`
      : meta.desc;

  return (
    <div className={`${FONT} mx-auto max-w-[1600px] antialiased`}>
      <div className={`rounded-[40px] ${a.page} p-3 transition-colors duration-500 sm:p-6`}>
        <header className="flex flex-col gap-4 px-2 pb-6 pt-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-[34px]">Therapists</h1>
            <p className="mt-1.5 max-w-xl text-sm text-slate-500">{sub}</p>
          </div>
          <div className="relative w-full sm:w-80">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
              <Ico d={P.search} />
            </span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, email, phone…"
              className="w-full rounded-full bg-white py-3 pl-11 pr-4 text-sm text-slate-800 shadow-[0_8px_24px_-14px_rgba(15,23,42,0.25)] ring-1 ring-slate-200 outline-none transition placeholder:text-slate-400 focus:ring-2 focus:ring-slate-400"
            />
          </div>
        </header>

        <StatTabs tab={tab} setTab={changeTab} counts={counts} loading={busy} />

        <div key={tab} role="tabpanel" className="mt-5 grid overflow-hidden rounded-[32px] bg-white/60 ring-1 ring-slate-200/70 backdrop-blur lg:h-[calc(100vh-390px)] lg:min-h-[560px] lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)]">
          <div className="flex min-h-[320px] min-w-0 flex-col border-slate-200/70 lg:border-r">
            <div className="flex items-center justify-between px-5 pb-1 pt-4">
              <p className="text-sm font-semibold text-slate-500">
                {busy ? "Loading…" : `${rows.length} ${rows.length === 1 ? "therapist" : "therapists"}`}
              </p>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                aria-label="Sort therapists"
                className="rounded-full bg-transparent py-1 pl-2 pr-6 text-sm font-semibold text-slate-600 outline-none hover:bg-white focus:ring-2 focus:ring-slate-300"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="name">Name A–Z</option>
              </select>
            </div>
            <div className={`min-h-0 flex-1 overflow-y-auto ${NO_SB}`}>
              {busy ? (
                <ListSkeleton />
              ) : activeError && rows.length === 0 ? (
                <Centered
                  icon={P.alert}
                  title={activeError}
                  action={
                    <button onClick={retry} className={`${softBtn} mt-5`}>
                      Try again
                    </button>
                  }
                />
              ) : rows.length === 0 ? (
                q ? (
                  <Centered icon={P.search} title="No matches" text="Try a different name, email or phone number." />
                ) : (
                  <Centered {...EMPTY[tab]} />
                )
              ) : (
                <TherapistList
                  rows={rows}
                  tab={tab}
                  selectedId={selected?.id}
                  a={a}
                  onSelect={(id) => {
                    setSelectedId(id);
                    setDetailOpen(true);
                  }}
                />
              )}
            </div>
          </div>

          <section
            className={`min-w-0 overflow-hidden bg-white lg:bg-white/80 ${
              detailOpen && selected ? "fixed inset-0 z-40 lg:static" : "hidden lg:block"
            }`}
          >
            {selected ? (
              <DetailPane
                t={selected}
                tab={tab}
                a={a}
                onApprove={openApprove}
                onBack={() => setDetailOpen(false)}
                onFull={setFullT}
                onToggleStatus={openStatus}
                onDelete={openDelete}
                onRestore={openRestore}
                onForceDelete={openForce}
              />
            ) : (
              !busy && !activeError && <Centered icon={P.users} title="Select a therapist" text="Their full profile will appear here." />
            )}
          </section>
        </div>
      </div>

      {fullT && (
        <FullDetails
          t={fullT}
          onClose={() => setFullT(null)}
          onApprove={openApprove}
          onToggleStatus={openStatus}
          onDelete={openDelete}
          onRestore={openRestore}
          onForceDelete={openForce}
        />
      )}

      {approveT && <ApproveDialog t={approveT} busy={approving} error={approveError} onCancel={() => setApproveT(null)} onConfirm={approve} />}

      {doneT && (
        <ApprovedDialog
          t={doneT}
          onClose={() => {
            setDoneT(null);
            notify("Therapist approved successfully.");
          }}
          onViewApproved={() => {
            setDoneT(null);
            changeTab("approved");
            notify("Therapist approved successfully.");
          }}
        />
      )}

      <ConfirmDialog
        open={!!statusTarget}
        title={
          statusTarget && String(statusTarget.status || "").toLowerCase() === "active"
            ? `Set ${statusTarget.name} to inactive?`
            : `Set ${statusTarget?.name || ""} to active?`
        }
        text={
          statusTarget && String(statusTarget.status || "").toLowerCase() === "active"
            ? "They'll stop appearing as live and won't receive new sessions."
            : "They'll become live again and can start accepting sessions."
        }
        confirmLabel={statusTarget && String(statusTarget.status || "").toLowerCase() === "active" ? "Set inactive" : "Set active"}
        tone={statusTarget && String(statusTarget.status || "").toLowerCase() === "active" ? "warn" : "success"}
        icon={P.power}
        busy={statusBusy}
        error={statusError}
        onCancel={() => setStatusTarget(null)}
        onConfirm={toggleStatus}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title={`Delete ${deleteTarget?.name || "this therapist"}?`}
        text="They'll be removed from the platform. You can restore them later from the Deleted tab."
        confirmLabel="Delete"
        tone="danger"
        icon={P.trash}
        busy={deleteBusy}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={removeTherapist}
      />

      <ConfirmDialog
        open={!!restoreTarget}
        title={`Restore ${restoreTarget?.name || "this therapist"}?`}
        text="They'll move back into the approved list with their previous status."
        confirmLabel="Restore"
        tone="success"
        icon={P.restore}
        busy={restoreBusy}
        error={restoreError}
        onCancel={() => setRestoreTarget(null)}
        onConfirm={restoreTherapist}
      />

      <ConfirmDialog
        open={!!forceTarget}
        title={`Permanently delete ${forceTarget?.name || "this therapist"}?`}
        text="This action cannot be undone. All their data will be removed from the server."
        confirmLabel="Force delete"
        tone="danger"
        icon={P.trash}
        busy={forceBusy}
        error={forceError}
        onCancel={() => setForceTarget(null)}
        onConfirm={forceDeleteTherapist}
      />

      <Toast toast={toast} onDone={clearToast} />
    </div>
  );
}