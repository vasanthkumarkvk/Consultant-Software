"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { useAuth } from "@/context/AuthContext";
import { sendOtp, verifyOtp } from "@/lib/api";

const OTP_LENGTH = 6;
const RESEND_SECONDS = 30;
const emptyOtp = () => Array(OTP_LENGTH).fill("");

function OtpBoxes({ value, onChange, disabled }) {
  const refs = useRef([]);

  const setDigit = (i, raw) => {
    const d = raw.replace(/\D/g, "").slice(-1);
    const next = [...value];
    next[i] = d;
    onChange(next);
    if (d && i < OTP_LENGTH - 1) refs.current[i + 1]?.focus();
  };

  const onKeyDown = (i, e) => {
    if (e.key === "Backspace" && !value[i] && i > 0) {
      const next = [...value];
      next[i - 1] = "";
      onChange(next);
      refs.current[i - 1]?.focus();
    }
  };

  const onPaste = (e) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    onChange(Array.from({ length: OTP_LENGTH }, (_, i) => pasted[i] || ""));
    refs.current[Math.min(pasted.length, OTP_LENGTH - 1)]?.focus();
  };

  return (
    <div className="flex justify-between gap-2" onPaste={onPaste}>
      {value.map((d, i) => (
        <input
          key={i}
          ref={(el) => (refs.current[i] = el)}
          value={d}
          disabled={disabled}
          autoFocus={i === 0}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          onChange={(e) => setDigit(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          className="h-12 w-full min-w-0 rounded-xl border border-slate-200 bg-white text-center text-lg font-bold text-slate-900 outline-none focus:border-primary focus:ring-2 focus:ring-primary-light disabled:opacity-60"
        />
      ))}
    </div>
  );
}

export default function LoginModal() {
  const { loginOpen, closeLogin, login } = useAuth();

  const [step, setStep] = useState("phone"); // "phone" | "otp"
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState(emptyOtp());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [cooldown, setCooldown] = useState(0);

  // reset every time the popup opens
  useEffect(() => {
    if (loginOpen) {
      setStep("phone");
      setPhone("");
      setOtp(emptyOtp());
      setLoading(false);
      setError("");
      setInfo("");
      setCooldown(0);
    }
  }, [loginOpen]);

  // lock page scroll + close on Escape
  useEffect(() => {
    if (!loginOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && closeLogin();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [loginOpen, closeLogin]);

  // resend timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  if (!loginOpen) return null;

  const phoneValid = /^[6-9]\d{9}$/.test(phone);
  const otpValue = otp.join("");

  const handleSend = async (e) => {
    e?.preventDefault();
    if (!phoneValid) {
      setError("Enter a valid 10-digit mobile number.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await sendOtp(phone);
      setInfo(res.message || "OTP sent successfully to your WhatsApp.");
      setStep("otp");
      setOtp(emptyOtp());
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    if (otpValue.length !== OTP_LENGTH) {
      setError("Enter the 6-digit OTP.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await verifyOtp(phone, otpValue);
      login(data); // saves token, closes popup, runs the pending action
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] grid place-items-center bg-slate-900/50 px-5"
      onMouseDown={(e) => e.target === e.currentTarget && closeLogin()}
      role="dialog"
      aria-modal="true"
      aria-label="Login"
    >
      <div className="relative w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-2xl sm:p-8">
        <button
          onClick={closeLogin}
          aria-label="Close"
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <Icon d="M6 6l12 12M18 6L6 18" className="h-4 w-4" />
        </button>

        <span className="grid h-11 w-11 place-items-center rounded-full bg-primary text-slate-900">
          <Icon d="M12 5v14M5 12h14" className="h-5 w-5" />
        </span>

        <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900">
          {step === "phone" ? "Login to continue" : "Verify your number"}
        </h2>
        <p className="mt-1.5 text-sm text-slate-500">
          {step === "phone"
            ? "Enter your mobile number. We'll send an OTP on WhatsApp."
            : `Enter the 6-digit OTP sent to +91 ${phone} on WhatsApp.`}
        </p>

        {step === "phone" ? (
          <form onSubmit={handleSend} className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">Mobile number</span>
              <div className="flex items-center rounded-xl border border-slate-200 bg-white focus-within:border-primary focus-within:ring-2 focus-within:ring-primary-light">
                <span className="border-r border-slate-200 px-3.5 text-sm font-semibold text-slate-600">+91</span>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="98765 43210"
                  autoFocus
                  className="w-full rounded-xl bg-transparent px-3.5 py-3 text-sm font-medium text-slate-900 outline-none placeholder:text-slate-300"
                />
              </div>
            </label>

            {error && <p className="text-sm font-medium text-red-600">{error}</p>}

            <button
              type="submit"
              disabled={loading || !phoneValid}
              className="w-full rounded-full bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Sending OTP…" : "Send OTP"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="mt-6 space-y-4">
            <OtpBoxes value={otp} onChange={setOtp} disabled={loading} />

            {info && !error && <p className="text-sm font-medium text-primary-dark">{info}</p>}
            {error && <p className="text-sm font-medium text-red-600">{error}</p>}

            <button
              type="submit"
              disabled={loading || otpValue.length !== OTP_LENGTH}
              className="w-full rounded-full bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Verifying…" : "Verify & continue"}
            </button>

            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => {
                  setStep("phone");
                  setError("");
                  setInfo("");
                }}
                className="font-semibold text-slate-500 hover:text-slate-900"
              >
                Change number
              </button>
              <button
                type="button"
                onClick={handleSend}
                disabled={cooldown > 0 || loading}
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