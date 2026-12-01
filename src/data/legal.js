// src/data/legal.js
// Text for /privacy and /terms. Plain-language starting drafts: have them checked by your
// lawyer before launch, then edit the wording here.

export const LAST_UPDATED = "1 January 2027";

export const privacy = {
  title: "Privacy policy",
  intro:
    "This policy explains what MediCore collects when you use the site, why we collect it, and the choices you have. We collect only what we need to book and run your sessions.",
  sections: [
    {
      h: "What we collect",
      p: [
        "Your mobile number, which you use to log in with a one-time password.",
        "Details you give us: your name, email, date of birth, gender, address and profile photo.",
        "Booking details: the therapist, session type, mode, date and time you choose, and the year of birth and gender you share while booking.",
        "Payment records: the amount, status and payment ID. Card, UPI and bank details are handled by Razorpay. We never see or store them.",
      ],
    },
    {
      h: "How we use it",
      p: [
        "To log you in, confirm your bookings and show your sessions in My activities.",
        "To share the details you give while booking with the therapist you booked, so they can prepare for the session.",
        "To send messages about your bookings and payments, and to help you when you contact support.",
      ],
    },
    {
      h: "Who we share it with",
      p: [
        "The therapist you book with.",
        "Razorpay, to process payments, and the SMS provider that sends your one-time password.",
        "We don't sell your data, and we don't share it for advertising.",
      ],
    },
    {
      h: "How long we keep it",
      p: ["We keep your account and booking records while your account is active, and for as long as the law requires afterwards."],
    },
    {
      h: "Your choices",
      p: [
        "You can change your name, email, date of birth, gender, address and photo at any time under Edit profile.",
        "To get a copy of your data, or to close your account and delete your data, contact Team support.",
      ],
    },
  ],
};

export const terms = {
  title: "Terms & conditions",
  intro: "These terms apply when you use MediCore to find and book therapists. By booking a session, you agree to them.",
  sections: [
    {
      h: "Your account",
      p: [
        "You log in with your own mobile number and keep your one-time passwords private.",
        "The details you give us should be true and up to date.",
      ],
    },
    {
      h: "Bookings and payment",
      p: [
        "A session is confirmed only after the payment succeeds. Until then it stays a draft and the slot is not held for you.",
        "Prices are shown in Indian rupees and include all charges shown on the Review step.",
      ],
    },
    {
      h: "Changes, cancellations and refunds",
      p: [
        "To move or cancel a session, contact Team support at least 24 hours before it starts.",
        "If a therapist cancels, you can choose another slot or get a full refund.",
      ],
    },
    {
      h: "About the therapy",
      p: [
        "Therapists on MediCore are independent professionals. MediCore checks their identity and qualifications but doesn't provide medical advice itself.",
        "MediCore is not an emergency service. In an emergency, call 112, or the Tele-MANAS helpline on 14416.",
      ],
    },
    {
      h: "Using the site fairly",
      p: ["Don't misuse the site, try to reach data that isn't yours, or book sessions you don't intend to attend."],
    },
    {
      h: "Changes to these terms",
      p: ["We may update these terms. The date at the top shows when they last changed."],
    },
  ],
};