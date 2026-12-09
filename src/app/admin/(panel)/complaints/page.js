"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */
const API_BASE = "https://api.crazystory.in";

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token") || sessionStorage.getItem("token");
}

async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok || json?.status === false) {
    throw new Error(json?.message || `Request failed (${res.status})`);
  }
  return json;
}

/* ------------------------------------------------------------------ */
/* HELPERS                                                             */
/* ------------------------------------------------------------------ */
const TZ = "Asia/Kolkata";

const fmtDate = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  if (isNaN(d.getTime())) return String(v);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: TZ });
};

const fmtDateTime = (v) => {
  if (!v) return "";
  const d = new Date(v);
  if (isNaN(d.getTime())) return String(v);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  });
};

// "12:00:00" -> "12:00 PM"
const fmtTime = (t) => {
  if (!t) return "";
  const [h, m] = String(t).split(":");
  const hh = Number(h);
  if (isNaN(hh)) return String(t);
  return `${String(hh % 12 || 12).padStart(2, "0")}:${m} ${hh >= 12 ? "PM" : "AM"}`;
};

// "2026-12-09 12:21:57" -> "12:21 PM"
const fmtJoined = (v) => {
  if (!v) return "Not joined";
  const part = String(v).includes(" ") ? String(v).split(" ")[1] : String(v);
  return fmtTime(part);
};

// "919025004690" -> "+91 90250 04690"
const fmtPhone = (p) => {
  if (!p) return "";
  const d = String(p).replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  if (d.length === 10) return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
  return `+${d}`;
};

const rupee = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

function normStatus(raw = "") {
  const s = String(raw).toLowerCase();
  if (s.includes("review")) return "Under review";
  if (s.includes("reject")) return "Rejected";
  if (s.includes("resolved") || s.includes("complete") || s.includes("refund")) return "Resolved";
  return "Open";
}

function normRole(raw = "") {
  const s = String(raw).toLowerCase();
  if (s.includes("admin")) return "admin";
  if (s.includes("therap") || s.includes("doctor")) return "therapist";
  if (s.includes("system")) return "system";
  return "patient";
}

/* ------------------------------------------------------------------ */
/* NORMALIZERS – mapped to your real API response                      */
/* ------------------------------------------------------------------ */
function normDispute(d) {
  const b = d.booking || {};
  return {
    id: d.id,
    code: `DSP-${d.id}`,
    bookingId: d.booking_reference || b.booking_reference || `#${d.booking_id}`,
    reason: d.reason || "Complaint",
    status: normStatus(d.status),
    raisedOn: fmtDate(d.created_at),

    patient: {
      name: b.patient_name || d.patient?.name || `Patient #${d.patient_id}`,
      phone: fmtPhone(b.patient_phone || d.patient?.phone),
      email: b.patient_email || d.patient?.email || "",
    },
    // list API only sends therapist_id; if you add a therapist relation in backend, name shows automatically
    therapist: {
      name: d.therapist?.name || b.therapist?.name || d.therapist_name || `Therapist #${d.therapist_id}`,
      phone: fmtPhone(d.therapist?.phone || b.therapist?.phone),
    },

    service: [b.mode_of_session || b.session_type, b.plan_type].filter(Boolean).join(" · ") || "—",
    sessionsCount: b.sessions_count || 1,
    sessionDate: fmtDate(b.booking_date),
    sessionTime: b.start_time ? `${fmtTime(b.start_time)} – ${fmtTime(b.end_time)}` : "",
    amount: Number(b.total_amount || 0),
    paymentStatus: b.payment_status || "",
    paymentId: b.payment_id || "",
    notes: b.notes || "",
    patientJoined: fmtJoined(b.patient_joined_at),
    therapistJoined: fmtJoined(b.therapist_joined_at),
  };
}

function normMessage(m) {
  return {
    id: m.id,
    from: normRole(m.sender_type),
    text: m.message || "",
    time: fmtDateTime(m.created_at),
  };
}

/* ------------------------------------------------------------------ */
/* STYLES                                                              */
/* ------------------------------------------------------------------ */
const STATUS_STYLE = {
  Open: "bg-red-50 text-red-600 ring-red-100",
  "Under review": "bg-amber-50 text-amber-700 ring-amber-100",
  Resolved: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  Rejected: "bg-slate-100 text-slate-600 ring-slate-200",
};

const ROLE_STYLE = {
  patient: { label: "Patient", badge: "bg-sky-50 text-sky-700", bubble: "bg-slate-100 text-slate-800" },
  therapist: { label: "Therapist", badge: "bg-amber-50 text-amber-700", bubble: "bg-amber-50 text-slate-800" },
  admin: { label: "Admin", badge: "bg-primary-light text-primary-dark", bubble: "bg-primary text-slate-900" },
  system: { label: "System", badge: "", bubble: "" },
};

const FILTERS = ["All", "Open", "Under review", "Resolved", "Rejected"];

const initials = (name = "") =>
  name
    .replace("Dr. ", "")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/* ------------------------------------------------------------------ */
/* PAGE                                                                */
/* ------------------------------------------------------------------ */
export default function ComplaintsPage() {
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");

  const [filter, setFilter] = useState("All");
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState(null);

  const [messages, setMessages] = useState([]);
  const [msgLoading, setMsgLoading] = useState(false);
  const [msgError, setMsgError] = useState("");

  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  // action panel: null | "review" | "resolve" | "reject"
  const [action, setAction] = useState(null);
  const [resolveMode, setResolveMode] = useState("refund");
  const [note, setNote] = useState("");
  const [acting, setActing] = useState(false);
  const [toast, setToast] = useState(null); // { type: "ok" | "err", text }

  const chatEndRef = useRef(null);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  /* ---------- (1) dispute list + stats ---------- */
  const loadList = useCallback(async () => {
    try {
      setListError("");
      const json = await api("/api/admin/disputes");
      const raw = Array.isArray(json?.data) ? json.data : json?.data?.data || [];
      const list = raw.map(normDispute);
      setItems(list);
      setStats(json?.stats || null);
      setSelectedId((cur) => cur ?? (list[0]?.id ?? null));
    } catch (e) {
      setListError(e.message);
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  /* ---------- (2) chat messages ---------- */
  const loadMessages = useCallback(async (id, silent = false) => {
    if (!id) return;
    try {
      if (!silent) setMsgLoading(true);
      setMsgError("");
      const json = await api(`/api/admin/disputes/${id}/messages`);
      const raw = Array.isArray(json?.data) ? json.data : json?.data?.data || [];
      setMessages(raw.map(normMessage));
    } catch (e) {
      setMsgError(e.message);
      setMessages([]);
    } finally {
      setMsgLoading(false);
    }
  }, []);

  useEffect(() => {
    setAction(null);
    setNote("");
    setReply("");
    if (selectedId) loadMessages(selectedId);
    else setMessages([]);
  }, [selectedId, loadMessages]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  /* ---------- derived ---------- */
  const counts = useMemo(() => {
    const computed = { All: items.length };
    FILTERS.slice(1).forEach((f) => (computed[f] = items.filter((i) => i.status === f).length));
    if (!stats) return computed;
    return {
      All: stats.total ?? computed.All,
      Open: stats.open ?? computed.Open,
      "Under review": stats.under_review ?? computed["Under review"],
      Resolved: stats.resolved ?? computed.Resolved,
      Rejected: stats.rejected ?? computed.Rejected,
    };
  }, [items, stats]);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    return items.filter((i) => {
      if (filter !== "All" && i.status !== filter) return false;
      if (!term) return true;
      return [i.code, i.bookingId, i.patient.name, i.therapist.name, i.reason]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [items, filter, q]);

  const selected = items.find((i) => i.id === selectedId) || null;

  const senderName = (role) => {
    if (role === "admin") return "Admin";
    if (role === "therapist") return selected?.therapist.name || "Therapist";
    return selected?.patient.name || "Patient";
  };

  /* ---------- (3) send reply ---------- */
  const sendReply = async () => {
    const message = reply.trim();
    if (!message || !selected || sending) return;
    try {
      setSending(true);
      await api(`/api/admin/disputes/${selected.id}/send`, { method: "POST", body: { message } });
      setReply("");
      await loadMessages(selected.id, true);
    } catch (e) {
      showToast("err", e.message);
    } finally {
      setSending(false);
    }
  };

  /* ---------- status actions ---------- */
  const openAction = (type) => {
    setAction(type);
    setNote("");
    setResolveMode("refund");
  };

  const submitAction = async () => {
    if (!selected || !action || acting) return;
    const trimmed = note.trim();
    try {
      setActing(true);
      let res;

      if (action === "review") {
        res = await api(`/api/admin/disputes/${selected.id}/status`, {
          method: "PUT",
          body: { status: "under_review", note: trimmed || "We are checking this complaint." },
        });
      } else if (action === "resolve") {
        res = await api(`/api/admin/disputes/${selected.id}/resolve`, {
          method: "PUT",
          body: {
            action: resolveMode,
            note: trimmed || (resolveMode === "refund" ? "Refund processed to patient." : "Dispute resolved."),
          },
        });
      } else {
        res = await api(`/api/admin/disputes/${selected.id}/resolve`, {
          method: "PUT",
          body: { action: "reject", note: trimmed || "Complaint rejected." },
        });
      }

      showToast("ok", res?.message || "Updated");
      setAction(null);
      setNote("");
      await Promise.all([loadList(), loadMessages(selected.id, true)]);
    } catch (e) {
      showToast("err", e.message);
    } finally {
      setActing(false);
    }
  };

  const actionTitle = {
    review: "Start review",
    resolve: "Mark resolved",
    reject: "Reject complaint",
  };

  /* ------------------------------------------------------------------ */
  return (
    <div>
      {/* Toast */}
      {toast && (
        <div
          className={`fixed right-4 top-20 z-50 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ring-1 ${
            toast.type === "ok"
              ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
              : "bg-red-50 text-red-600 ring-red-100"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Header */}
      <p className="text-sm font-medium text-primary-dark">Complaints</p>
      <h1 className="mt-1 text-3xl font-bold text-slate-900">Complaints &amp; disputes</h1>
      <p className="mt-1 text-slate-500">
        Bookings with a complaint. Click one to read the conversation between patient, therapist and admin.
      </p>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ["Total complaints", counts.All],
          ["Open", counts.Open],
          ["Under review", counts["Under review"]],
          ["Resolved", counts.Resolved],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">{value ?? 0}</p>
          </div>
        ))}
      </div>

      {/* Master / detail */}
      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        {/* LIST */}
        <section
          className={`overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100 lg:col-span-2 ${
            selected ? "hidden lg:block" : ""
          }`}
        >
          <div className="space-y-3 border-b border-slate-100 p-4">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search booking, patient, reason..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15"
            />
            <div className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    filter === f ? "bg-primary-light text-primary-dark" : "text-slate-500 hover:bg-slate-50"
                  }`}
                >
                  {f} <span className="opacity-60">{counts[f] ?? 0}</span>
                </button>
              ))}
            </div>
          </div>

          <ul className="max-h-[640px] divide-y divide-slate-100 overflow-y-auto">
            {listLoading && (
              <li className="flex justify-center p-8">
                <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-primary/25 border-t-primary-dark" />
              </li>
            )}

            {!listLoading && listError && (
              <li className="p-6 text-center text-sm text-red-600">
                {listError}
                <button
                  onClick={() => {
                    setListLoading(true);
                    loadList();
                  }}
                  className="mt-3 block w-full text-sm font-medium text-primary-dark"
                >
                  Try again
                </button>
              </li>
            )}

            {!listLoading && !listError && visible.length === 0 && (
              <li className="p-8 text-center text-sm text-slate-500">No complaints match this filter.</li>
            )}

            {visible.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full px-4 py-4 text-left transition hover:bg-slate-50 ${
                    selectedId === c.id ? "bg-primary-light/50" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{c.bookingId}</p>
                      <p className="mt-0.5 truncate text-sm text-slate-700">{c.reason}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {c.patient.name} with {c.therapist.name}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ${STATUS_STYLE[c.status]}`}>
                      {c.status}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                    <span>{c.code}</span>
                    <span>Raised {c.raisedOn}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* DETAIL */}
        <section className={`lg:col-span-3 ${selected ? "" : "hidden lg:block"}`}>
          {!selected ? (
            <div className="flex h-full min-h-[320px] items-center justify-center rounded-2xl bg-white p-8 text-center text-sm text-slate-500 shadow-sm ring-1 ring-slate-100">
              {listLoading ? "Loading..." : "Select a complaint from the list to see the chat."}
            </div>
          ) : (
            <div className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
              {/* Booking summary */}
              <div className="border-b border-slate-100 p-5">
                <button
                  onClick={() => setSelectedId(null)}
                  className="mb-3 text-sm font-medium text-primary-dark lg:hidden"
                >
                  Back to list
                </button>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-slate-900">{selected.bookingId}</h2>
                    <p className="text-sm text-slate-500">
                      {selected.code} · raised on {selected.raisedOn}
                    </p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${STATUS_STYLE[selected.status]}`}>
                    {selected.status}
                  </span>
                </div>

                <p className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  <span className="text-xs text-slate-400">Complaint reason</span>
                  <span className="mt-0.5 block font-medium text-slate-900">{selected.reason}</span>
                </p>

                <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                  <div className="min-w-0">
                    <dt className="text-xs text-slate-400">Patient</dt>
                    <dd className="font-medium text-slate-900">{selected.patient.name}</dd>
                    <dd className="text-xs text-slate-500">{selected.patient.phone}</dd>
                    <dd className="truncate text-xs text-slate-500">{selected.patient.email}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-slate-400">Therapist</dt>
                    <dd className="font-medium text-slate-900">{selected.therapist.name}</dd>
                    {selected.therapist.phone && (
                      <dd className="text-xs text-slate-500">{selected.therapist.phone}</dd>
                    )}
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-slate-400">Session</dt>
                    <dd className="font-medium text-slate-900">{selected.service}</dd>
                    <dd className="text-xs text-slate-500">{selected.sessionDate}</dd>
                    <dd className="text-xs text-slate-500">{selected.sessionTime}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-slate-400">Amount</dt>
                    <dd className="font-medium text-slate-900">{rupee(selected.amount)}</dd>
                    <dd className="text-xs capitalize text-slate-500">Payment {selected.paymentStatus || "—"}</dd>
                  </div>
                </dl>

                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500">
                  <span>
                    Patient joined: <span className="font-medium text-slate-700">{selected.patientJoined}</span>
                  </span>
                  <span>
                    Therapist joined: <span className="font-medium text-slate-700">{selected.therapistJoined}</span>
                  </span>
                  {selected.notes && (
                    <span>
                      Session notes: <span className="font-medium text-slate-700">{selected.notes}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Chat thread */}
              <div className="max-h-[380px] min-h-[260px] space-y-4 overflow-y-auto bg-slate-50/60 p-5">
                {msgLoading && (
                  <div className="flex justify-center py-10">
                    <div className="h-6 w-6 animate-spin rounded-full border-[3px] border-primary/25 border-t-primary-dark" />
                  </div>
                )}

                {!msgLoading && msgError && (
                  <p className="py-10 text-center text-sm text-red-600">
                    {msgError}
                    <button
                      onClick={() => loadMessages(selected.id)}
                      className="mt-2 block w-full font-medium text-primary-dark"
                    >
                      Try again
                    </button>
                  </p>
                )}

                {!msgLoading && !msgError && messages.length === 0 && (
                  <p className="py-10 text-center text-sm text-slate-500">No messages yet. Send the first reply below.</p>
                )}

                {!msgLoading &&
                  messages.map((m) => {
                    if (m.from === "system") {
                      return (
                        <p key={m.id} className="text-center text-xs text-slate-400">
                          {m.text} · {m.time}
                        </p>
                      );
                    }
                    const role = ROLE_STYLE[m.from];
                    const mine = m.from === "admin";
                    const name = senderName(m.from);
                    return (
                      <div key={m.id} className={`flex gap-3 ${mine ? "flex-row-reverse" : ""}`}>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                          {initials(name)}
                        </span>
                        <div className={`max-w-[80%] ${mine ? "items-end text-right" : ""}`}>
                          <div className={`mb-1 flex flex-wrap items-center gap-2 text-xs ${mine ? "justify-end" : ""}`}>
                            <span className="font-medium text-slate-700">{name}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${role.badge}`}>
                              {role.label}
                            </span>
                            <span className="text-slate-400">{m.time}</span>
                          </div>
                          <p className={`inline-block rounded-2xl px-4 py-2.5 text-left text-sm ${role.bubble}`}>
                            {m.text}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                <div ref={chatEndRef} />
              </div>

              {/* Reply box */}
              <div className="flex gap-2 border-t border-slate-100 p-4">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && sendReply()}
                  placeholder="Reply as admin..."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-4 focus:ring-primary/15"
                />
                <button
                  onClick={sendReply}
                  disabled={!reply.trim() || sending}
                  className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-slate-900 transition hover:opacity-90 disabled:opacity-40"
                >
                  {sending ? "Sending..." : "Send"}
                </button>
              </div>

              {/* Status actions */}
              <div className="border-t border-slate-100 bg-white p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-sm font-medium text-slate-500">Update status</span>

                  {selected.status === "Open" && (
                    <button
                      onClick={() => openAction("review")}
                      className="rounded-xl bg-amber-50 px-4 py-2 text-sm font-medium text-amber-700 ring-1 ring-amber-100 transition hover:bg-amber-100"
                    >
                      Start review
                    </button>
                  )}

                  {(selected.status === "Open" || selected.status === "Under review") && (
                    <>
                      <button
                        onClick={() => openAction("resolve")}
                        className="rounded-xl bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 ring-1 ring-emerald-100 transition hover:bg-emerald-100"
                      >
                        Mark resolved
                      </button>
                      <button
                        onClick={() => openAction("reject")}
                        className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-medium text-slate-600 ring-1 ring-slate-200 transition hover:bg-slate-200"
                      >
                        Reject complaint
                      </button>
                    </>
                  )}

                  {(selected.status === "Resolved" || selected.status === "Rejected") && (
                    <span className="text-sm text-slate-400">This complaint is closed.</span>
                  )}

                  <a
                    href="/admin/refunds"
                    className="ml-auto rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:border-primary hover:text-primary-dark"
                  >
                    Go to Refund Desk
                  </a>
                </div>

                {/* Confirm panel */}
                {action && (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-sm font-semibold text-slate-900">{actionTitle[action]}</p>

                    {action === "resolve" && (
                      <div className="mt-3 space-y-2 text-sm">
                        <label className="flex cursor-pointer items-start gap-2">
                          <input
                            type="radio"
                            name="resolveMode"
                            checked={resolveMode === "refund"}
                            onChange={() => setResolveMode("refund")}
                            className="mt-1"
                          />
                          <span>
                            <span className="font-medium text-slate-900">Refund the patient</span>
                            <span className="block text-xs text-slate-500">
                              Booking and platform earnings are cancelled.
                            </span>
                          </span>
                        </label>
                        <label className="flex cursor-pointer items-start gap-2">
                          <input
                            type="radio"
                            name="resolveMode"
                            checked={resolveMode === "complete"}
                            onChange={() => setResolveMode("complete")}
                            className="mt-1"
                          />
                          <span>
                            <span className="font-medium text-slate-900">Resolve without refund</span>
                            <span className="block text-xs text-slate-500">Booking stays completed.</span>
                          </span>
                        </label>
                      </div>
                    )}

                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      rows={2}
                      placeholder="Add a note (optional)"
                      className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15"
                    />

                    <div className="mt-3 flex justify-end gap-2">
                      <button
                        onClick={() => setAction(null)}
                        disabled={acting}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={submitAction}
                        disabled={acting}
                        className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-slate-900 transition hover:opacity-90 disabled:opacity-40"
                      >
                        {acting ? "Saving..." : "Confirm"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}