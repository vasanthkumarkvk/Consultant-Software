"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://api.crazystory.in/api";

const FIELDS = [
  { key: "platform_commission", label: "Platform commission", hint: "Taken from every session fee" },
  { key: "gateway_fee", label: "Payment gateway fee", hint: "Charged by the payment gateway on the full amount" },
  { key: "gst_rate", label: "GST rate", hint: "Applied on the platform commission" },
  { key: "tds_rate", label: "TDS rate", hint: "Deducted from the therapist's share" },
];

// filter = query param for /admin/revenue/overview (null = all time)
const PERIODS = [
  { id: "month", label: "This month", filter: "this_month" },
  { id: "last", label: "Last month", filter: "last_month" },
  { id: "all", label: "All time", filter: null },
];

const money = (n) =>
  "₹" + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const num = (v) => (v == null || v === "" || isNaN(Number(v)) ? 0 : Number(v));

// same formula as the backend, used only for the live preview
function calc(amount, r) {
  const commission = (amount * r.platform_commission) / 100;
  const gateway = (amount * r.gateway_fee) / 100;
  const gst = (commission * r.gst_rate) / 100;
  const share = amount - commission;
  const tds = (share * r.tds_rate) / 100;
  const payout = share - tds;
  return { amount, commission, gateway, gst, tds, payout };
}

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token") || sessionStorage.getItem("token");
}

export default function SettingsPage() {
  const router = useRouter();

  const [saved, setSaved] = useState(null); // numbers, from GET /admin/settings
  const [draft, setDraft] = useState(null); // strings (input values)
  const [period, setPeriod] = useState("month");
  const [revenue, setRevenue] = useState(null); // { stats, bookings }

  const [loadingSettings, setLoadingSettings] = useState(true);
  const [loadingRevenue, setLoadingRevenue] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [revenueError, setRevenueError] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null); // { type: "ok" | "err", text }

  // small fetch helper with the admin bearer token
  const api = useCallback(
    async (path, { method = "GET", body } = {}) => {
      const token = getToken();
      if (!token) {
        router.replace("/admin/login");
        throw new Error("Please log in again.");
      }
      const res = await fetch(`${API_BASE}${path}`, {
        method,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 401) {
        router.replace("/admin/login");
        throw new Error("Session expired. Please log in again.");
      }
      let json = null;
      try {
        json = await res.json();
      } catch {
        /* non-JSON response */
      }
      if (!res.ok || json?.status === false) {
        const fieldErr = json?.errors ? Object.values(json.errors).flat()[0] : null;
        throw new Error(fieldErr || json?.message || `Request failed (${res.status})`);
      }
      return json;
    },
    [router]
  );

  // GET /admin/settings
  const loadSettings = useCallback(async () => {
    setLoadingSettings(true);
    setLoadError("");
    try {
      const res = await api("/admin/settings");
      const map = {};
      (Array.isArray(res?.data) ? res.data : []).forEach((s) => {
        map[s.key] = num(s.value);
      });
      const next = Object.fromEntries(FIELDS.map((f) => [f.key, map[f.key] ?? 0]));
      setSaved(next);
      setDraft(Object.fromEntries(FIELDS.map((f) => [f.key, String(next[f.key])])));
    } catch (e) {
      setLoadError(e?.message || "Couldn't load settings.");
    } finally {
      setLoadingSettings(false);
    }
  }, [api]);

  // GET /admin/revenue/overview?filter=...
  const loadRevenue = useCallback(
    async (periodId) => {
      const p = PERIODS.find((x) => x.id === periodId);
      setLoadingRevenue(true);
      setRevenueError("");
      try {
        const qs = p?.filter ? `?filter=${p.filter}` : "";
        const res = await api(`/admin/revenue/overview${qs}`);
        setRevenue({
          stats: res?.stats || {},
          bookings: Array.isArray(res?.bookings) ? res.bookings : [],
        });
      } catch (e) {
        setRevenueError(e?.message || "Couldn't load revenue.");
      } finally {
        setLoadingRevenue(false);
      }
    },
    [api]
  );

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    loadRevenue(period);
  }, [period, loadRevenue]);

  const invalid = (v) => v === "" || isNaN(Number(v)) || Number(v) < 0 || Number(v) > 100;
  const changedKeys = useMemo(
    () => (saved && draft ? FIELDS.filter((f) => Number(draft[f.key]) !== saved[f.key]).map((f) => f.key) : []),
    [saved, draft]
  );
  const dirty = changedKeys.length > 0;
  const hasError = draft ? FIELDS.some((f) => invalid(draft[f.key])) : false;

  // PUT /admin/settings/{key} { value } for every changed key
  const save = async () => {
    if (hasError || !dirty || saving) return;
    setSaving(true);
    setMsg(null);
    try {
      for (const key of changedKeys) {
        await api(`/admin/settings/${key}`, { method: "PUT", body: { value: String(Number(draft[key])) } });
      }
      await Promise.all([loadSettings(), loadRevenue(period)]);
      setMsg({ type: "ok", text: "Settings saved. Revenue refreshed." });
    } catch (e) {
      // some keys may have saved before the error, so reload to show the real state
      await loadSettings();
      setMsg({ type: "err", text: e?.message || "Couldn't save settings." });
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    if (!saved) return;
    setDraft(Object.fromEntries(FIELDS.map((f) => [f.key, String(saved[f.key])])));
    setMsg(null);
  };

  const rows = revenue?.bookings || [];
  const st = revenue?.stats || {};
  const sumOf = (k) => rows.reduce((t, x) => t + num(x[k]), 0);
  const totals = {
    amount: st.total_collected ?? sumOf("total_amount"),
    commission: st.total_commission ?? sumOf("commission_amount"),
    gateway: st.total_gateway_fee ?? sumOf("gateway_fee"),
    gst: st.total_gst ?? sumOf("gst_amount"),
    tds: st.total_tds ?? sumOf("tds_amount"),
    payout: st.total_therapist_payout ?? sumOf("therapist_payout"),
    sessions: st.total_sessions ?? rows.length,
  };

  const previewRates = draft ? Object.fromEntries(FIELDS.map((f) => [f.key, invalid(draft[f.key]) ? 0 : Number(draft[f.key])])) : null;
  const preview = previewRates ? calc(1000, previewRates) : null;

  const cards = [
    { label: "Total collected", value: totals.amount, note: `${totals.sessions} sessions`, tone: "bg-slate-900 text-white", sub: "text-slate-300" },
    { label: "Platform commission", value: totals.commission, note: saved ? `Current rate ${saved.platform_commission}%` : "", tone: "bg-primary-dark text-white", sub: "text-primary-light" },
    { label: "Gateway fees", value: totals.gateway, note: saved ? `Current rate ${saved.gateway_fee}% of gross` : "", tone: "bg-white", sub: "text-slate-500" },
    { label: "GST collected", value: totals.gst, note: saved ? `Current rate ${saved.gst_rate}% on commission` : "", tone: "bg-white", sub: "text-slate-500" },
    { label: "TDS deducted", value: totals.tds, note: saved ? `Current rate ${saved.tds_rate}% of therapist share` : "", tone: "bg-white", sub: "text-slate-500" },
    { label: "Therapist payout", value: totals.payout, note: "After commission and TDS", tone: "bg-white", sub: "text-slate-500" },
  ];

  /* ---------- load states ---------- */
  if (loadingSettings && !saved) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-3xl bg-white ring-1 ring-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (loadError && !saved) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 text-center">
        <p className="font-semibold text-slate-900">Couldn&apos;t load settings</p>
        <p className="mt-1 text-sm text-slate-500">{loadError}</p>
        <button
          type="button"
          onClick={loadSettings}
          className="mt-5 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings &amp; revenue</h1>
          <p className="mt-0.5 text-sm text-slate-500">Set commission and tax rates, and see what the platform earns.</p>
        </div>
        <div className="inline-flex rounded-full bg-white p-1 ring-1 ring-slate-200">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                period === p.id ? "bg-primary text-slate-900" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {revenueError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-100">
          <span>{revenueError}</span>
          <button type="button" onClick={() => loadRevenue(period)} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {/* Summary cards */}
      <div className={`grid gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${loadingRevenue ? "opacity-60" : ""}`}>
        {cards.map((c) => (
          <div key={c.label} className={`rounded-3xl border border-slate-200/80 p-5 ${c.tone}`}>
            <p className={`text-xs font-semibold uppercase tracking-wide ${c.sub}`}>{c.label}</p>
            <p className="mt-2 text-3xl font-bold tracking-tight">{money(c.value)}</p>
            <p className={`mt-1 text-sm ${c.sub}`}>{c.note}</p>
          </div>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        {/* Rates form */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 lg:col-span-2">
          <h2 className="text-lg font-bold text-slate-900">Rates</h2>
          <p className="mt-0.5 text-sm text-slate-500">Changes apply to new bookings after saving.</p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {FIELDS.map((f) => {
              const bad = invalid(draft?.[f.key] ?? "");
              return (
                <div key={f.key}>
                  <label htmlFor={f.key} className="text-sm font-semibold text-slate-700">
                    {f.label}
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id={f.key}
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={draft?.[f.key] ?? ""}
                      disabled={saving}
                      onChange={(e) => {
                        setDraft((d) => ({ ...d, [f.key]: e.target.value }));
                        setMsg(null);
                      }}
                      className={`w-full rounded-2xl bg-slate-50 py-3 pl-4 pr-10 text-sm font-semibold outline-none ring-1 focus:bg-white focus:ring-2 disabled:opacity-60 ${
                        bad ? "ring-rose-300 focus:ring-rose-400" : "ring-slate-200 focus:ring-primary-dark"
                      }`}
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">%</span>
                  </div>
                  <p className={`mt-1 text-xs ${bad ? "text-rose-600" : "text-slate-400"}`}>
                    {bad ? "Enter a value between 0 and 100" : f.hint}
                  </p>
                </div>
              );
            })}
          </div>

          {msg && (
            <p
              role="alert"
              className={`mt-5 rounded-xl px-3 py-2 text-sm ${msg.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}
            >
              {msg.text}
            </p>
          )}

          <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={reset}
              disabled={!dirty || saving}
              className="rounded-full px-5 py-2.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!dirty || hasError || saving}
              className="inline-flex min-w-[9rem] items-center justify-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-primary-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-900/30 border-t-slate-900" /> Saving…
                </>
              ) : (
                "Save changes"
              )}
            </button>
          </div>
        </section>

        {/* Live preview */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">Preview</h2>
          <p className="mt-0.5 text-sm text-slate-500">A ₹1,000 session with the rates you typed.</p>

          {preview && (
            <dl className="mt-4 space-y-3 text-sm">
              {[
                ["Session fee", preview.amount, "text-slate-900"],
                ["Platform commission", preview.commission, "text-primary-dark"],
                ["Gateway fee", preview.gateway, "text-slate-700"],
                ["GST on commission", preview.gst, "text-slate-700"],
                ["TDS on therapist share", preview.tds, "text-slate-700"],
              ].map(([k, v, c]) => (
                <div key={k} className="flex items-center justify-between gap-3">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className={`font-semibold ${c}`}>{money(v)}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <dt className="font-semibold text-slate-900">Therapist payout</dt>
                <dd className="text-base font-bold text-emerald-600">{money(preview.payout)}</dd>
              </div>
            </dl>
          )}
        </section>
      </div>

      {/* Transactions */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6">
        <h2 className="text-lg font-bold text-slate-900">Revenue breakdown</h2>
        <p className="mt-0.5 text-sm text-slate-500">Per booking.</p>

        <div className={`mt-4 overflow-x-auto transition-opacity ${loadingRevenue ? "opacity-60" : ""}`}>
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                <th className="py-2.5 pr-3 font-semibold">Booking</th>
                <th className="py-2.5 pr-3 font-semibold">Therapist</th>
                <th className="py-2.5 pr-3 text-right font-semibold">Amount</th>
                <th className="py-2.5 pr-3 text-right font-semibold">Commission</th>
                <th className="py-2.5 pr-3 text-right font-semibold">Gateway</th>
                <th className="py-2.5 pr-3 text-right font-semibold">GST</th>
                <th className="py-2.5 pr-3 text-right font-semibold">TDS</th>
                <th className="py-2.5 text-right font-semibold">Payout</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.booking_reference} className="border-b border-slate-50 last:border-0">
                  <td className="py-3 pr-3">
                    <p className="font-mono text-xs font-semibold text-slate-800">{r.booking_reference}</p>
                    <p className="text-xs text-slate-400">{r.booking_date}</p>
                  </td>
                  <td className="py-3 pr-3 text-slate-700">{r.therapist_name}</td>
                  <td className="py-3 pr-3 text-right font-semibold text-slate-900">{money(r.total_amount)}</td>
                  <td className="py-3 pr-3 text-right text-primary-dark">{money(r.commission_amount)}</td>
                  <td className="py-3 pr-3 text-right text-slate-600">{money(r.gateway_fee)}</td>
                  <td className="py-3 pr-3 text-right text-slate-600">{money(r.gst_amount)}</td>
                  <td className="py-3 pr-3 text-right text-slate-600">{money(r.tds_amount)}</td>
                  <td className="py-3 text-right font-semibold text-emerald-600">{money(r.therapist_payout)}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    {loadingRevenue ? "Loading…" : "No bookings in this period."}
                  </td>
                </tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="border-t border-slate-200 font-bold text-slate-900">
                  <td className="py-3 pr-3" colSpan={2}>Total</td>
                  <td className="py-3 pr-3 text-right">{money(totals.amount)}</td>
                  <td className="py-3 pr-3 text-right">{money(totals.commission)}</td>
                  <td className="py-3 pr-3 text-right">{money(totals.gateway)}</td>
                  <td className="py-3 pr-3 text-right">{money(totals.gst)}</td>
                  <td className="py-3 pr-3 text-right">{money(totals.tds)}</td>
                  <td className="py-3 text-right">{money(totals.payout)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </div>
  );
}