"use client";

// src/app/admin/(panel)/jobs/page.js
// URL: /admin/jobs
// Uses the Bearer token saved at login (localStorage / sessionStorage "token").

import { useCallback, useEffect, useMemo, useState } from "react";
import { appFont as inter } from "@/app/fonts";


const API = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";

// Resume files are stored on the server's public disk. Adjust if your storage URL differs.
const FILE_BASE = API.replace(/\/api\/?$/, "") + "/storage/";

const CATEGORIES = ["Consultant Psychologist", "Clinical Psychologist", "Sexual Health", "Psychiatrist", "Other"];
const JOB_TYPES = ["Full time", "Part time", "Contract", "Internship"];
const LOCATIONS = ["Remote Job", "On-site", "Hybrid"];
const STATUSES = ["active", "inactive"];
const APP_STATUSES = ["pending", "approved", "shortlisted", "accepted", "rejected"];
const APPROVED_STATES = ["approved", "accepted", "hired"];

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY = {
  title: "",
  category: "Consultant Psychologist",
  job_type: "Full time",
  location: "Remote Job",
  description: "",
  requirements: "",
  experience: "",
  salary: "",
  posted_on: today(),
  last_date: "",
  status: "active",
};

const toForm = (j) => ({
  title: j.title ?? "",
  category: j.category ?? "Other",
  job_type: j.job_type ?? "Full time",
  location: j.location ?? "",
  description: j.description ?? "",
  requirements: j.requirements ?? "",
  experience: j.experience ?? "",
  salary: j.salary ?? "",
  posted_on: (j.posted_on ?? "").slice(0, 10),
  last_date: (j.last_date ?? "").slice(0, 10),
  status: j.status ?? "active",
});

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

const isExpired = (d) => (d ? new Date(d).getTime() < Date.now() - 24 * 60 * 60 * 1000 : false);

const fullName = (a) => `${a.first_name ?? ""} ${a.last_name ?? ""}`.trim() || "Unnamed";

const initials = (a) => `${(a.first_name || "?")[0]}${(a.last_name || "")[0] || ""}`.toUpperCase();

const money = (v) => {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  return Number.isFinite(n) ? `₹${n.toLocaleString("en-IN")}` : String(v);
};

const catOrder = (c) => {
  const i = CATEGORIES.indexOf(c);
  return i === -1 ? 99 : i;
};

const STATUS_STYLES = {
  active: "bg-primary-light text-primary-dark",
  inactive: "bg-slate-100 text-slate-600",
};

const APP_STATUS_STYLES = {
  pending: "bg-amber-50 text-amber-600 ring-amber-100",
  approved: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  shortlisted: "bg-sky-50 text-sky-600 ring-sky-100",
  accepted: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  hired: "bg-emerald-50 text-emerald-600 ring-emerald-100",
  rejected: "bg-rose-50 text-rose-600 ring-rose-100",
};

// Soft, light avatar tints
const AVATAR_TINTS = [
  "bg-primary-light text-primary-dark ring-primary/20",
  "bg-sky-50 text-sky-700 ring-sky-100",
  "bg-violet-50 text-violet-700 ring-violet-100",
  "bg-amber-50 text-amber-700 ring-amber-100",
  "bg-rose-50 text-rose-700 ring-rose-100",
  "bg-emerald-50 text-emerald-700 ring-emerald-100",
];

const tintFor = (id) => AVATAR_TINTS[Math.abs(Number(id) || 0) % AVATAR_TINTS.length];

/* ---------------------------------------------------------------------- */
/* API helper — attaches the Bearer token, redirects to login on 401       */
/* ---------------------------------------------------------------------- */

async function api(path, { method = "GET", body } = {}) {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");

  // Ensure we don't have double slashes if API ends with /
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

  // Handle empty responses (like 204 No Content)
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};

  if (res.status === 401) {
    ["token", "user"].forEach((k) => {
      localStorage.removeItem(k);
      sessionStorage.removeItem(k);
    });
    window.location.href = "/admin/login";
    throw { status: 401, message: "Session expired" };
  }

  // Check for HTTP errors OR API-level errors (status: false)
  if (!res.ok || json.status === false) {
    throw {
      status: res.status,
      message: json.message || `Request failed with status ${res.status}`,
      errors: json.errors,
    };
  }

  return json;
}

/* ---------------------------------------------------------------------- */
/* Icons                                                                   */
/* ---------------------------------------------------------------------- */

const P = {
  plus: "M12 5v14M5 12h14",
  search: "M21 21l-4.3-4.3M11 19a8 8 0 100-16 8 8 0 000 16z",
  eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4 12.5-12.5z",
  trash: "M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6M10 11v6M14 11v6",
  close: "M6 6l12 12M18 6L6 18",
  star: "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2z",
  check: "M5 13l4 4L19 7",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  arrow: "M9 6l6 6-6 6",
  back: "M15 18l-6-6 6-6",
  mail: "M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zM22 6l-10 7L2 6",
  phone: "M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8.1 9.9a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.8.7a2 2 0 011.7 2z",
  pin: "M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0118 0zM12 13a3 3 0 100-6 3 3 0 000 6z",
  file: "M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M9 13h6M9 17h6",
  users: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8",
  link: "M10 13a5 5 0 007.5.5l3-3a5 5 0 00-7-7l-1.7 1.7M14 11a5 5 0 00-7.5-.5l-3 3a5 5 0 007 7l1.7-1.7",
  briefcase: "M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16",
  cap: "M22 10L12 5 2 10l10 5 10-5zM6 12v5c3 2 9 2 12 0v-5",
  calendar: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z",
  wallet: "M20 12V8H6a2 2 0 010-4h12v4M4 6v12a2 2 0 002 2h14v-4M18 12a2 2 0 100 4h4v-4z",
  layers: "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  clock: "M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4",
};

function Ico({ d, className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

/* ---------------------------------------------------------------------- */
/* Shared UI                                                               */
/* ---------------------------------------------------------------------- */

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15";

// Smooth fade + rise on mount
function FadeIn({ children, delay = 0, className = "" }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-500 ease-out ${on ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"} ${className}`}
    >
      {children}
    </div>
  );
}

function Field({ label, error, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-semibold text-slate-600">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  );
}

function StatusPill({ status }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
        STATUS_STYLES[status] || STATUS_STYLES.inactive
      }`}
    >
      {status}
    </span>
  );
}

function AppStatusPill({ status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold capitalize ring-1 ring-inset ${
        APP_STATUS_STYLES[String(status).toLowerCase()] || "bg-slate-50 text-slate-600 ring-slate-100"
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status || "pending"}
    </span>
  );
}

function Modal({ onClose, maxW = "max-w-3xl", children }) {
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`relative flex max-h-[92vh] w-full ${maxW} flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl`}
      >
        {children}
      </div>
    </div>
  );
}

function ModalHeader({ eyebrow, title, onClose }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
      <div>
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary-dark">{eyebrow}</p>}
        <h2 className="mt-0.5 text-lg font-extrabold tracking-tight text-slate-900">{title}</h2>
      </div>
      <button
        onClick={onClose}
        aria-label="Close"
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200"
      >
        <Ico d={P.close} />
      </button>
    </div>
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
    <div className="fixed bottom-5 right-5 z-[70] flex max-w-sm items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3 shadow-xl">
      <span
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${
          ok ? "bg-primary-light text-primary-dark" : "bg-red-50 text-red-600"
        }`}
      >
        <Ico d={ok ? P.check : P.alert} className="h-4 w-4" />
      </span>
      <p className="text-sm font-medium text-slate-800">{toast.msg}</p>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Create / edit modal                                                     */
/* ---------------------------------------------------------------------- */

function JobFormModal({ job, onClose, onSaved }) {
  const editing = !!job;
  const [form, setForm] = useState(editing ? toForm(job) : EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const validate = () => {
    const e = {};
    const req = {
      title: "Enter the job title",
      location: "Enter the location",
      description: "Enter a description",
      requirements: "Enter the requirements",
      experience: "Enter the experience needed",
      salary: "Enter the salary range",
      posted_on: "Pick the posted date",
      last_date: "Pick the last date",
    };
    Object.entries(req).forEach(([k, msg]) => {
      if (!String(form[k]).trim()) e[k] = msg;
    });
    if (form.posted_on && form.last_date && form.last_date < form.posted_on) {
      e.last_date = "Last date must be after the posted date";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async (ev) => {
    ev.preventDefault();
    setFormError("");
    if (!validate()) return;

    setSaving(true);
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, String(v).trim()]));
      if (editing) await api(`/admin/jobs/${job.id}`, { method: "PUT", body });
      else await api("/admin/jobs", { method: "POST", body });
      onSaved(editing ? "Job updated successfully." : "Job created successfully.");
    } catch (err) {
      if (err.errors) {
        const mapped = {};
        Object.entries(err.errors).forEach(([k, v]) => {
          mapped[k] = Array.isArray(v) ? String(v[0]) : String(v);
        });
        setErrors(mapped);
      }
      setFormError(err.message || "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal onClose={onClose} maxW="max-w-3xl">
      <ModalHeader eyebrow={editing ? "Edit job" : "New job"} title={editing ? job.title : "Post a new position"} onClose={onClose} />

      <form onSubmit={save} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Job title" error={errors.title} className="md:col-span-2">
              <input className={inputCls} value={form.title} onChange={set("title")} placeholder="Consultant Psychologist" autoFocus />
            </Field>
            <Field label="Category" error={errors.category}>
              <select className={inputCls} value={form.category} onChange={set("category")}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>

            <Field label="Job type" error={errors.job_type}>
              <select className={inputCls} value={form.job_type} onChange={set("job_type")}>
                {JOB_TYPES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Location" error={errors.location}>
              <input className={inputCls} list="job-locations" value={form.location} onChange={set("location")} placeholder="Remote Job" />
              <datalist id="job-locations">
                {LOCATIONS.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </Field>
            <Field label="Experience" error={errors.experience}>
              <input className={inputCls} value={form.experience} onChange={set("experience")} placeholder="2+ years" />
            </Field>

            <Field label="Salary" error={errors.salary}>
              <input className={inputCls} value={form.salary} onChange={set("salary")} placeholder="₹40,000 - ₹60,000" />
            </Field>
            <Field label="Posted on" error={errors.posted_on}>
              <input type="date" className={inputCls} value={form.posted_on} onChange={set("posted_on")} />
            </Field>
            <Field label="Last date to apply" error={errors.last_date}>
              <input type="date" className={inputCls} value={form.last_date} onChange={set("last_date")} />
            </Field>

            <Field label="Description" error={errors.description} className="md:col-span-3">
              <textarea
                rows={2}
                className={`${inputCls} resize-none`}
                value={form.description}
                onChange={set("description")}
                placeholder="We are looking for a Consultant Psychologist."
              />
            </Field>

            <Field label="Requirements" error={errors.requirements} className="md:col-span-2">
              <textarea
                rows={2}
                className={`${inputCls} resize-none`}
                value={form.requirements}
                onChange={set("requirements")}
                placeholder="M.Sc Psychology, 2+ years experience"
              />
            </Field>
            <Field label="Status" error={errors.status}>
              <select className={`${inputCls} capitalize`} value={form.status} onChange={set("status")}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {formError && (
            <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{formError}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-5 py-2.5 text-sm font-semibold text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-primary-dark hover:text-white disabled:opacity-70"
          >
            {saving && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
            {saving ? "Saving…" : editing ? "Save changes" : "Create job"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */
/* View modal (fresh copy from GET /admin/jobs/{id})                       */
/* ---------------------------------------------------------------------- */

function ViewModal({ job: initial, onClose, onEdit }) {
  const [job, setJob] = useState(initial);

  useEffect(() => {
    let cancelled = false;
    api(`/admin/jobs/${initial.id}`)
      .then((json) => !cancelled && json.data && setJob((j) => ({ ...j, ...json.data })))
      .catch(() => {}); // keep the row data if this fails
    return () => {
      cancelled = true;
    };
  }, [initial.id]);

  const meta = [
    ["Category", job.category],
    ["Job type", job.job_type],
    ["Location", job.location],
    ["Experience", job.experience],
    ["Salary", job.salary],
    ["Applications", job.applications_count ?? 0],
    ["Posted on", fmtDate(job.posted_on)],
    ["Last date", fmtDate(job.last_date)],
  ];

  return (
    <Modal onClose={onClose} maxW="max-w-2xl">
      <ModalHeader eyebrow="Job details" title={job.title} onClose={onClose} />

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={job.status} />
          {job.is_featured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-600">
              <Ico d={P.star} className="h-3 w-3" /> Featured
            </span>
          )}
          {isExpired(job.last_date) && (
            <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-600">Deadline passed</span>
          )}
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {meta.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs font-medium text-slate-500">{k}</dt>
              <dd className="mt-0.5 text-sm font-semibold text-slate-900">{v || "—"}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 space-y-4">
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-bold text-slate-500">Description</p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{job.description || "—"}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-4">
            <p className="text-xs font-bold text-slate-500">Requirements</p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{job.requirements || "—"}</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4">
        <button
          onClick={onClose}
          className="rounded-xl px-5 py-2.5 text-sm font-semibold text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
        >
          Close
        </button>
        <button
          onClick={() => onEdit(job)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-primary-dark hover:text-white"
        >
          <Ico d={P.edit} /> Edit job
        </button>
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */
/* Delete confirmation                                                     */
/* ---------------------------------------------------------------------- */

function DeleteModal({ job, onClose, onDeleted, onError }) {
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      // Ensure the ID is valid before making the call
      if (!job || !job.id) throw new Error("Invalid job ID");

      await api(`/admin/jobs/${job.id}`, { method: "DELETE" });
      onDeleted();
    } catch (err) {
      onError(err.message || "Couldn't delete this job.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} maxW="max-w-md">
      <div className="p-6 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-red-50 text-red-600">
          <Ico d={P.trash} className="h-5 w-5" />
        </span>
        <h2 className="mt-4 text-lg font-extrabold text-slate-900">Delete this job?</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          <span className="font-semibold text-slate-700">{job.title}</span> will be removed
          {job.applications_count > 0 && (
            <>
              {" "}
              along with its <span className="font-semibold text-slate-700">{job.applications_count}</span> application
              {job.applications_count > 1 ? "s" : ""}
            </>
          )}
          . This can&apos;t be undone.
        </p>
        <div className="mt-6 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={remove}
            disabled={busy}
            className="flex-1 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-70"
          >
            {busy ? "Deleting…" : "Delete"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------------- */
/* Applicants — full page                                                  */
/* GET  /admin/applications              → list (grouped by category → job) */
/* GET  /admin/application/{id}          → single applicant detail          */
/* POST /admin/applications/{id}/approve → approve + send email            */
/* ---------------------------------------------------------------------- */

function Avatar({ app, size = "h-10 w-10 text-sm" }) {
  return (
    <span className={`grid ${size} shrink-0 place-items-center rounded-2xl font-bold ring-1 ring-inset ${tintFor(app.id)}`}>
      {initials(app)}
    </span>
  );
}

function Crumbs({ items }) {
  return (
    <nav className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-400">
      {items.map((it, i) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          {i > 0 && <Ico d={P.arrow} className="h-3 w-3" />}
          {it.onClick ? (
            <button onClick={it.onClick} className="transition hover:text-primary-dark">
              {it.label}
            </button>
          ) : (
            <span className="text-slate-600">{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

function BackButton({ onClick, children }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-2 pl-3 pr-4 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-primary hover:text-primary-dark"
    >
      <Ico d={P.back} /> {children}
    </button>
  );
}

function InfoRow({ icon, label, value, href }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3.5">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark">
        <Ico d={icon} />
      </span>
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-slate-400">{label}</p>
        {href && value ? (
          <a href={href} target="_blank" rel="noreferrer" className="block truncate text-sm font-semibold text-slate-800 hover:text-primary-dark">
            {value}
          </a>
        ) : (
          <p className="truncate text-sm font-semibold text-slate-800">{value || "—"}</p>
        )}
      </div>
    </div>
  );
}

function StatTile({ icon, label, value }) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-light text-primary-dark">
        <Ico d={icon} />
      </span>
      <p className="mt-3 text-[12px] font-medium text-slate-400">{label}</p>
      <p className="mt-0.5 truncate text-lg font-extrabold tracking-tight text-slate-900">{value || "—"}</p>
    </div>
  );
}

/* ---------- Approve: confirm modal ---------- */

function ApproveConfirmModal({ app, busy, error, onCancel, onConfirm }) {
  const job = app.job || {};
  return (
    <Modal onClose={busy ? () => {} : onCancel} maxW="max-w-md">
      <div className="relative">
        {/* soft top glow */}

        <div className="relative px-6 pb-6 pt-8 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-white text-primary-dark shadow-md ring-1 ring-inset ring-primary/25">
            <Ico d={P.shield} className="h-6 w-6" />
          </span>
          <h2 className="mt-5 text-xl font-extrabold tracking-tight text-slate-900">Approve this applicant?</h2>
          <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-slate-500">
            Please confirm you&apos;d like to approve this application. An email will be sent to the applicant right away.
          </p>

          {/* applicant summary */}
          <div className="mt-5 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 text-left">
            <div className="flex items-center gap-3">
              <Avatar app={app} size="h-11 w-11 text-sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-slate-900">{fullName(app)}</p>
                <p className="truncate text-xs text-slate-500">{app.email}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-inset ring-slate-100">
              <span className="text-primary-dark">
                <Ico d={P.briefcase} className="h-3.5 w-3.5" />
              </span>
              <p className="truncate text-xs font-semibold text-slate-700">{app.job_title || job.title}</p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-center gap-2 text-xs font-medium text-slate-400">
            <Ico d={P.mail} className="h-3.5 w-3.5" /> Approval email will be sent automatically
          </div>

          {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-left text-sm font-medium text-red-700">{error}</p>}

          <div className="mt-6 flex gap-3">
            <button
              onClick={onCancel}
              disabled={busy}
              className="flex-1 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={busy}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-primary-dark hover:text-white disabled:opacity-80"
            >
              {busy ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Approving…
                </>
              ) : (
                <>
                  <Ico d={P.check} /> Confirm
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- Approve: success modal ---------- */

function ApproveSuccessModal({ app, onClose }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const job = app.job || {};

  return (
    <Modal onClose={onClose} maxW="max-w-md">
      <div className="relative overflow-hidden">

        <div className="relative px-6 pb-6 pt-9 text-center">
          {/* animated check */}
          <div className="relative mx-auto h-20 w-20">
            <span className="absolute inset-0 animate-ping rounded-full bg-primary-light" style={{ animationDuration: "1.8s", animationIterationCount: 2 }} />
            <span
              className={`absolute inset-0 grid place-items-center rounded-full bg-primary text-slate-900 shadow-lg shadow-primary/30 transition-all duration-500 ease-out ${
                on ? "scale-100 opacity-100" : "scale-50 opacity-0"
              }`}
            >
              <Ico d={P.check} className="h-9 w-9" />
            </span>
          </div>

          <div className={`transition-all delay-150 duration-500 ease-out ${on ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
            <h2 className="mt-6 text-xl font-extrabold tracking-tight text-slate-900">Application approved</h2>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-slate-500">
              <span className="font-semibold text-slate-700">{fullName(app)}</span> has been approved for{" "}
              <span className="font-semibold text-slate-700">{app.job_title || job.title}</span>.
            </p>

            <div className="mt-5 flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 px-4 py-3 text-left">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-emerald-600 shadow-sm ring-1 ring-inset ring-emerald-100">
                <Ico d={P.mail} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-700">Email sent</p>
                <p className="truncate text-sm font-medium text-slate-700">{app.email}</p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="mt-6 w-full rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-primary-dark hover:text-white"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function ApplicantDetail({ initial, onBack, onBackToJobs, onStatusChange }) {
  const [app, setApp] = useState(initial);
  const [loading, setLoading] = useState(true);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api(`/admin/application/${initial.id}`)
      .then((json) => !cancelled && json.data && setApp((a) => ({ ...a, ...json.data })))
      .catch(() => {}) // keep list data if this fails
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [initial.id]);

  const isApproved = APPROVED_STATES.includes(String(app.status).toLowerCase());

  const openConfirm = () => {
    setApproveError("");
    setConfirmOpen(true);
  };

  const approve = async () => {
    setApproving(true);
    setApproveError("");
    try {
      const json = await api(`/admin/applications/${app.id}/approve`, { method: "POST" });
      const status = json?.data?.status || "approved";
      setApp((a) => ({ ...a, status }));
      onStatusChange?.(app.id, status);
      setConfirmOpen(false);
      setSuccessOpen(true);
    } catch (err) {
      if (err.status !== 401) setApproveError(err.message || "Couldn't approve this application. Please try again.");
    } finally {
      setApproving(false);
    }
  };

  const address = [app.street, app.city, app.state, app.zip, app.country].filter(Boolean).join(", ");
  const socials = [
    ["LinkedIn", app.linkedin],
    ["Facebook", app.facebook],
    ["Twitter", app.twitter],
  ].filter(([, v]) => v);
  const job = app.job || {};

  return (
    <>
      <div className="space-y-6">
        <FadeIn>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <Crumbs
                items={[
                  { label: "Jobs", onClick: onBackToJobs },
                  { label: "Applicants", onClick: onBack },
                  { label: fullName(app) },
                ]}
              />
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Applicant profile</h1>
            </div>
            <div className="flex items-center gap-3">
              {loading && <span className="text-xs text-slate-400">Refreshing…</span>}
              <BackButton onClick={onBack}>Back to applicants</BackButton>
            </div>
          </div>
        </FadeIn>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* left: profile card */}
          <FadeIn delay={60} className="lg:col-span-1">
            <div className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
              <div className="bg-primary-light px-6 pb-6 pt-8 text-center">
                <div className="mx-auto w-fit">
                  <Avatar app={app} size="h-20 w-20 text-2xl" />
                </div>
                <h2 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">{fullName(app)}</h2>
                <p className="mt-0.5 text-sm text-slate-500">{app.current_job_title || "Current role not provided"}</p>
                <div className="mt-3 flex justify-center">
                  <AppStatusPill status={app.status} />
                </div>
              </div>

              <div className="space-y-4 p-6">
                <div className="rounded-2xl bg-primary-light p-4">
                  <p className="text-[12px] font-medium text-slate-400">Applied for</p>
                  <p className="mt-0.5 text-sm font-extrabold text-slate-900">{app.job_title || job.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {[job.category, app.job_type, app.job_location].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <Ico d={P.clock} className="h-3.5 w-3.5" /> Applied on {fmtDate(app.created_at)}
                  </p>
                </div>

                {app.resume ? (
                  <a
                    href={`${FILE_BASE}${app.resume}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-primary-dark hover:text-white"
                  >
                    <Ico d={P.file} /> View resume
                  </a>
                ) : (
                  <p className="rounded-xl bg-slate-50 px-5 py-3 text-center text-sm font-medium text-slate-400">No resume uploaded</p>
                )}

                {isApproved ? (
                  <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 px-5 py-3 text-sm font-semibold text-emerald-700">
                    <Ico d={P.check} /> Approved
                  </div>
                ) : (
                  <button
                    onClick={openConfirm}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary-light px-5 py-3 text-sm font-semibold text-primary-dark transition hover:border-primary hover:bg-primary hover:text-slate-900"
                  >
                    <Ico d={P.check} /> Approve
                  </button>
                )}
              </div>
            </div>
          </FadeIn>

          {/* right: details */}
          <div className="space-y-6 lg:col-span-2">
            <FadeIn delay={120}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <StatTile icon={P.calendar} label="Experience" value={app.experience_years != null ? `${app.experience_years} years` : ""} />
                <StatTile icon={P.wallet} label="Current salary" value={money(app.current_salary)} />
                <StatTile icon={P.wallet} label="Expected salary" value={money(app.expected_salary)} />
              </div>
            </FadeIn>

            <FadeIn delay={180}>
              <section className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
                <h3 className="text-sm font-extrabold text-slate-900">Contact & background</h3>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <InfoRow icon={P.mail} label="Email" value={app.email} href={app.email ? `mailto:${app.email}` : undefined} />
                  <InfoRow
                    icon={P.phone}
                    label="Phone"
                    value={app.mobile ? `${app.country_code ?? ""} ${app.mobile}`.trim() : ""}
                    href={app.mobile ? `tel:${app.country_code ?? ""}${app.mobile}` : undefined}
                  />
                  <InfoRow icon={P.cap} label="Highest qualification" value={app.highest_qualification} />
                  <InfoRow icon={P.briefcase} label="Current role" value={app.current_job_title} />
                  <div className="md:col-span-2">
                    <InfoRow icon={P.pin} label="Address" value={address} />
                  </div>
                </div>

                {socials.length > 0 && (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {socials.map(([k, v]) => (
                      <a
                        key={k}
                        href={v}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-primary hover:bg-primary-light hover:text-primary-dark"
                      >
                        <Ico d={P.link} className="h-3.5 w-3.5" /> {k}
                      </a>
                    ))}
                  </div>
                )}
              </section>
            </FadeIn>

            <FadeIn delay={240}>
              <section className="rounded-3xl border border-slate-100 bg-white p-6 shadow-sm">
                <h3 className="text-sm font-extrabold text-slate-900">Position details</h3>
                <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                  {[
                    ["Category", job.category],
                    ["Job type", app.job_type],
                    ["Location", app.job_location],
                    ["Salary range", job.salary],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-xs font-medium text-slate-400">{k}</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-slate-900">{v || "—"}</dd>
                    </div>
                  ))}
                </dl>
                {job.requirements && (
                  <div className="mt-5 rounded-2xl bg-slate-50 p-4">
                    <p className="text-xs font-bold text-slate-500">Requirements</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{job.requirements}</p>
                  </div>
                )}
              </section>
            </FadeIn>
          </div>
        </div>
      </div>

      {/* approve modals (kept outside the animated wrappers so they stay fixed to the viewport) */}
      {confirmOpen && (
        <ApproveConfirmModal
          app={app}
          busy={approving}
          error={approveError}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={approve}
        />
      )}
      {successOpen && <ApproveSuccessModal app={app} onClose={() => setSuccessOpen(false)} />}
    </>
  );
}

function ApplicantsPage({ jobs, focusJob, onBack }) {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [filter, setFilter] = useState({
    cat: focusJob ? focusJob.category || "Other" : "all",
    jobId: focusJob ? focusJob.id : null,
  });
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const json = await api("/admin/applications");
      setApps(Array.isArray(json.data) ? json.data : []);
    } catch (err) {
      if (err.status !== 401) setError(err.message || "Couldn't load applicants.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // jump to top whenever the sub-view changes
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [selected]);

  // keep the list in sync after an approval
  const updateStatus = useCallback((id, status) => {
    setApps((list) => list.map((a) => (a.id === id ? { ...a, status } : a)));
  }, []);

  // category → jobs tree (counts are unfiltered so the sidebar stays stable)
  const tree = useMemo(() => {
    const jobMap = new Map();
    jobs.forEach((j) => jobMap.set(j.id, j));
    apps.forEach((a) => {
      if (a.job && !jobMap.has(a.job_id)) jobMap.set(a.job_id, a.job);
    });

    const counts = new Map();
    apps.forEach((a) => counts.set(a.job_id, (counts.get(a.job_id) || 0) + 1));

    const cats = new Map();
    jobMap.forEach((job) => {
      const cat = job.category || "Other";
      if (!cats.has(cat)) cats.set(cat, []);
      cats.get(cat).push({ job, count: counts.get(job.id) || 0 });
    });

    return [...cats.entries()]
      .sort((a, b) => catOrder(a[0]) - catOrder(b[0]))
      .map(([name, items]) => ({
        name,
        items,
        total: items.reduce((n, it) => n + it.count, 0),
      }));
  }, [jobs, apps]);

  const term = q.trim().toLowerCase();
  const narrowed = term.length > 0 || statusFilter !== "all";

  const matches = useCallback(
    (a) => {
      if (statusFilter !== "all" && String(a.status).toLowerCase() !== statusFilter) return false;
      if (!term) return true;
      return [fullName(a), a.email, a.job_title, a.highest_qualification, a.mobile].join(" ").toLowerCase().includes(term);
    },
    [term, statusFilter]
  );

  // sections shown on the right
  const sections = useMemo(() => {
    return tree
      .filter((c) => filter.cat === "all" || c.name === filter.cat)
      .map((c) => {
        const items = c.items
          .filter((it) => !filter.jobId || it.job.id === filter.jobId)
          .map((it) => ({
            job: it.job,
            applicants: apps.filter((a) => a.job_id === it.job.id && matches(a)),
          }))
          // hide empty positions unless one was picked on purpose
          .filter((it) => it.applicants.length > 0 || (filter.jobId && !narrowed));
        return {
          name: c.name,
          items,
          total: items.reduce((n, it) => n + it.applicants.length, 0),
        };
      })
      .filter((s) => s.items.length > 0);
  }, [tree, apps, filter, matches, narrowed]);

  const shownCount = sections.reduce((n, s) => n + s.total, 0);
  const pendingCount = apps.filter((a) => String(a.status).toLowerCase() === "pending").length;
  const positionCount = tree.reduce((n, c) => n + c.items.length, 0);

  const pickCat = (name) => setFilter({ cat: name, jobId: null });
  const pickJob = (cat, id) => setFilter({ cat, jobId: id });

  if (selected) {
    return (
      <ApplicantDetail
        key={selected.id}
        initial={selected}
        onBack={() => setSelected(null)}
        onBackToJobs={onBack}
        onStatusChange={updateStatus}
      />
    );
  }

  const STATS = [
    { label: "Total applicants", value: apps.length, icon: P.users },
    { label: "Pending review", value: pendingCount, icon: P.clock },
    { label: "Open positions", value: positionCount, icon: P.briefcase },
    { label: "Categories", value: tree.length, icon: P.layers },
  ];

  return (
    <div className="space-y-6">
      {/* heading */}
      <FadeIn>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <Crumbs items={[{ label: "Jobs", onClick: onBack }, { label: "Applicants" }]} />
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Applicants</h1>
            <p className="text-sm text-slate-500">See which doctors applied for which category and position.</p>
          </div>
          <BackButton onClick={onBack}>Back to jobs</BackButton>
        </div>
      </FadeIn>

      {/* stats */}
      <FadeIn delay={60}>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.label} className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary-light text-primary-dark">
                <Ico d={s.icon} className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm text-slate-500">{s.label}</p>
                <p className="text-2xl font-extrabold tracking-tight text-slate-900">{loading ? "–" : s.value}</p>
              </div>
            </div>
          ))}
        </div>
      </FadeIn>

      <div className="grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* sidebar: categories → positions */}
        <FadeIn delay={120}>
          <aside className="rounded-3xl border border-slate-100 bg-white p-3 shadow-sm lg:sticky lg:top-4">
            <p className="px-3 pb-2 pt-2 text-[12px] font-bold uppercase tracking-[0.16em] text-slate-400">Categories</p>

            <button
              onClick={() => pickCat("all")}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                filter.cat === "all" ? "bg-primary-light text-primary-dark" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              All applicants
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${filter.cat === "all" ? "bg-white text-primary-dark" : "bg-slate-100 text-slate-500"}`}>
                {apps.length}
              </span>
            </button>

            <div className="mt-1 space-y-1">
              {loading
                ? [0, 1, 2].map((i) => <div key={i} className="mx-1 h-10 animate-pulse rounded-xl bg-slate-50" />)
                : tree.map((c) => {
                    const catOn = filter.cat === c.name;
                    return (
                      <div key={c.name}>
                        <button
                          onClick={() => pickCat(c.name)}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                            catOn && !filter.jobId ? "bg-primary-light text-primary-dark" : catOn ? "text-primary-dark" : "text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          <span className="truncate">{c.name}</span>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${catOn ? "bg-white text-primary-dark" : "bg-slate-100 text-slate-500"}`}>
                            {c.total}
                          </span>
                        </button>

                        {/* positions expand smoothly under the active category */}
                        <div className={`grid transition-all duration-300 ease-out ${catOn ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                          <div className="overflow-hidden">
                            <div className="ml-5 mt-1 space-y-0.5 border-l border-slate-100 pl-2">
                              {c.items.map(({ job, count }) => {
                                const on = filter.jobId === job.id;
                                return (
                                  <button
                                    key={job.id}
                                    onClick={() => pickJob(c.name, job.id)}
                                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[14px] font-medium transition ${
                                      on ? "bg-primary-light text-primary-dark" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                                    }`}
                                  >
                                    <span className="truncate">{job.title}</span>
                                    <span className="text-xs font-semibold text-slate-400">{count}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
            </div>
          </aside>
        </FadeIn>

        {/* main list */}
        <div className="min-w-0 space-y-4">
          <FadeIn delay={160}>
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                  <Ico d={P.search} />
                </span>
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search by name, email, phone or position…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm capitalize text-slate-700 outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15"
              >
                <option value="all">All statuses</option>
                {APP_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <p className="whitespace-nowrap px-1 text-xs font-medium text-slate-400">
                {loading ? "Loading…" : `${shownCount} applicant${shownCount !== 1 ? "s" : ""}`}
              </p>
            </div>
          </FadeIn>

          {loading ? (
            [0, 1].map((i) => (
              <div key={i} className="animate-pulse rounded-3xl border border-slate-100 bg-white p-5">
                <div className="h-4 w-1/3 rounded bg-slate-100" />
                <div className="mt-2 h-3 w-1/4 rounded bg-slate-100" />
                <div className="mt-5 space-y-2">
                  <div className="h-14 rounded-2xl bg-slate-50" />
                  <div className="h-14 rounded-2xl bg-slate-50" />
                </div>
              </div>
            ))
          ) : error ? (
            <div className="rounded-3xl border border-slate-100 bg-white px-6 py-14 text-center shadow-sm">
              <p className="text-sm font-semibold text-slate-800">{error}</p>
              <button
                onClick={load}
                className="mt-4 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white"
              >
                Try again
              </button>
            </div>
          ) : sections.length === 0 ? (
            <div className="rounded-3xl border border-slate-100 bg-white px-6 py-16 text-center shadow-sm">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-slate-50 text-slate-300">
                <Ico d={P.users} className="h-6 w-6" />
              </span>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                {narrowed ? "No applicants match your filters" : "No applicants yet"}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {narrowed ? "Try a different search or status." : "Applications will appear here as doctors apply."}
              </p>
            </div>
          ) : (
            sections.map((s, si) => (
              <FadeIn key={s.name} delay={200 + si * 60}>
                <section className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-sm">
                  {/* category header */}
                  <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-primary-light px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white text-primary-dark shadow-sm ring-1 ring-inset ring-primary/15">
                        <Ico d={P.layers} />
                      </span>
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">{s.name}</h3>
                        <p className="text-xs text-slate-500">
                          {s.items.length} position{s.items.length !== 1 ? "s" : ""}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-primary-dark ring-1 ring-inset ring-primary/20">
                      {s.total} applicant{s.total !== 1 ? "s" : ""}
                    </span>
                  </div>

                  {/* positions */}
                  <div className="divide-y divide-slate-100">
                    {s.items.map(({ job, applicants }) => (
                      <div key={job.id}>
                        <div className="flex items-center justify-between gap-3 bg-slate-50/60 px-5 py-2.5">
                          <p className="truncate text-[14px] font-bold text-slate-700">
                            {job.title}
                            <span className="ml-2 font-medium text-slate-400">
                              {[job.job_type, job.location].filter(Boolean).join(" · ")}
                            </span>
                          </p>
                          <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-bold text-sky-600">{applicants.length}</span>
                        </div>

                        {applicants.length === 0 ? (
                          <p className="px-5 py-6 text-center text-xs text-slate-400">No one has applied yet</p>
                        ) : (
                          <ul className="divide-y divide-slate-50">
                            {applicants.map((a) => (
                              <li key={a.id}>
                                <button
                                  onClick={() => setSelected(a)}
                                  className="group grid w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-primary-light/60 md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto_auto]"
                                >
                                  <span className="flex min-w-0 items-center gap-3">
                                    <Avatar app={a} size="h-11 w-11 text-sm" />
                                    <span className="min-w-0">
                                      <span className="block truncate text-sm font-semibold text-slate-900">{fullName(a)}</span>
                                      <span className="block truncate text-xs text-slate-500">{a.email}</span>
                                    </span>
                                  </span>

                                  <span className="hidden min-w-0 md:block">
                                    <span className="block truncate text-sm font-medium text-slate-700">{a.highest_qualification || "—"}</span>
                                    <span className="block text-xs text-slate-400">
                                      {a.experience_years != null ? `${a.experience_years} yrs experience` : "Experience n/a"}
                                    </span>
                                  </span>

                                  <span className="hidden min-w-0 md:block">
                                    <span className="block text-sm font-medium text-slate-700">{money(a.expected_salary)}</span>
                                    <span className="block text-xs text-slate-400">Applied {fmtDate(a.created_at)}</span>
                                  </span>

                                  <span className="flex items-center justify-between gap-3 md:justify-end">
                                    <AppStatusPill status={a.status} />
                                    <span className="text-xs text-slate-400 md:hidden">{fmtDate(a.created_at)}</span>
                                  </span>

                                  <span className="hidden h-8 w-8 place-items-center rounded-full border border-slate-200 text-slate-400 transition group-hover:border-primary group-hover:bg-primary group-hover:text-slate-900 md:grid">
                                    <Ico d={P.arrow} className="h-3.5 w-3.5" />
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </FadeIn>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Page                                                                    */
/* ---------------------------------------------------------------------- */

export default function JobsPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [q, setQ] = useState("");
  const [statusTab, setStatusTab] = useState("all");
  const [category, setCategory] = useState("all");

  const [formJob, setFormJob] = useState(undefined); // undefined = closed, null = create, object = edit
  const [viewJob, setViewJob] = useState(null);
  const [deleteJob, setDeleteJob] = useState(null);
  const [applicantsView, setApplicantsView] = useState(null); // null = jobs list, { job } = applicants page (job may be null)
  const [toast, setToast] = useState(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const json = await api("/admin/jobs");
      setJobs(Array.isArray(json.data) ? json.data : []);
    } catch (err) {
      if (err.status !== 401) setError(err.message || "Couldn't load jobs. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openApplicants = (job) => {
    window.scrollTo({ top: 0 });
    setApplicantsView({ job });
  };

  const stats = useMemo(
    () => ({
      total: jobs.length,
      active: jobs.filter((j) => j.status === "active").length,
      inactive: jobs.filter((j) => j.status !== "active").length,
      applications: jobs.reduce((n, j) => n + (j.applications_count || 0), 0),
    }),
    [jobs]
  );

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return jobs.filter((j) => {
      if (statusTab === "active" && j.status !== "active") return false;
      if (statusTab === "inactive" && j.status === "active") return false;
      if (category !== "all" && j.category !== category) return false;
      if (!term) return true;
      return [j.title, j.category, j.location, j.job_type].some((v) => (v || "").toLowerCase().includes(term));
    });
  }, [jobs, q, statusTab, category]);

  const notify = (msg, type = "success") => setToast({ msg, type, id: Date.now() });

  const onSaved = (msg) => {
    setFormJob(undefined);
    notify(msg);
    load(true);
  };

  const onDeleted = () => {
    setDeleteJob(null);
    notify("Job deleted successfully.");
    load(true);
  };

  const tabs = [
    { id: "all", label: "All", count: stats.total },
    { id: "active", label: "Active", count: stats.active },
    { id: "inactive", label: "Inactive", count: stats.inactive },
  ];

  const STAT_CARDS = [
    { label: "Total jobs", value: stats.total },
    { label: "Active", value: stats.active },
    { label: "Inactive", value: stats.inactive },
    { label: "Applications", value: stats.applications },
  ];

  // ---------- Applicants: full page ----------
  if (applicantsView) {
    return (
      <div className={`${inter.className} mx-auto max-w-9xl antialiased`}>
        <ApplicantsPage
          jobs={jobs}
          focusJob={applicantsView.job}
          onBack={() => {
            setApplicantsView(null);
            load(true);
          }}
        />
        <Toast toast={toast} onDone={() => setToast(null)} />
      </div>
    );
  }

  // ---------- Jobs list ----------
  return (
    <div className={`${inter.className} mx-auto max-w-9xl space-y-6 antialiased`}>
      {/* Heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-dark">Careers</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">Jobs</h1>
          <p className="mt-1 text-sm text-slate-500">Create, edit and manage the positions shown on your careers page.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            onClick={() => openApplicants(null)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-primary hover:text-primary-dark"
          >
            <Ico d={P.users} /> All applicants
          </button>
          <button
            onClick={() => setFormJob(null)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-primary-dark hover:text-white"
          >
            <Ico d={P.plus} /> New job
          </button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {STAT_CARDS.map((s) => (
          <div key={s.label} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{s.label}</p>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">{loading ? "–" : s.value}</p>
          </div>
        ))}
      </div>

      {/* Table card */}
      <section className="rounded-2xl border border-slate-100 bg-white shadow-sm">
        {/* toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex w-full gap-1 rounded-xl bg-slate-50 p-1 lg:w-auto">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setStatusTab(t.id)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-1.5 text-sm font-medium transition lg:flex-none ${
                  statusTab === t.id ? "bg-white text-primary-dark shadow-sm" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {t.label}
                <span
                  className={`rounded-full px-1.5 text-xs ${
                    statusTab === t.id ? "bg-primary-light text-primary-dark" : "bg-slate-200/70 text-slate-500"
                  }`}
                >
                  {t.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative sm:w-64">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                <Ico d={P.search} />
              </span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search jobs…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15"
            >
              <option value="all">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        {/* body */}
        {loading ? (
          <div className="divide-y divide-slate-100">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex animate-pulse items-center gap-4 px-5 py-4">
                <div className="h-4 w-1/4 rounded bg-slate-100" />
                <div className="h-4 w-16 rounded bg-slate-100" />
                <div className="h-4 w-24 rounded bg-slate-100" />
                <div className="ml-auto h-6 w-16 rounded-full bg-slate-100" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-800">{error}</p>
            <button
              onClick={() => load()}
              className="mt-4 rounded-xl bg-[#00786f] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#00635c]"
            >
              Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-800">
              {jobs.length === 0 ? "No jobs yet" : "No jobs match your filters"}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {jobs.length === 0 ? "Post your first position to get started." : "Try a different search or filter."}
            </p>
            {jobs.length === 0 && (
              <button
                onClick={() => setFormJob(null)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white"
              >
                <Ico d={P.plus} /> New job
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3 font-semibold">Job</th>
                  <th className="px-5 py-3 font-semibold">Type</th>
                  <th className="px-5 py-3 font-semibold">Location</th>
                  <th className="px-5 py-3 font-semibold">Salary</th>
                  <th className="px-5 py-3 font-semibold">Last date</th>
                  <th className="px-5 py-3 font-semibold">Applicants</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((j) => {
                  const expired = isExpired(j.last_date);
                  return (
                    <tr key={j.id} className="transition hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <button onClick={() => setViewJob(j)} className="text-left">
                          <span className="flex items-center gap-1.5 font-semibold text-slate-900 hover:text-primary-dark">
                            {j.title}
                            {j.is_featured && <Ico d={P.star} className="h-3.5 w-3.5 text-amber-500" />}
                          </span>
                          <span className="mt-0.5 block text-xs text-slate-500">{j.category}</span>
                        </button>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">{j.job_type}</td>
                      <td className="px-5 py-3.5 text-slate-500">{j.location}</td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-medium text-slate-900">{j.salary}</td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <span className={expired ? "font-medium text-red-600" : "text-slate-700"}>{fmtDate(j.last_date)}</span>
                        {expired && <span className="block text-xs text-red-500">Passed</span>}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex min-w-[2rem] justify-center rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-600">
                            {j.applications_count ?? 0}
                          </span>
                          <button
                            onClick={() => openApplicants(j)}
                            aria-label={`View applicants for ${j.title}`}
                            title="View applicants"
                            className="grid h-8 w-8 place-items-center rounded-full border border-slate-200 text-slate-500 transition hover:border-primary hover:bg-primary hover:text-slate-900"
                          >
                            <Ico d={P.arrow} />
                          </button>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusPill status={j.status} />
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-1">
                          <button
                            onClick={() => setViewJob(j)}
                            aria-label={`View ${j.title}`}
                            title="View"
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Ico d={P.eye} />
                          </button>
                          <button
                            onClick={() => setFormJob(j)}
                            aria-label={`Edit ${j.title}`}
                            title="Edit"
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-primary-light hover:text-primary-dark"
                          >
                            <Ico d={P.edit} />
                          </button>
                          <button
                            onClick={() => setDeleteJob(j)}
                            aria-label={`Delete ${j.title}`}
                            title="Delete"
                            className="rounded-lg p-2 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                          >
                            <Ico d={P.trash} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* modals */}
      {formJob !== undefined && (
        <JobFormModal
          key={formJob ? formJob.id : "new"}
          job={formJob}
          onClose={() => setFormJob(undefined)}
          onSaved={onSaved}
        />
      )}
      {viewJob && (
        <ViewModal
          job={viewJob}
          onClose={() => setViewJob(null)}
          onEdit={(j) => {
            setViewJob(null);
            setFormJob(j);
          }}
        />
      )}
      {deleteJob && (
        <DeleteModal
          job={deleteJob}
          onClose={() => setDeleteJob(null)}
          onDeleted={onDeleted}
          onError={(msg) => {
            setDeleteJob(null);
            notify(msg, "error");
          }}
        />
      )}

      <Toast toast={toast} onDone={() => setToast(null)} />
    </div>
  );
}