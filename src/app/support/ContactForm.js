"use client";

// src/app/support/ContactForm.js
// Builds an email to the support team (there's no support API yet). The patient's name and
// number are filled in when they're logged in.

import { useState } from "react";
import { useAuth } from "@/components/layout/DockNav";

const TOPICS = ["Booking", "Payment or refund", "Change or cancel a session", "Login or OTP", "Something else"];
const field = "w-full rounded-xl px-4 py-3 text-[15px] outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:ring-2 focus:ring-teal-600";

export default function ContactForm({ email }) {
  const { user } = useAuth();
  const [topic, setTopic] = useState(TOPICS[0]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const shownName = name || (user?.name && user.name.toLowerCase() !== "patient" ? user.name : "");
  const phone = user?.phone ? `+${String(user.phone).replace(/^\+/, "")}` : "";

  const send = (e) => {
    e.preventDefault();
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
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <button type="submit" className="w-full rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white transition hover:bg-teal-800">
        Write email
      </button>
    </form>
  );
}