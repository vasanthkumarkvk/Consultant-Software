// src/components/doctors/payment.js
// Razorpay checkout for a booking.
//
// Flow (all calls carry the patient's Bearer token):
//   1. POST /patient/payment/create-order { booking_id }        -> { order_id, amount, currency, key }
//   2. Razorpay Checkout opens with that order (UPI, cards, net banking, wallets)
//   3. POST /patient/payment/verify { razorpay_order_id, razorpay_payment_id, razorpay_signature }
//                                                                -> the confirmed booking
// The server checks the signature, so a booking is only confirmed after a real payment.
// The Razorpay key comes from the server (create-order), never from this file.

import { patientApi } from "./shared";

export const CREATE_ORDER = "/patient/payment/create-order";
export const VERIFY_PAYMENT = "/patient/payment/verify";
const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
const BRAND_COLOR = "#958BD9";

let loader = null;

/** Loads checkout.js once. */
export function loadRazorpay() {
  if (typeof window === "undefined") return Promise.reject(new Error("Payments only work in the browser."));
  if (window.Razorpay) return Promise.resolve();
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = CHECKOUT_SRC;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        loader = null;
        reject(new Error("The payment window didn't load. Check your internet connection and try again."));
      };
      document.body.appendChild(s);
    });
  }
  return loader;
}

/**
 * Takes payment for a draft booking and returns the confirmed booking from /verify.
 * Errors it can throw:
 *   e.cancelled     the patient closed the payment window (booking stays a draft)
 *   e.verifyFailed  money was taken but the server didn't confirm; e.paymentId is set
 *   e.auth          the login expired
 */
export async function payForBooking({ token, bookingId, brand, description, prefill }) {
  await loadRazorpay();

  const orderRes = await patientApi(CREATE_ORDER, { method: "POST", token, body: { booking_id: bookingId } });
  const order = orderRes?.data;
  if (!order?.order_id || !order?.key) throw new Error("We couldn't start the payment. Please try again.");

  const paid = await new Promise((resolve, reject) => {
    let lastFailure = null;
    const rzp = new window.Razorpay({
      key: order.key,
      order_id: order.order_id,
      amount: order.amount, // in paise, from the server
      currency: order.currency || "INR",
      name: brand,
      description,
      prefill,
      notes: { booking_id: String(bookingId) },
      theme: { color: BRAND_COLOR },
      retry: { enabled: true },
      handler: resolve,
      modal: {
        confirm_close: true,
        ondismiss: () => {
          const e = new Error(lastFailure || "Payment cancelled.");
          e.cancelled = !lastFailure;
          reject(e);
        },
      },
    });
    rzp.on("payment.failed", (r) => {
      // Razorpay lets the patient retry inside the window; remember why it failed in case they close it.
      lastFailure = r?.error?.description ? `Payment failed: ${r.error.description}` : "Payment failed. Please try again.";
    });
    rzp.open();
  });

  try {
    const v = await patientApi(VERIFY_PAYMENT, {
      method: "POST",
      token,
      body: {
        razorpay_order_id: paid.razorpay_order_id,
        razorpay_payment_id: paid.razorpay_payment_id,
        razorpay_signature: paid.razorpay_signature,
      },
    });
    return { booking: v?.data || null, paymentId: paid.razorpay_payment_id };
  } catch (err) {
    if (err.auth) throw err;
    const e = new Error(
      `We received your payment (ID ${paid.razorpay_payment_id}) but couldn't confirm the booking yet. Please don't pay again. Contact us with this payment ID and we'll sort it out.`
    );
    e.verifyFailed = true;
    e.paymentId = paid.razorpay_payment_id;
    throw e;
  }
}