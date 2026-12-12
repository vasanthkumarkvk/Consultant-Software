"use client";

import Link from "next/link";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname } from "next/navigation";
import Icon from "@/components/ui/Icon";
import { Avatar, ProfileEditor, displayName } from "@/components/layout/PatientProfile";
import { content, navItems } from "@/data/site";

/* ================================================================== */
/* AUTH (built into this file, no provider or context file needed)     */
/* ================================================================== */
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "https://api.crazystory.in/api";

// verify-otp is confirmed from your Postman call.
// Change send-otp if your backend route is different.
const ENDPOINTS = {
  sendOtp: "/patient/send-otp",
  verifyOtp: "/patient/verify-otp",
  // "Edit profile": multipart form-data with name, email, gender, dob, address, city, state,
  // pincode and profile_photo (file). Returns the saved patient in `data`.
  updateProfile: "/patient/profile/update",
  // the patient's saved details: name, email, gender, dob, address, city, state, pincode, profile_photo
  profile: "/patient/profile",
};

const TOKEN_KEY = "medicore_patient_token";
const USER_KEY = "medicore_patient_user";

const isValidToken = (t) =>
  typeof t === "string" && t.length > 0 && t !== "undefined" && t !== "null";

function clearStorage() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    /* ignore */
  }
}

// THE FIX: the API returns the token as `patient_token`.
function extractSession(data) {
  const token = data?.patient_token ?? data?.token ?? data?.access_token ?? null;
  const user = {
    ...(data?.patient_details || {}),
    ...(data?.user || {}), // user.id wins over patient_details.id
    patient_id: data?.patient_details?.id ?? null,
  };
  return { token, user };
}

// ---- tiny global store (shared by every component that calls useAuth) ----
const SERVER_STATE = { ready: false, token: null, user: null, loginOpen: false };
let state = { ...SERVER_STATE };
let initialized = false;
const listeners = new Set();

function setState(patch) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Restore the session from localStorage. Bad values (like "undefined") are wiped.
function initAuth() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  try {
    const t = localStorage.getItem(TOKEN_KEY);
    const u = localStorage.getItem(USER_KEY);
    if (isValidToken(t)) {
      setState({ ready: true, token: t, user: u ? JSON.parse(u) : null });
      setTimeout(loadProfile, 0); // refresh the saved details from the server once per visit
      return;
    }
    clearStorage();
  } catch {
    clearStorage();
  }
  setState({ ready: true, token: null, user: null });
}

const openLogin = () => setState({ loginOpen: true });
const closeLogin = () => setState({ loginOpen: false });

function logout() {
  clearStorage();
  setState({ token: null, user: null });
}

// Merge changes into the logged-in patient and keep them after a reload.
function updateUser(patch) {
  const user = { ...(state.user || {}), ...patch };
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    /* storage full (e.g. very large photo): keep it for this visit only */
  }
  setState({ user });
  return user;
}

// Files the server returns as "patients/photos/abc.jpg" live under {site}/storage/
const STORAGE_BASE = API_BASE.replace(/\/api\/?$/, "") + "/storage/";
const storageUrl = (p) => (!p ? "" : /^(https?:|data:)/i.test(p) ? p : STORAGE_BASE + String(p).replace(/^\/+/, ""));

// Fields the Edit profile popup can change (all sent to POST /patient/profile/update).
const PROFILE_FIELDS = ["name", "email", "gender", "dob", "address", "city", "state", "pincode"];

// Details from the Edit profile popup. Only filled-in fields are sent, so an empty box never
// wipes something the server already has. The photo goes as the file "profile_photo".
async function saveProfile(values) {
  const fd = new FormData();
  PROFILE_FIELDS.forEach((k) => {
    const v = String(values[k] ?? "").trim();
    if (v) fd.append(k, v);
  });
  if (values.photoBlob) fd.append("profile_photo", values.photoBlob, "profile.jpg");

  const res = await authFetch(ENDPOINTS.updateProfile, { method: "POST", body: fd });
  const d = res?.data || {};
  const patch = {};
  PROFILE_FIELDS.forEach((k) => {
    patch[k] = d[k] ?? values[k] ?? state.user?.[k] ?? "";
  });
  patch.photo = d.profile_photo ? storageUrl(d.profile_photo) : values.photo || state.user?.photo || "";
  return updateUser(patch);
}

// True when the server has no real name for this patient yet (new number, or the
// placeholder "Patient"). Those patients are asked for their name once, right after the OTP.
const needsName = (user) => {
  const n = String(user?.name || "").trim().toLowerCase();
  return !n || n === "patient" || /^\+?\d+$/.test(n);
};

// verify-otp returns { patient_token, is_new_user, user: {id, name, phone, role},
// patient_details: {name, email, dob, gender, address, city, state, pincode, profile_photo, ...} }.
// The name, email, gender and photo all come from here, so nothing is typed at login.
// GET /patient/profile -> { data: { id, name, email, phone, dob, gender, address, city, state,
// pincode, profile_photo, patient_id } }. The server copy always wins over what this browser kept,
// so a name or photo changed on another phone shows up here too.
function userFromProfile(d) {
  const patch = { profile_loaded: true };
  ["name", "email", "phone", "gender", "dob", "address", "city", "state", "pincode", "patient_id"].forEach((k) => {
    if (d[k] !== undefined) patch[k] = d[k] ?? "";
  });
  if (d.id) patch.id = d.id;
  patch.profile_photo = d.profile_photo ?? null;
  if (d.profile_photo) patch.photo = storageUrl(d.profile_photo);
  else if (state.user?.photo && !/^data:/i.test(state.user.photo)) patch.photo = ""; // removed on the server
  return patch;
}

let profileRequest = null;
// Loads the profile once at a time (several components can ask together). Never opens the
// login popup: an expired token just signs the patient out quietly. Resolves the user, or null.
function loadProfile() {
  if (!isValidToken(state.token)) return Promise.resolve(null);
  if (profileRequest) return profileRequest;
  const token = state.token;
  profileRequest = fetch(`${API_BASE}${ENDPOINTS.profile}`, {
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
  })
    .then(async (res) => {
      if (res.status === 401) {
        if (state.token === token) logout();
        return null;
      }
      const j = await res.json().catch(() => ({}));
      if (!res.ok || j?.status === false || !j?.data || state.token !== token) return null;
      return updateUser(userFromProfile(j.data));
    })
    .catch(() => null)
    .finally(() => {
      profileRequest = null;
    });
  return profileRequest;
}

function saveSession(data, { keepOpen = false } = {}) {
  const { token, user } = extractSession(data);
  if (!String(user.name || "").trim() && data?.patient_details?.name) user.name = data.patient_details.name;
  if (user.profile_photo && !user.photo) user.photo = storageUrl(user.profile_photo);
  if (!isValidToken(token)) {
    throw new Error("Login succeeded but no token was returned");
  }
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  setState({ token, user, loginOpen: keepOpen, ready: true });
  loadProfile(); // fill in the full saved details (dob, address, photo...) in the background
  return { token, user };
}

async function sendOtp(phone) {
  const res = await fetch(`${API_BASE}${ENDPOINTS.sendOtp}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ phone }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.status === false) {
    throw new Error(data?.message || "Could not send OTP");
  }
  return data;
}

async function verifyOtp(phone, otp) {
  const res = await fetch(`${API_BASE}${ENDPOINTS.verifyOtp}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ phone, otp }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.status === false) {
    throw new Error(data?.message || "Invalid OTP");
  }
  const { user } = extractSession(data);
  const askName = needsName(user) && needsName({ name: data?.patient_details?.name });
  // a patient with no name on file keeps the popup open for the one-time "Your name" step
  return { ...saveSession(data, { keepOpen: askName }), askName };
}

// fetch wrapper that always sends "Authorization: Bearer <token>".
// Usage: const data = await authFetch("/patient/doctors/5");
export async function authFetch(path, options = {}) {
  initAuth();
  const token = state.token;

  if (!isValidToken(token)) {
    openLogin();
    throw new Error("Please log in to continue");
  }

  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const isForm = options.body instanceof FormData;
  const hasBody = options.body !== undefined && !isForm;

  const res = await fetch(url, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    },
    body:
      hasBody && typeof options.body !== "string"
        ? JSON.stringify(options.body)
        : options.body,
  });

  // Server rejected the token: sign out and ask for login again
  if (res.status === 401) {
    logout();
    openLogin();
    throw new Error("Session expired. Please log in again.");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || `Request failed (${res.status})`);
  return data;
}

// Use in any component: const { token, user, isLoggedIn, openLogin, logout, authFetch } = useAuth();
export { loadProfile };

export function useAuth() {
  const s = useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER_STATE
  );

  useEffect(() => {
    initAuth();
  }, []);

  return {
    ...s,
    isLoggedIn: isValidToken(s.token),
    openLogin,
    closeLogin,
    logout,
    sendOtp,
    verifyOtp,
    saveSession,
    updateUser,
    saveProfile,
    loadProfile,
    authFetch,
  };
}

// Loads an authenticated GET endpoint (use it for the doctor details).
// const { data, loading, error, reload } = useAuthedGet(`/patient/doctors/${id}`);
// Pass null as the path to skip the request.
export function useAuthedGet(path) {
  const { ready, isLoggedIn } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);

  useEffect(() => {            
    if (!ready || !path) return;
    if (!isLoggedIn) {
      openLogin();
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError("");

    authFetch(path)
      .then((res) => !cancelled && setData(res?.data ?? res))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [path, ready, isLoggedIn, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data, loading, error, reload };
}

/* ================================================================== */
/* LOGIN MODAL (phone, then OTP; name asked only if the server has none) */
/* ================================================================== */

// Indian mobile numbers: 10 digits, first digit 6, 7, 8 or 9 (never 0).
const MOBILE_RE = /^[6-9]\d{9}$/;

// Keeps only the 10-digit number: drops spaces/dashes, a pasted +91 / 91 in front, and leading zeros.
function cleanMobile(raw) {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.length > 10 && d.startsWith("91")) d = d.slice(2);
  d = d.replace(/^0+/, "");
  return d.slice(0, 10);
}
export function LoginModal() {
  const [step, setStep] = useState("phone"); // "phone" | "otp" | "name"
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState(""); // 10 digits
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const inputRef = useRef(null);

  // The API expects the country code in front: 91XXXXXXXXXX
  const fullPhone = `91${mobile}`;

  useEffect(() => {
    inputRef.current?.focus();
  }, [step]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && closeLogin();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!MOBILE_RE.test(mobile)) return setError("Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9");
    setBusy(true);
    setError("");
    try {
      await sendOtp(fullPhone);
      setStep("otp");
      setOtp("");
      setCooldown(30);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e) => {
    e?.preventDefault();
    if (otp.length !== 6) return setError("Enter the 6-digit OTP");
    setBusy(true);
    setError("");
    try {
      const { askName } = await verifyOtp(fullPhone, otp); // saves the token and closes the modal
      if (askName) {
        setStep("name");
        setBusy(false);
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  // First login only: the server has no name yet, so save it with the profile update API.
  const handleName = async (e) => {
    e?.preventDefault();
    const n = name.trim();
    if (n.length < 2) return setError("Enter your name");
    setBusy(true);
    setError("");
    try {
      await saveProfile({ name: n });
      closeLogin();
    } catch (err) {
      setError(err.message || "Could not save your name");
      setBusy(false);
    }
  };

  const TITLES = { phone: "Login to continue", otp: "Enter OTP", name: "What's your name?" };
  const SUBS = {
    phone: "Enter your mobile number. We'll text you a one-time password.",
    otp: `Sent to +91 ${mobile}`,
    name: "You're logged in. Add your name so your doctor knows who's booking.",
  };

  return (
    <div
      className="fixed inset-0 z-[100] grid place-items-center bg-slate-900/50 p-4 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && closeLogin()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Login"
        className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
      >
        <div className="mb-5 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{TITLES[step]}</h2>
            <p className="mt-1 text-sm text-slate-500">{SUBS[step]}</p>
          </div>
          <button
            type="button"
            onClick={closeLogin}
            aria-label="Close"
            className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {step === "phone" ? (
          <form onSubmit={handleSend} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Mobile number</span>
            <div className="flex items-center overflow-hidden rounded-xl ring-1 ring-slate-200 focus-within:ring-2 focus-within:ring-primary">
              <span className="border-r border-slate-200 bg-slate-50 px-3.5 py-3 text-[15px] font-semibold text-slate-600">+91</span>
              <input
                ref={inputRef}
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder="10-digit mobile number"
                value={mobile}
                maxLength={14}
                onChange={(e) => {
                  const d = cleanMobile(e.target.value);
                  if (d && !/^[6-9]/.test(d)) {
                    setError("Mobile numbers start with 6, 7, 8 or 9");
                    return;
                  }
                  if (error) setError("");
                  setMobile(d);
                }}
                className="w-full px-3.5 py-3 text-[15px] tabular-nums outline-none"
              />
            </div>
            </label>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-primary py-3 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:opacity-60"
            >
              {busy ? "Sending..." : "Send OTP"}
            </button>
          </form>
        ) : step === "name" ? (
          <form onSubmit={handleName} className="space-y-4">
            <input
              ref={inputRef}
              type="text"
              autoComplete="name"
              placeholder="Full name"
              value={name}
              onChange={(e) => {
                if (error) setError("");
                setName(e.target.value.replace(/\s{2,}/g, " ").slice(0, 60));
              }}
              className="w-full rounded-xl px-3.5 py-3 text-[15px] outline-none ring-1 ring-slate-200 transition focus:ring-2 focus:ring-primary"
            />
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-primary py-3 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:opacity-60"
            >
              {busy ? "Saving..." : "Continue"}
            </button>
            <button
              type="button"
              onClick={closeLogin}
              className="w-full text-sm font-medium text-slate-500 hover:text-slate-800"
            >
              Skip for now
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6-digit OTP"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="w-full rounded-xl px-4 py-3 text-center text-lg font-semibold tracking-[0.4em] tabular-nums ring-1 ring-slate-200 outline-none focus:ring-2 focus:ring-primary"
            />
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-primary py-3 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:opacity-60"
            >
              {busy ? "Verifying..." : "Verify & Login"}
            </button>
            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => {
                  setStep("phone");
                  setError("");
                }}
                className="font-medium text-slate-500 hover:text-slate-800"
              >
                Change number
              </button>
              <button
                type="button"
                disabled={cooldown > 0 || busy}
                onClick={handleSend}
                className="font-semibold text-primary-dark disabled:text-slate-400"
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/* ================================================================== */
/* NAVBAR                                                              */
/* ================================================================== */

// How far down the page before scroll direction starts deciding which
// navbar shows. Below this, we always pin to the top bar.
const REVEAL_THRESHOLD = 80;
// Minimum scroll movement (px) before we bother reacting — avoids flicker
// from tiny, jittery scroll deltas.
const DIRECTION_SENSITIVITY = 4;

// Pages where this navbar should NOT show
const HIDDEN_PATHS = ["/admin"];

const ICONS = {
  chevron: "M6 9l6 6 6-6",
  logout: "M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9",
  dashboard: "M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4 12.5-12.5z",
  support: "M3 14v-2a9 9 0 0118 0v2M21 15a2 2 0 01-2 2h-1v-6h1a2 2 0 012 2v2zM3 15a2 2 0 002 2h1v-6H5a2 2 0 00-2 2v2zM18 17v1a3 3 0 01-3 3h-3",
};

// Profile chip (avatar + name). Click it for a small menu: Edit profile, My activities, Team support, Logout.
// `up` opens the menu above the button (used by the bottom dock).
function ProfileMenu({ user, logout, up = false }) {
  const { saveProfile } = useAuth();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const boxRef = useRef(null);

  let parsedUser = user;
  if (typeof user === "string") {
    try {
      parsedUser = JSON.parse(user);
    } catch {
      /* ignore */
    }
  }

  const name = displayName(parsedUser); // "" while the backend still says "Patient"
  const phone = parsedUser?.phone ? `+${String(parsedUser.phone).replace(/^\+/, "")}` : "";
  const firstName = name.split(/\s+/)[0];

  // close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-700 transition";

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open profile menu"
        className={`flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-2 ring-1 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:pr-3 ${
          open ? "ring-primary" : "ring-slate-200"
        }`}
      >
        <Avatar user={parsedUser} size="sm" />
        <span className="hidden max-w-[140px] truncate text-sm font-semibold text-slate-800 md:block">{firstName || "My account"}</span>
        <Icon d={ICONS.chevron} className={`h-4 w-4 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="menu"
          className={`nav-menu absolute right-0 z-[60] w-[min(18rem,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-white p-2 shadow-[0_20px_50px_-20px_rgba(15,40,50,0.4)] ring-1 ring-slate-200 ${
            up ? "bottom-full mb-3 origin-bottom-right" : "top-full mt-3 origin-top-right"
          }`}
        >
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
            <Avatar user={parsedUser} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{name || "Add your name"}</p>
              {phone && <p className="truncate text-xs tabular-nums text-slate-500">{phone}</p>}
            </div>
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setEditing(true);
            }}
            className={`mt-2 ${item} hover:bg-primary-light hover:text-primary-dark`}
          >
            <Icon d={ICONS.edit} className="h-4 w-4" />
            Edit profile
          </button>

          <a href="/activities" role="menuitem" className={`${item} hover:bg-primary-light hover:text-primary-dark`}>
            <Icon d={ICONS.dashboard} className="h-4 w-4" />
            My activities
          </a>

          <a href="/support" role="menuitem" className={`${item} hover:bg-primary-light hover:text-primary-dark`}>
            <Icon d={ICONS.support} className="h-4 w-4" />
            Team support
          </a>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              logout();
            }}
            className={`${item} hover:bg-rose-50 hover:text-rose-600`}
          >
            <Icon d={ICONS.logout} className="h-4 w-4" />
            Logout
          </button>
        </div>
      )}

      {editing && <ProfileEditor user={parsedUser} onSave={saveProfile} onClose={() => setEditing(false)} />}
    </div>
  );
}

// Login button when signed out, profile card when signed in
function AuthButton({ up = false }) {
  const { ready, isLoggedIn, user, openLogin, logout } = useAuth();

  // avoid flicker while localStorage is being read
  if (!ready) return <span className="inline-block h-10 w-24" aria-hidden />;

  if (isLoggedIn) return <ProfileMenu user={user} logout={logout} up={up} />;

  return (
    <button
      onClick={() => openLogin()}
      className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
    >
      Login
    </button>
  );
}

export default function DockNav() {
  const pathname = usePathname() || "";
  const { loginOpen } = useAuth();
  const [active, setActive] = useState("home");
  const [mode, setMode] = useState("top"); // "top" | "dock"
  const lastY = useRef(0);
  const ticking = useRef(false);

  const hidden = HIDDEN_PATHS.some(
    (path) => pathname === path || pathname.startsWith(path + "/")
  );

  useEffect(() => {
    if (hidden) return; // no scroll listener on admin pages

    lastY.current = window.scrollY;

    function onScroll() {
      if (ticking.current) return;
      ticking.current = true;

      requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - lastY.current;

        if (y < REVEAL_THRESHOLD) {
          setMode("top");
        } else if (Math.abs(delta) > DIRECTION_SENSITIVITY) {
          setMode(delta > 0 ? "dock" : "top");
        }

        lastY.current = y;
        ticking.current = false;
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [hidden]);

  // Hide both navbars on admin pages (after all hooks — required by React)
  if (hidden) return null;

  const go = (id) => setActive(id);
  // which menu item is lit: on the home page it follows clicks (Home / Doctors), elsewhere the URL
  const current = pathname === "/" ? active : navItems.find((i) => i.href === pathname || pathname.startsWith(i.href + "/"))?.id;

  return (
    <>
      {/* top navbar — the resting state, visible on load and on scroll-up */}
      <nav
        className={`fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-4 transition-all duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${
          mode === "top"
            ? "translate-y-0 opacity-100"
            : "pointer-events-none -translate-y-20 opacity-0"
        }`}
      >
        <div className="flex w-full max-w-6xl items-center justify-between rounded-2xl border border-slate-200 bg-white/85 px-4 py-2.5 backdrop-blur-md">
          <Link href="/" onClick={() => go("home")} className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-primary text-slate-900">
              <Icon d="M12 5v14M5 12h14" className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold text-slate-900">{content.brand}</span>
          </Link>

          <div className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => {
              const on = current === item.id;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  onClick={() => go(item.id)}
                  className={`flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium transition-all duration-300 ${
                    on
                      ? "bg-primary text-slate-900"
                      : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon d={item.icon} className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>

          <AuthButton />
        </div>
      </nav>

      {/* bottom dock navbar: slides in on scroll-down on desktop; always shown on phones and tablets,
          where the top bar has no room for the menu */}
      <nav
        className={`fixed inset-x-0 bottom-4 z-50 flex justify-center px-3 transition-all duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] sm:bottom-5 sm:px-4 ${
          mode === "dock"
            ? "translate-y-0 opacity-100"
            : "max-lg:translate-y-0 max-lg:opacity-100 lg:pointer-events-none lg:translate-y-20 lg:opacity-0"
        }`}
      >
        <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white/85 p-1.5 shadow-[0_12px_40px_-12px_rgba(15,40,50,0.3)] backdrop-blur-md">
          <span className="hidden items-center gap-2 pl-3 pr-4 sm:flex">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-slate-900">
              <Icon d="M12 5v14M5 12h14" className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold text-slate-900">{content.brand}</span>
          </span>

          {navItems.map((item) => {
            const on = current === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => go(item.id)}
                className={`flex items-center gap-2 rounded-full px-3 py-2.5 sm:px-3.5 text-sm font-medium transition-all duration-300 ${
                  on
                    ? "bg-primary text-slate-900"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon d={item.icon} className="h-4 w-4" />
                <span className={on ? "inline" : "hidden md:inline"}>{item.label}</span>
              </Link>
            );
          })}

          <div className="ml-1 hidden sm:block">
            <AuthButton up />
          </div>
        </div>
      </nav>

      {/* login popup (opened by the Login button or by any request that needs auth) */}
      {loginOpen && <LoginModal />}
    </>
  );
}