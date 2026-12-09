"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { appFont as inter } from "@/app/fonts";
import Icon from "@/components/ui/Icon";


const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";

const EMPTY_FORM = {
  job_id: "",
  // personal
  first_name: "",
  last_name: "",
  email: "",
  country_code: "+91",
  mobile: "",
  // address
  street: "",
  city: "",
  state: "",
  zip: "",
  country: "India",
  // professional
  current_job_title: "",
  experience_years: "",
  highest_qualification: "",
  current_salary: "",
  expected_salary: "",
  // social
  linkedin: "",
  facebook: "",
  twitter: "",
};

const COUNTRY_CODES = ["+91", "+1", "+44", "+61", "+65", "+971"];
const MAX_RESUME_MB = 5;
const RESUME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

/* The wizard: each step shows a handful of fields, so nothing needs scrolling. */
const STEPS = [
  {
    id: "personal",
    label: "Personal",
    hint: "Who you are",
    title: "Personal details",
    fields: ["first_name", "last_name", "email", "mobile", "country_code"],
  },
  {
    id: "address",
    label: "Address",
    hint: "Where you're based",
    title: "Where are you based?",
    fields: ["street", "city", "state", "zip", "country"],
  },
  {
    id: "work",
    label: "Experience",
    hint: "Your background",
    title: "Experience and pay",
    fields: ["current_job_title", "experience_years", "highest_qualification", "current_salary", "expected_salary"],
  },
  {
    id: "profile",
    label: "Profile",
    hint: "Links and resume",
    title: "Profiles and resume",
    fields: ["linkedin", "facebook", "twitter", "resume"],
  },
];

const ICON = {
  check: "M5 13l4 4L19 7",
  close: "M6 6l12 12M18 6L6 18",
  briefcase:
    "M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2",
  pin: "M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z",
  clock: "M12 8v4l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  arrow: "M5 12h14M13 6l6 6-6 6",
  back: "M15 6l-6 6 6 6",
  calendar: "M8 7V3m8 4V3M4 11h16M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  upload: "M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M16 8l-4-4-4 4M12 4v12",
};

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

const isExpired = (d) => (d ? new Date(d).getTime() < Date.now() - 24 * 60 * 60 * 1000 : false);

const isUrl = (v) => /^https?:\/\/\S+\.\S+/i.test(v);

const URL_MSG = "Enter a full link starting with https://";

/* One rule per field. Returns an error message, or a falsy value when valid. */
const RULES = {
  first_name: (v) => !v.trim() && "Enter your first name",
  last_name: (v) => !v.trim() && "Enter your last name",
  email: (v) => !/^\S+@\S+\.\S+$/.test(v) && "Enter a valid email address",
  mobile: (v) => !/^\d{6,15}$/.test(v) && "Enter a valid mobile number",
  city: (v) => !v.trim() && "Enter your city",
  state: (v) => !v.trim() && "Enter your state",
  country: (v) => !v.trim() && "Enter your country",
  zip: (v) => v && !/^[A-Za-z0-9 -]{3,12}$/.test(v) && "Enter a valid PIN / ZIP code",
  experience_years: (v) => (v === "" || Number(v) < 0) && "Enter years of experience",
  highest_qualification: (v) => !v.trim() && "Enter your highest qualification",
  linkedin: (v) => v && !isUrl(v) && URL_MSG,
  facebook: (v) => v && !isUrl(v) && URL_MSG,
  twitter: (v) => v && !isUrl(v) && URL_MSG,
};

/* ---------------------------------------------------------------------- */
/* Background waves                                                        */
/* ---------------------------------------------------------------------- */

function Waves() {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-[720px] overflow-hidden">
      <svg
        className="animate-wave absolute -left-[5%] top-0 h-full w-[110%]"
        viewBox="0 0 1440 700"
        preserveAspectRatio="none"
        fill="none"
      >
        <path d="M0 260C240 160 420 180 640 250S1040 380 1240 300 1400 200 1440 220V700H0Z" fill="var(--color-primary-light)" />
      </svg>
      <svg
        className="animate-wave-slow absolute -left-[5%] top-0 h-full w-[110%]"
        viewBox="0 0 1440 700"
        preserveAspectRatio="none"
        fill="none"
      >
        <path d="M0 400C200 340 420 320 660 380S1080 480 1280 420 1400 370 1440 380V700H0Z" fill="var(--color-secondary-light)" />
      </svg>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Small pieces                                                            */
/* ---------------------------------------------------------------------- */

const inputBase =
  "rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-primary focus:ring-4 focus:ring-primary-light";
const inputCls = `w-full ${inputBase}`;

function Field({ label, error, children, className = "", as: Tag = "label" }) {
  return (
    <Tag className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs font-medium text-rose-600">{error}</span>}
    </Tag>
  );
}

function Chip({ icon, children }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
      <Icon d={icon} className="h-3.5 w-3.5 text-primary-dark" />
      {children}
    </span>
  );
}

/* ---------------------------------------------------------------------- */
/* Job card                                                                */
/* ---------------------------------------------------------------------- */

function JobCard({ job, onApply }) {
  const expired = isExpired(job.last_date);

  return (
    <article className="flex flex-col rounded-[28px] border border-slate-200 bg-white p-7 shadow-[0_40px_80px_-40px_rgba(15,40,50,0.35)] transition hover:-translate-y-0.5 hover:border-primary/40">
      <div className="flex items-start justify-between gap-3">
        <span className="inline-flex items-center gap-2 rounded-full bg-primary-light px-3 py-1 text-xs font-bold text-primary-dark">
          <Icon d={ICON.briefcase} className="h-3.5 w-3.5" />
          {job.job_type}
        </span>
        <span className="text-right text-base font-extrabold tracking-tight text-slate-900">{job.salary}</span>
      </div>

      <h3 className="mt-5 text-xl font-bold leading-snug text-slate-900">{job.title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">{job.description}</p>

      <div className="mt-5 flex flex-wrap gap-2">
        <Chip icon={ICON.pin}>{job.location}</Chip>
        <Chip icon={ICON.clock}>{job.experience}</Chip>
      </div>

      <div className="mt-5 rounded-2xl bg-slate-50 p-4">
        <p className="text-xs font-bold text-slate-500">Requirements</p>
        <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-700">{job.requirements}</p>
      </div>

      <div className="mt-5 flex items-center justify-between text-xs text-slate-500">
        <span>Posted {fmtDate(job.posted_on)}</span>
        <span className={`inline-flex items-center gap-1.5 font-semibold ${expired ? "text-rose-600" : "text-slate-700"}`}>
          <Icon d={ICON.calendar} className="h-3.5 w-3.5" />
          {expired ? "Closed" : `Apply by ${fmtDate(job.last_date)}`}
        </span>
      </div>

      <button
        onClick={() => onApply(job)}
        disabled={expired}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
      >
        {expired ? "Applications closed" : "Apply now"}
        {!expired && <Icon d={ICON.arrow} className="h-4 w-4" />}
      </button>
    </article>
  );
}

function SkeletonCard() {
  return (
    <div className="animate-pulse rounded-[28px] border border-slate-200 bg-white p-7">
      <div className="h-6 w-24 rounded-full bg-slate-100" />
      <div className="mt-6 h-6 w-2/3 rounded bg-slate-100" />
      <div className="mt-4 h-3 w-full rounded bg-slate-100" />
      <div className="mt-2 h-3 w-5/6 rounded bg-slate-100" />
      <div className="mt-6 h-16 rounded-2xl bg-slate-100" />
      <div className="mt-6 h-12 rounded-xl bg-slate-100" />
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Thank-you state (inside the modal)                                      */
/* ---------------------------------------------------------------------- */

function ThankYou({ data, onClose }) {
  return (
    <div className="p-9 text-center">
      <span className="relative mx-auto grid h-16 w-16 place-items-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-primary-light" />
        <span className="relative grid h-16 w-16 place-items-center rounded-full bg-primary text-slate-900">
          <Icon d={ICON.check} className="h-7 w-7" />
        </span>
      </span>

      <h2 className="mt-6 text-2xl font-extrabold tracking-tight text-slate-900">
        Thanks for applying, {data.first_name}!
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-500">
        We&apos;ve received your application. Our team will review it and reach out to you at{" "}
        <span className="font-semibold text-slate-700">{data.email}</span>.
      </p>

      <div className="mt-6 rounded-2xl bg-slate-50 p-4 text-left">
        <p className="text-xs font-bold text-slate-500">You applied for</p>
        <p className="mt-1 text-base font-bold text-slate-900">{data.job_title}</p>
        <p className="mt-0.5 text-sm text-slate-500">
          {data.job_type} · {data.job_location}
        </p>
        <p className="mt-3 text-xs font-medium text-slate-400">Application ID #{data.id}</p>
      </div>

      <div className="mt-7 flex flex-col gap-3 sm:flex-row">
        <Link
          href="/"
          className="flex flex-1 items-center justify-center rounded-xl bg-primary px-5 py-3.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white"
        >
          Back to home
        </Link>
        <button
          onClick={onClose}
          className="flex flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          View other roles
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Apply modal — side panel + step-by-step form                            */
/* ---------------------------------------------------------------------- */

function ApplyModal({ job, onClose }) {
  const [form, setForm] = useState({ ...EMPTY_FORM, job_id: String(job.id) });
  const [resume, setResume] = useState(null);
  const [errors, setErrors] = useState({});
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1); // 1 = forward, -1 = back (for the slide direction)
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [done, setDone] = useState(null);
  const fileRef = useRef(null);

  const isLast = step === STEPS.length - 1;

  // close on Esc + lock background scroll while open
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const goTo = (i) => {
    setDir(i > step ? 1 : -1);
    setStep(i);
  };

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const onResume = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const okType = RESUME_TYPES.includes(file.type) || /\.(pdf|docx?)$/i.test(file.name);
    if (!okType) {
      setErrors((er) => ({ ...er, resume: "Upload a PDF, DOC or DOCX file" }));
    } else if (file.size > MAX_RESUME_MB * 1024 * 1024) {
      setErrors((er) => ({ ...er, resume: `File must be under ${MAX_RESUME_MB} MB` }));
    } else {
      setResume(file);
      setErrors((er) => ({ ...er, resume: undefined }));
    }
    e.target.value = ""; // allow re-selecting the same file
  };

  const removeResume = (e) => {
    e.stopPropagation();
    setResume(null);
  };

  // validate only the given fields
  const check = (fields) => {
    const e = {};
    fields.forEach((k) => {
      const msg = RULES[k]?.(form[k] ?? "");
      if (msg) e[k] = msg;
    });
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setSubmitError("");

    // 1. validate the current step
    const stepErrors = check(STEPS[step].fields);
    const resumeBad = STEPS[step].fields.includes("resume") && errors.resume;
    if (Object.keys(stepErrors).length || resumeBad) {
      setErrors((p) => ({ ...p, ...stepErrors }));
      return;
    }

    // 2. not the last step yet: slide to the next one
    if (!isLast) {
      goTo(step + 1);
      return;
    }

    // 3. last step: re-check earlier steps, then send
    for (let i = 0; i < STEPS.length - 1; i++) {
      const ee = check(STEPS[i].fields);
      if (Object.keys(ee).length) {
        setErrors((p) => ({ ...p, ...ee }));
        goTo(i);
        return;
      }
    }

    setSubmitting(true);
    try {
      // multipart/form-data, needed because of the resume file
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        const val = String(v).trim();
        if (val !== "") fd.append(k, val);
      });
      if (resume) fd.append("resume", resume);

      const res = await fetch(`${API}/common/apply`, {
        method: "POST",
        headers: { Accept: "application/json" }, // no Content-Type; the browser adds the boundary
        body: fd,
      });
      const json = await res.json().catch(() => ({}));

      if (res.ok && json.status !== false) {
        setDone(json.data);
        return;
      }

      // Laravel validation errors: { errors: { field: [msg] } }
      if (json.errors) {
        const mapped = {};
        Object.entries(json.errors).forEach(([k, v]) => {
          mapped[k] = Array.isArray(v) ? String(v[0]) : String(v);
        });
        setErrors(mapped);
        const idx = STEPS.findIndex((s) => s.fields.some((f) => mapped[f]));
        if (idx >= 0) goTo(idx);
      }
      setSubmitError(json.message || "Something went wrong. Please try again.");
    } catch {
      setSubmitError("Couldn't reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Apply for ${job.title}`}
    >
      <style>{`
        @keyframes stepFwd { from { opacity: 0; transform: translateX(18px); } to { opacity: 1; transform: none; } }
        @keyframes stepBack { from { opacity: 0; transform: translateX(-18px); } to { opacity: 1; transform: none; } }
        .step-fwd { animation: stepFwd .3s cubic-bezier(.22,1,.36,1); }
        .step-back { animation: stepBack .3s cubic-bezier(.22,1,.36,1); }
        @media (prefers-reduced-motion: reduce) { .step-fwd, .step-back { animation: none; } }
      `}</style>

      <div
        className={`relative w-full overflow-hidden rounded-t-[28px] bg-white shadow-[0_40px_80px_-20px_rgba(15,40,50,0.5)] sm:rounded-[28px] ${
          done ? "max-h-[92vh] max-w-lg overflow-y-auto" : "flex max-h-[92vh] max-w-4xl flex-col md:h-[min(600px,90vh)] md:flex-row"
        }`}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 z-20 grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 md:bg-slate-100"
        >
          <Icon d={ICON.close} className="h-4 w-4" />
        </button>

        {done ? (
          <ThankYou data={done} onClose={onClose} />
        ) : (
          <>
            {/* ---------- left: job + step list ---------- */}
            <aside className="relative shrink-0 overflow-hidden bg-primary-dark p-5 pr-16 text-white md:w-72 md:p-8 md:pr-8">
              <span className="pointer-events-none absolute -bottom-20 -left-16 hidden h-64 w-64 rounded-full bg-primary/25 md:block" />
              <span className="pointer-events-none absolute -right-10 -top-10 hidden h-40 w-40 rounded-full bg-primary/20 md:block" />

              <div className="relative">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-secondary">
                  <Icon d={ICON.briefcase} className="h-3.5 w-3.5" />
                  Applying for
                </span>
                <h2 className="mt-3 text-lg font-extrabold leading-snug tracking-tight md:text-xl">{job.title}</h2>

                <ul className="mt-3 hidden space-y-1.5 text-xs font-medium text-primary-light/90 md:block">
                  <li>{job.job_type}</li>
                  <li>{job.location}</li>
                  <li>{job.salary}</li>
                </ul>
                <p className="mt-1 text-xs font-medium text-primary-light/90 md:hidden">
                  {job.job_type} · {job.location}
                </p>

                <ol className="mt-8 hidden space-y-1 md:block">
                  {STEPS.map((s, i) => {
                    const state = i < step ? "done" : i === step ? "active" : "todo";
                    return (
                      <li key={s.id}>
                        <button
                          type="button"
                          disabled={i > step}
                          onClick={() => goTo(i)}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition disabled:cursor-default ${
                            state === "active" ? "bg-white/10" : i < step ? "hover:bg-white/5" : ""
                          }`}
                        >
                          <span
                            className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${
                              state === "done"
                                ? "bg-secondary text-slate-900"
                                : state === "active"
                                ? "bg-white text-primary-dark"
                                : "border border-white/30 text-primary-light/80"
                            }`}
                          >
                            {state === "done" ? <Icon d={ICON.check} className="h-3.5 w-3.5" /> : i + 1}
                          </span>
                          <span>
                            <span className={`block text-sm font-semibold ${state === "todo" ? "text-primary-light/80" : ""}`}>
                              {s.label}
                            </span>
                            <span className="block text-xs text-primary-light/70">{s.hint}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </aside>

            {/* ---------- right: current step ---------- */}
            <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
              {/* header + progress */}
              <div className="px-6 pb-4 pt-6 sm:px-8 sm:pt-7 md:pr-16">
                <p className="text-xs font-semibold text-primary-dark">
                  Step {step + 1} of {STEPS.length}
                </p>
                <h3 className="mt-1 text-xl font-extrabold tracking-tight text-slate-900">{STEPS[step].title}</h3>
                <div className="mt-4 flex gap-1.5" aria-hidden="true">
                  {STEPS.map((s, i) => (
                    <span
                      key={s.id}
                      className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                        i <= step ? "bg-primary" : "bg-slate-200"
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* fields */}
              <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-2 sm:px-8">
                <div key={step} className={dir > 0 ? "step-fwd" : "step-back"}>
                  {step === 0 && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="First name" error={errors.first_name}>
                        <input className={inputCls} value={form.first_name} onChange={set("first_name")} placeholder="Vasanth" autoFocus />
                      </Field>
                      <Field label="Last name" error={errors.last_name}>
                        <input className={inputCls} value={form.last_name} onChange={set("last_name")} placeholder="K" />
                      </Field>
                      <Field label="Email" error={errors.email} className="sm:col-span-2">
                        <input
                          type="email"
                          className={inputCls}
                          value={form.email}
                          onChange={set("email")}
                          placeholder="you@example.com"
                        />
                      </Field>
                      <Field label="Mobile" error={errors.mobile} className="sm:col-span-2">
                        <div className="flex gap-2">
                          <select
                            value={form.country_code}
                            onChange={set("country_code")}
                            className={`${inputBase} w-24 shrink-0`}
                          >
                            {COUNTRY_CODES.map((c) => (
                              <option key={c}>{c}</option>
                            ))}
                          </select>
                          <input
                            inputMode="numeric"
                            className={`${inputCls} min-w-0`}
                            value={form.mobile}
                            onChange={set("mobile")}
                            placeholder="9876543210"
                          />
                        </div>
                      </Field>
                    </div>
                  )}

                  {step === 1 && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Street (optional)" error={errors.street} className="sm:col-span-2">
                        <input
                          className={inputCls}
                          value={form.street}
                          onChange={set("street")}
                          placeholder="12, Gandhi Road, Anna Nagar"
                          autoFocus
                        />
                      </Field>
                      <Field label="City" error={errors.city}>
                        <input className={inputCls} value={form.city} onChange={set("city")} placeholder="Chennai" />
                      </Field>
                      <Field label="State" error={errors.state}>
                        <input className={inputCls} value={form.state} onChange={set("state")} placeholder="Tamil Nadu" />
                      </Field>
                      <Field label="PIN / ZIP code (optional)" error={errors.zip}>
                        <input className={inputCls} value={form.zip} onChange={set("zip")} placeholder="600040" />
                      </Field>
                      <Field label="Country" error={errors.country}>
                        <input className={inputCls} value={form.country} onChange={set("country")} placeholder="India" />
                      </Field>
                    </div>
                  )}

                  {step === 2 && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Current job title (optional)" error={errors.current_job_title} className="sm:col-span-2">
                        <input
                          className={inputCls}
                          value={form.current_job_title}
                          onChange={set("current_job_title")}
                          placeholder="Clinical Psychologist"
                          autoFocus
                        />
                      </Field>
                      <Field label="Years of experience" error={errors.experience_years}>
                        <input
                          type="number"
                          min={0}
                          className={inputCls}
                          value={form.experience_years}
                          onChange={set("experience_years")}
                          placeholder="3"
                        />
                      </Field>
                      <Field label="Highest qualification" error={errors.highest_qualification}>
                        <input
                          className={inputCls}
                          value={form.highest_qualification}
                          onChange={set("highest_qualification")}
                          placeholder="M.Sc Psychology"
                        />
                      </Field>
                      <Field label="Current salary (optional)" error={errors.current_salary}>
                        <input
                          className={inputCls}
                          value={form.current_salary}
                          onChange={set("current_salary")}
                          placeholder="₹35,000 / month"
                        />
                      </Field>
                      <Field label="Expected salary (optional)" error={errors.expected_salary}>
                        <input
                          className={inputCls}
                          value={form.expected_salary}
                          onChange={set("expected_salary")}
                          placeholder="₹50,000 / month"
                        />
                      </Field>
                    </div>
                  )}

                  {step === 3 && (
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="LinkedIn (optional)" error={errors.linkedin} className="sm:col-span-2">
                        <input
                          className={inputCls}
                          value={form.linkedin}
                          onChange={set("linkedin")}
                          placeholder="https://linkedin.com/in/your-name"
                          autoFocus
                        />
                      </Field>
                      <Field label="Facebook (optional)" error={errors.facebook}>
                        <input
                          className={inputCls}
                          value={form.facebook}
                          onChange={set("facebook")}
                          placeholder="https://facebook.com/your-name"
                        />
                      </Field>
                      <Field label="Twitter / X (optional)" error={errors.twitter}>
                        <input
                          className={inputCls}
                          value={form.twitter}
                          onChange={set("twitter")}
                          placeholder="https://x.com/your-name"
                        />
                      </Field>

                      <Field label="Resume (optional)" error={errors.resume} className="sm:col-span-2" as="div">
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => fileRef.current?.click()}
                          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), fileRef.current?.click())}
                          className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3.5 text-sm outline-none transition hover:border-primary hover:bg-primary-light/50 focus:border-primary focus:ring-4 focus:ring-primary-light"
                        >
                          <span className="flex min-w-0 items-center gap-2.5 text-slate-600">
                            <Icon d={ICON.upload} className="h-4 w-4 shrink-0 text-primary-dark" />
                            <span className="truncate">
                              {resume ? resume.name : `PDF, DOC or DOCX, up to ${MAX_RESUME_MB} MB`}
                            </span>
                          </span>
                          {resume ? (
                            <button
                              type="button"
                              onClick={removeResume}
                              className="shrink-0 text-xs font-semibold text-rose-600 hover:underline"
                            >
                              Remove
                            </button>
                          ) : (
                            <span className="shrink-0 text-xs font-semibold text-primary-dark">Browse</span>
                          )}
                        </div>
                        <input
                          ref={fileRef}
                          type="file"
                          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                          className="sr-only"
                          tabIndex={-1}
                          onChange={onResume}
                        />
                      </Field>
                    </div>
                  )}
                </div>

                {submitError && (
                  <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{submitError}</p>
                )}
              </div>

              {/* footer */}
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-6 py-4 sm:px-8">
                {step > 0 ? (
                  <button
                    type="button"
                    onClick={() => goTo(step - 1)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Icon d={ICON.back} className="h-4 w-4" />
                    Back
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl px-5 py-3 text-sm font-semibold text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
                  >
                    Cancel
                  </button>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {submitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      Submitting…
                    </>
                  ) : isLast ? (
                    <>
                      Submit application
                      <Icon d={ICON.check} className="h-4 w-4" />
                    </>
                  ) : (
                    <>
                      Next
                      <Icon d={ICON.arrow} className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Page                                                                    */
/* ---------------------------------------------------------------------- */

export default function JobApplyPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeJob, setActiveJob] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    (async () => {
      try {
        const res = await fetch(`${API}/jobs`, { headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error();
        const json = await res.json();
        const list = Array.isArray(json) ? json : json.data ?? json.jobs ?? [];
        if (!cancelled) setJobs(list.filter((j) => !j.status || j.status === "active"));
      } catch {
        if (!cancelled) setError("Couldn't load open positions. Check your connection and try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return (
    <main
      className={`${inter.className} relative min-h-screen overflow-hidden bg-white`}
      style={{ fontFamily: inter.style.fontFamily }}
    >
      <Waves />

      <div className="relative mx-auto max-w-6xl px-5 pb-24 pt-28 sm:pt-32">
        {/* heading */}
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-white px-4 py-1.5 text-xs font-semibold text-primary-dark">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-primary-dark" />
            </span>
            {loading ? "Loading positions" : `${jobs.length} open ${jobs.length === 1 ? "position" : "positions"}`}
          </div>
          <h1 className="mt-6 text-4xl font-extrabold leading-[1.05] tracking-tight text-slate-900 sm:text-5xl">
            Join MediCore&apos;s
            <span className="block text-primary-dark">network of specialists.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
            Pick the role that fits you, press Apply, and tell us a little about yourself. We&apos;ll get back to you
            shortly.
          </p>
        </div>

        {/* cards */}
        <div className="mt-12">
          {loading ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          ) : error ? (
            <div className="mx-auto max-w-md rounded-[28px] border border-slate-200 bg-white p-8 text-center">
              <p className="text-sm font-semibold text-slate-800">{error}</p>
              <button
                onClick={() => setReloadKey((k) => k + 1)}
                className="mt-5 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white"
              >
                Try again
              </button>
            </div>
          ) : jobs.length === 0 ? (
            <div className="mx-auto max-w-md rounded-[28px] border border-dashed border-slate-300 bg-white/70 p-8 text-center">
              <p className="text-sm font-semibold text-slate-800">No open positions right now</p>
              <p className="mt-1 text-sm text-slate-500">Check back soon. New roles are added regularly.</p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {jobs.map((job) => (
                <JobCard key={job.id} job={job} onApply={setActiveJob} />
              ))}
            </div>
          )}
        </div>
      </div>

      {activeJob && <ApplyModal key={activeJob.id} job={activeJob} onClose={() => setActiveJob(null)} />}
    </main>
  );
}