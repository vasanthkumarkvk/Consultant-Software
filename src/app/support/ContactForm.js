"use client";

// src/app/support/ContactForm.js
// Sends the patient's support message to the API:
//   POST /api/patient/support   body { name, subject, message }   (Patient Bearer token)
// The patient's name is filled in when they're logged in.

import { useState } from "react";
import { useAuth } from "@/components/layout/DockNav";

const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";

// Change these if your patient login stores the token under a different key.
const TOKEN_KEYS = ["patient_token", "medicore_patient_token", "auth_token"];
const getToken = () => {
  for (const k of TOKEN_KEYS) {
    const v = localStorage.getItem(k) || sessionStorage.getItem(k);
    if (v) return v;
  }
  return "";
};

const TOPICS = ["Booking", "Payment or refund", "Change or cancel a session", "Login or OTP", "Something else"];
const field = "w-full rounded-xl px-4 py-3 text-[15px] outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:ring-2 focus:ring-primary";

export default function ContactForm({ email }) {
  const { user } = useAuth();
  const [topic, setTopic] = useState(TOPICS[0]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const shownName = name || (user?.name && user.name.toLowerCase() !== "patient" ? user.name : "");

  const send = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!shownName.trim()) return setError("Please enter your name.");
    if (message.trim().length < 10) return setError("Tell us a little more (at least 10 characters).");
    setError("");
    setBusy(true);

    try {
      const res = await fetch(`${API}/patient/support`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ name: shownName.trim(), subject: topic, message: message.trim() }),
      });

      if (res.status === 401) {
        setError("Please log in again to send a message.");
        return;
      }

      const text = await res.text();
      let json = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {}

      // API answers { status: "success", message: "...", data: {...} }
      const ok = res.ok && json.status !== false && json.status !== "error" && json.status !== "fail";
      if (!ok) {
        const first = json.errors ? Object.values(json.errors)[0] : null;
        throw new Error((Array.isArray(first) ? first[0] : first) || json.message || "Couldn't send your message. Please try again.");
      }

      setSent(true);
      setMessage("");
      setTopic(TOPICS[0]);
    } catch (err) {
      setError(err?.message || "Couldn't send your message. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div role="status" className="mt-5 rounded-2xl bg-emerald-50 p-5 text-center ring-1 ring-emerald-100">
        <p className="text-base font-bold text-emerald-900">Message sent</p>
        <p className="mt-1 text-sm text-emerald-800">Thanks for reaching out. Our support team will get back to you soon.</p>
        <button type="button" onClick={() => setSent(false)} className="mt-4 text-sm font-semibold text-emerald-800 underline">
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={send} className="mt-5 space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-slate-700">Your name</span>
        <input value={shownName} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Full name" className={field} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-slate-700">What is it about?</span>
        <select value={topic} onChange={(e) => setTopic(e.target.value)} className={`${field} bg-white`}>
          {TOPICS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-slate-700">Message</span>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={4}
          maxLength={1000}
          placeholder="Tell us what happened. Add the booking date or payment ID if you have it."
          className={`${field} resize-none`}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-xl bg-primary py-3 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Sending…" : "Send message"}
      </button>
      {email && (
        <p className="text-center text-xs text-slate-400">
          Prefer email?{" "}
          <a href={`mailto:${email}`} className="font-semibold text-slate-600 underline">
            {email}
          </a>
        </p>
      )}
    </form>
  );
}