"use client";

// src/components/layout/PatientProfile.js
// Patient avatar (photo, or initials: "Sahaya Asaha" -> "SA", "Sahaya" -> "S")
// and the "Edit profile" popup (photo, name, email).

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const isDefault = (n) => !n || n.trim().toLowerCase() === "patient";

/** The name to show, or "" when the backend still has the placeholder "Patient". */
export function displayName(user) {
  const n = String(user?.name || "").trim();
  return isDefault(n) ? "" : n;
}

/** One letter for a one-word name, first + last letter for two or more words. */
export function initialsOf(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const SIZES = {
  sm: "h-8 w-8 text-[13px]",
  md: "h-11 w-11 text-base",
  lg: "h-20 w-20 text-2xl",
  xl: "h-24 w-24 text-3xl",
};

export function Avatar({ user, size = "sm", className = "" }) {
  const name = displayName(user);
  const letters = initialsOf(name) || "P";
  const cls = `${SIZES[size] || SIZES.sm} shrink-0 overflow-hidden rounded-full ${className}`;
  if (user?.photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={user.photo} alt={name || "Profile photo"} className={`${cls} object-cover`} />;
  }
  return <span className={`${cls} grid place-items-center bg-primary font-bold tracking-wide text-slate-900`}>{letters}</span>;
}

// Shrinks a picked image to a square JPEG (keeps uploads small and the avatar sharp).
// Resolves { dataUrl, blob }.
function resizeImage(file, size = 512) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      canvas.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
      canvas.toBlob((blob) => (blob ? resolve({ dataUrl, blob }) : reject(new Error("Couldn't read that photo."))), "image/jpeg", 0.88);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file isn't an image we can read. Try a JPG or PNG."));
    };
    img.src = url;
  });
}

const GENDERS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
];

const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
  "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
  "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir",
  "Ladakh", "Lakshadweep", "Puducherry",
];

const field = "w-full rounded-xl px-4 py-3 text-[15px] outline-none ring-1 ring-slate-200 transition placeholder:text-slate-400 focus:ring-2 focus:ring-primary";
const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function Label({ text, optional, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 flex items-baseline justify-between text-sm font-medium text-slate-700">
        {text}
        {optional && <span className="text-xs font-normal text-slate-400">Optional</span>}
      </span>
      {children}
    </label>
  );
}

/**
 * Edit profile popup (photo, name, email, gender, date of birth, address).
 * onSave({ name, email, gender, dob, address, city, state, pincode, photo, photoBlob }) saves and resolves;
 * throw to show an error.
 */
export function ProfileEditor({ user, onSave, onClose }) {
  const [form, setForm] = useState(() => ({
    name: displayName(user),
    email: user?.email || "",
    gender: String(user?.gender || "").toLowerCase(),
    dob: String(user?.dob || "").slice(0, 10),
    address: user?.address || "",
    city: user?.city || "",
    state: user?.state || "",
    pincode: user?.pincode ? String(user.pincode) : "",
  }));
  const [photo, setPhoto] = useState(user?.photo || "");
  const [photoBlob, setPhotoBlob] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, busy]);

  const pickPhoto = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) return setError("Choose an image file (JPG or PNG).");
    if (f.size > 10 * 1024 * 1024) return setError("That photo is over 10 MB. Choose a smaller one.");
    try {
      setError("");
      const { dataUrl, blob } = await resizeImage(f);
      setPhoto(dataUrl);
      setPhotoBlob(blob);
    } catch (err) {
      setError(err.message);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const f = form;
    if (f.name.trim().length < 2) return setError("Enter your name (at least 2 letters).");
    if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return setError("Enter a valid email address, or leave it empty.");
    if (f.dob && f.dob > todayYmd()) return setError("Date of birth can't be in the future.");
    if (f.pincode && !/^[1-9]\d{5}$/.test(f.pincode)) return setError("PIN code should be 6 digits.");
    setBusy(true);
    setError("");
    try {
      await onSave({ ...f, name: f.name.trim(), email: f.email.trim(), photo, photoBlob });
      onClose();
    } catch (err) {
      setError(err.message || "Couldn't save your profile. Please try again.");
      setBusy(false);
    }
  };

  const preview = { ...user, name: form.name || user?.name, photo };

  // Rendered into <body> so it always covers the whole screen (the menu it opens from sits inside the moving navbar).
  // Wide screens: one row of three panels (photo | about you | address), so nothing scrolls.
  // Phones: the same panels stacked in a bottom sheet that scrolls.
  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-label="Edit profile"
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl md:max-w-3xl lg:max-w-[1080px]"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Edit profile</h2>
            <p className="text-sm text-slate-500">Your doctor sees your name, age and gender when you book.</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto p-6 md:grid-cols-2 lg:grid-cols-[230px_1fr_1fr] lg:gap-8">
          {/* Photo + login number */}
          <div className="flex items-center gap-4 rounded-2xl bg-primary-light/70 p-4 md:col-span-2 lg:col-span-1 lg:flex-col lg:items-center lg:justify-center lg:p-5 lg:text-center">
            <Avatar user={preview} size="lg" className="ring-4 ring-white lg:h-24 lg:w-24 lg:text-3xl" />
            <div className="min-w-0 lg:w-full">
              <p className="truncate font-semibold text-slate-900">{form.name.trim() || "Your name"}</p>
              {user?.phone && <p className="text-sm tabular-nums text-slate-500">+{String(user.phone).replace(/^\+/, "")}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2 lg:mt-3 lg:justify-center">
                <button type="button" onClick={() => fileRef.current?.click()} className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary hover:text-slate-900">
                  {photo ? "Change photo" : "Upload photo"}
                </button>
                {photoBlob && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhoto(user?.photo || "");
                      setPhotoBlob(null);
                    }}
                    className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50"
                  >
                    Undo
                  </button>
                )}
              </div>
              <p className="mt-2 text-xs text-slate-500">JPG or PNG, cropped to a square.</p>
              {user?.phone && <p className="mt-3 hidden border-t border-primary/20 pt-3 text-xs text-slate-500 lg:block">Your mobile number is your login, so it can&apos;t be changed here.</p>}
            </div>
            <input ref={fileRef} type="file" accept="image/*" onChange={pickPhoto} className="sr-only" />
          </div>

          {/* About you */}
          <fieldset className="min-w-0 space-y-4">
            <legend className="mb-3 text-sm font-semibold text-slate-900">About you</legend>
            <Label text="Full name">
              <input value={form.name} onChange={set("name")} autoComplete="name" placeholder="Your full name" className={field} />
            </Label>
            <Label text="Email" optional>
              <input type="email" value={form.email} onChange={set("email")} autoComplete="email" placeholder="you@example.com" className={field} />
            </Label>
            <Label text="Date of birth" optional>
              <input type="date" value={form.dob} onChange={set("dob")} max={todayYmd()} className={field} />
            </Label>
            <div>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Gender</span>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Gender">
                {GENDERS.map((g) => (
                  <button
                    key={g.value}
                    type="button"
                    role="radio"
                    aria-checked={form.gender === g.value}
                    onClick={() => setForm((f) => ({ ...f, gender: g.value }))}
                    className={`rounded-xl py-2.5 text-sm font-semibold ring-1 transition ${
                      form.gender === g.value ? "bg-primary text-slate-900 ring-primary" : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-400"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          </fieldset>

          {/* Address */}
          <fieldset className="min-w-0 space-y-4 md:border-l md:border-slate-100 md:pl-6 lg:pl-8">
            <legend className="mb-3 text-sm font-semibold text-slate-900">Address</legend>
            <Label text="Street address" optional>
              <input value={form.address} onChange={set("address")} autoComplete="street-address" placeholder="House no., street, area" className={field} />
            </Label>
            <Label text="City" optional>
              <input value={form.city} onChange={set("city")} autoComplete="address-level2" placeholder="Chennai" className={field} />
            </Label>
            <div className="grid grid-cols-2 gap-4">
              <Label text="State" optional>
                <input value={form.state} onChange={set("state")} list="in-states" autoComplete="address-level1" placeholder="Tamil Nadu" className={field} />
                <datalist id="in-states">
                  {STATES.map((st) => (
                    <option key={st} value={st} />
                  ))}
                </datalist>
              </Label>
              <Label text="PIN code" optional>
                <input
                  value={form.pincode}
                  onChange={(e) => setForm((f) => ({ ...f, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) }))}
                  inputMode="numeric"
                  autoComplete="postal-code"
                  placeholder="600001"
                  className={`${field} tabular-nums`}
                />
              </Label>
            </div>
          </fieldset>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          {error ? <p className="text-sm text-rose-600" role="alert">{error}</p> : <span className="hidden sm:block" />}
          <div className="flex gap-2 sm:shrink-0">
            <button type="button" onClick={onClose} disabled={busy} className="flex-1 rounded-xl px-6 py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-50 sm:flex-none">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="flex-1 rounded-xl bg-primary px-8 py-3 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:opacity-60 sm:flex-none">
              {busy ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body
  );
} 