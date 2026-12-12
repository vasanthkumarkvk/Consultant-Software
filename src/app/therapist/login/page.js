"use client";

// src/app/therapist/login/page.js
// URL: /therapist/login
// Self-contained: no other files needed.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { appFont as figtree } from "@/app/fonts";


const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";
const LOGIN_PATH = "/therapist/login";
const TOKEN_KEY = "therapist_token";
const USER_KEY = "therapist_user";

const EYE = "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 15a3 3 0 100-6 3 3 0 000 6z";
const EYE_OFF = "M17.9 17.9A10.1 10.1 0 0112 20c-7 0-11-8-11-8a18.5 18.5 0 015.1-5.9M9.9 4.2A9.1 9.1 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.2 3.2M1 1l22 22";

function Ico({ d, className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export default function TherapistLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Already signed in -> go to the dashboard
  useEffect(() => {
    if (localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY)) {
      router.replace("/therapist/dashboard");
    }
  }, [router]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");

    try {
      const res = await fetch(`${API}${LOGIN_PATH}`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ login: email.trim(), password }),
      });

      const text = await res.text();
      let json = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        json = {};
      }

      if (!res.ok || json.status === false) {
        const firstError = json.errors ? Object.values(json.errors).flat()[0] : null;
        throw new Error(firstError || json.message || "Invalid email or password.");
      }

      // API response: { status, message, token, user: {...}, therapist: {...} }
      const token = json.token;
      if (!token) throw new Error("Login worked but no token was returned by the API.");

      // Merge user (email, username, role) + therapist (specialty, status, onboarding_status, ...)
      // into one object. therapist.id / therapist.name win over user's.
      const profile = { ...(json.user || {}), ...(json.therapist || {}), user_id: json.user?.id };

      [localStorage, sessionStorage].forEach((s) => {
        s.removeItem(TOKEN_KEY);
        s.removeItem(USER_KEY);
      });
      const store = remember ? localStorage : sessionStorage;
      store.setItem(TOKEN_KEY, token);
      store.setItem(USER_KEY, JSON.stringify(profile));

      router.replace("/therapist/dashboard");
    } catch (err) {
      setError(err.message || "Couldn't sign in. Try again.");
      setBusy(false);
    }
  };

  return (
    <main className={`${figtree.className} relative grid min-h-screen place-items-center overflow-hidden bg-primary-light/40 p-4 antialiased`}>

      <div className="relative w-full max-w-[420px] rounded-[32px] bg-white p-8 shadow-[0_30px_90px_-30px_rgba(15,23,42,0.25)] ring-1 ring-slate-200/70 sm:p-10">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary-light text-lg font-extrabold text-primary-dark">+</span>
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-slate-900">Therapist login</h1>
        <p className="mt-1.5 text-sm text-slate-500">Sign in to manage your profile and sessions.</p>

        <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
          <label className="block">
            <span className="text-xs font-semibold text-slate-500">Email or username</span>
            <input
              type="text"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email or username"
              className="mt-1.5 w-full rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-primary"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-slate-500">Password</span>
            <div className="relative mt-1.5">
              <input
                type={show ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your password"
                className="w-full rounded-2xl bg-slate-50 py-3 pl-4 pr-12 text-sm text-slate-800 outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-primary"
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700"
              >
                <Ico d={show ? EYE_OFF : EYE} />
              </button>
            </div>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-600">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-primary-dark" />
            Keep me signed in
          </label>

          {error && (
            <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || !email || !password}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-slate-900 shadow-[0_8px_20px_-8px_rgba(149,139,217,0.6)] transition hover:bg-primary-dark hover:text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Signing in…
              </>
            ) : (
              "Sign in"
            )}
          </button>
        </form>
      </div>
    </main>
  );
}