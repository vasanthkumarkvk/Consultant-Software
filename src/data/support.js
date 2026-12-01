// src/data/support.js
// Contact details used by the footer and the Team support page. Change them here only.
// TODO: replace the phone number and email below with your real support contacts.

export const support = {
  phone: "+91 98765 43210", // shown to patients
  phoneHref: "tel:+919876543210", // same number, digits only
  email: "support@medicore.in",
  hours: "Mon to Sat, 9 AM to 7 PM",
  responseTime: "We reply to emails within one working day.",
};

// Shown on the support page. These numbers are India-wide and free.
export const emergency = {
  general: { label: "Emergency", number: "112" },
  mentalHealth: { label: "Tele-MANAS mental health helpline (24×7)", number: "14416" },
};

export const footerLinks = {
  pages: [
    { label: "Home", href: "/" },
    { label: "About", href: "/about" },
    { label: "Doctors", href: "/doctors" },
    { label: "Jobs", href: "/jobapply" },
    { label: "My activities", href: "/activities" },
  ],
  legal: [
    { label: "Privacy policy", href: "/privacy" },
    { label: "Terms & conditions", href: "/terms" },
  ],
};

// Common questions on the support page
export const supportFaq = [
  {
    q: "How do I book a session?",
    a: "Open Doctors, pick a therapist and tap Book now. Choose the session, mode, date and time, then pay. Your slot is confirmed only after the payment goes through.",
  },
  {
    q: "I left in the middle of a booking. Is it lost?",
    a: "No. Your answers are saved as a draft. The therapist's card shows Continue appointment, and you pick up from the step where you stopped.",
  },
  {
    q: "My payment went through but I don't see the booking.",
    a: "Open My activities and tap Refresh. If it still isn't there after 10 minutes, contact us with the payment ID from your bank or UPI app and we'll sort it out.",
  },
  {
    q: "Can I change or cancel a session?",
    a: "Contact us at least 24 hours before the session and we'll help you move it to another slot with the same therapist.",
  },
  {
    q: "I'm not getting the OTP.",
    a: "Check that the number starts with 6, 7, 8 or 9 and has 10 digits. Wait 30 seconds and tap Resend OTP. If it still doesn't arrive, call us.",
  },
  {
    q: "Who can see what I share?",
    a: "Only your therapist sees the details you give while booking. We never share them with anyone else without your consent.",
  },
];