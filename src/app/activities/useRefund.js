"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/layout/DockNav";
import { refundPath } from "./config";
import { REFUND_DEFS } from "./helpers";

/* Merge the live tracking response (GET /patient/refund/{id}/tracking) into the booking object */
export function withLive(b, live) {
  if (!live) return b;
  const c = live.cancellation || {};
  const tr = Array.isArray(live.tracking) ? live.tracking : [];
  const timeline = tr.map((st, i) => {
    const d = REFUND_DEFS[(Number(st.step) || i + 1) - 1] || {};
    const done = String(st.status).toLowerCase() === "completed";
    return { label: st.title || d.label || `Step ${i + 1}`, note: st.note || st.description || (done ? d.doneNote : d.note) || "", at: st.date || "", done };
  });
  let cancelledAt = b.cancelledAt;
  if (!cancelledAt && tr[0]?.date) {
    const x = new Date(tr[0].date);
    if (!Number.isNaN(x.getTime())) cancelledAt = x.toISOString();
  }
  return {
    ...b,
    timeline: timeline.length ? timeline : b.timeline,
    refundAmount: c.refund_amount ?? b.refundAmount,
    refundStatus: c.refund_status ?? b.refundStatus,
    cancelledAt,
  };
}

// Loads the refund tracking and refreshes it every 15 seconds so admin updates show up live
export function useRefundTracking(cid) {
  const { authFetch } = useAuth();
  const [live, setLive] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!cid) return;
    try {
      const res = await authFetch(refundPath(cid, "tracking"));
      if (res && res.status === false) throw new Error(res.message || "Couldn't load refund tracking.");
      setLive(res?.data || null);
      setError("");
    } catch (e) {
      setError(e?.message || "Couldn't load refund tracking.");
    }
  }, [cid, authFetch]);

  useEffect(() => {
    if (!cid) return;
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [cid, load]);

  return { live, error, reload: load };
}