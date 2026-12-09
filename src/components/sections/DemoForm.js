"use client";

import { useState } from "react";
import Icon from "@/components/ui/Icon";
import { content, sizes, states } from "@/data/site";

export default function DemoForm() {
  const [data, setData] = useState({ email: "", phone: "", size: "", state: "" });
  const [sent, setSent] = useState(false);

  const set = (key) => (e) => setData({ ...data, [key]: e.target.value });

  const submit = (e) => {
    e.preventDefault();
    // TODO: send `data` to your Laravel / API endpoint
    console.log(data);
    setSent(true);
  };

  const field =
    "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15";

  return (
    <div
      id="contact"
      className="rounded-3xl border border-slate-200 bg-white p-7 shadow-[0_24px_60px_-24px_rgba(15,40,50,0.25)] sm:p-8"
    >
      {sent ? (
        <div className="py-10 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary-light text-primary-dark">
            <Icon d="M5 13l4 4L19 7" className="h-6 w-6" />
          </span>
          <h3 className="mt-5 text-xl font-bold text-slate-900">Request received</h3>
          <p className="mt-2 text-sm text-slate-500">
            Our team will reach out within one business day to schedule your walkthrough.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <h3 className="text-xl font-bold tracking-tight text-slate-900">
              See {content.brand} in action
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Get a personalised walkthrough for your hospital size and needs.
            </p>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Work email *</span>
            <input
              type="email"
              required
              value={data.email}
              onChange={set("email")}
              placeholder="you@hospital.com"
              className={field}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">Phone number *</span>
            <input
              type="tel"
              required
              value={data.phone}
              onChange={set("phone")}
              placeholder="+91 98765 43210"
              className={field}
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Hospital size *</span>
              <select required value={data.size} onChange={set("size")} className={field}>
                <option value="">Select</option>
                {sizes.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">State</span>
              <select value={data.state} onChange={set("state")} className={field}>
                <option value="">Select state</option>
                {states.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="submit"
            className="group flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white"
          >
            Book a Free Demo
            <span className="transition-transform group-hover:translate-x-1">→</span>
          </button>

          <p className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
            <Icon d="M5 13l4 4L19 7" className="h-3.5 w-3.5 text-primary-dark" />
            No credit card · Setup in 24 hours
          </p>
        </form>
      )}
    </div>
  );
}