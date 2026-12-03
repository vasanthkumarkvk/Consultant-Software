"use client";

// src/app/support/ContactForm.js
// Builds an email to the support team (there's no support API yet).
// Only logged-in patients can send a message. Logged-out visitors get a "Log in" button
// that opens the OTP login modal (from DockNav). Name and number are filled in automatically.

import { useState } from "react";
import { useAuth } from "@/components/layout/DockNav";

const TOPICS = ["Booking", "Payment or refund", "Change or cancel a session", "Login or OTP", "Something else"];
const field = "w-full rounded-xl px-4 py-3 text-[15px] outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:ring-2 focus:ring-teal-600";

export default function ContactForm({ email }) {
  const { ready, isLoggedIn, user, openLogin } = useAuth();

  const [topic, setTopic] = useState(TOPICS[0]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const shownName = name || (user?.name && String(user.name).toLowerCase() !== "patient" ? user.name : "");
  const phone = user?.phone ? `+${String(user.phone).replace(/^\+/, "")}` : "";

  // still reading the saved session: placeholder so the login card doesn't flash
  if (!ready) {
    return (
      <div className="mt-5 space-y-4" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />
        ))}
      </div>
    );
  }

  // not logged in: no form, a button that opens the OTP login modal
  if (!isLoggedIn) {
    return (
      <div className="mt-5 rounded-2xl bg-slate-50 p-6 text-center ring-1 ring-slate-200/80">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-teal-50 text-teal-700">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
            <path d="M5 11h14v10H5zM8 11V7a4 4 0 118 0v4" />
          </svg>
        </span>
        <p className="mt-3 text-base font-semibold text-slate-900">Please log in to contact support</p>
        <p className="mt-1 text-sm text-slate-500">We need to know who you are so we can find your bookings and payments quickly.</p>
        <button
          type="button"
          onClick={() => openLogin()}
          className="mt-4 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          Log in
        </button>
      </div>
    );
  }

  const send = (e) => {
    e.preventDefault();
    if (!isLoggedIn) return openLogin(); // safety net
    if (message.trim().length < 10) return setError("Tell us a little more (at least 10 characters).");
    setError("");
    const details = [shownName && `Name: ${shownName}`, phone && `Mobile: ${phone}`].filter(Boolean);
    const body = message.trim() + (details.length ? `\n\n—\n${details.join("\n")}` : "");
    window.location.href = `mailto:${email}?subject=${encodeURIComponent(`[${topic}] Help needed`)}&body=${encodeURIComponent(body)}`;
  };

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
          placeholder="Tell us what happened. Add the booking date or payment ID if you have it."
          className={`${field} resize-none`}
        />
      </label>
      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      <button type="submit" className="w-full rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white transition hover:bg-teal-800">
        Write email
      </button>
    </form>
  );
}