// src/data/about.js
// Everything the About page (/about) says lives here, so it can be edited without touching the layout.
//
// IMPORTANT: the patient stories below are PLACEHOLDERS. Replace them with real feedback
// (with the patient's permission) before going live. While `placeholder: true` is set,
// the page shows a small note under the stories saying so.

// One patient visit from start to finish (shown as the timeline at the top of the page).
export const visitSteps = [
  { time: "9:02", title: "Books online", text: "Picks a doctor, a time and pays. The slot is confirmed straight away." },
  { time: "10:40", title: "Checks in", text: "The front desk sees the booking and adds them to the queue." },
  { time: "10:55", title: "Sees the doctor", text: "Notes, prescriptions and tests go into one patient record." },
  { time: "11:20", title: "Tests & reports", text: "Test requests from the doctor are already on the lab's screen." },
  { time: "11:35", title: "Goes home", text: "Bill and next follow-up show up under the patient's Activities." },
];

// What the software covers. `where` = the page in this app that does it.
export const modules = [
  { name: "Appointments", text: "Online booking with payment up front, so every slot on the calendar is a confirmed visit.", where: "/doctors" },
  { name: "Patient records", text: "One record per patient: visits, doctors seen, prescriptions and bills.", where: "/admin/patients" },
  { name: "Doctors & therapists", text: "Doctors set their own profile, fees, languages and available times.", where: "/therapist/login" },
  { name: "Reports", text: "Monthly revenue, footfall and admissions, downloadable as CSV.", where: "/admin/reports" },
  { name: "Hiring", text: "Open roles and job applications handled from the same admin panel.", where: "/jobapply" },
];

// Who uses MediCore and where they start.
export const audiences = [
  { who: "Patients", text: "Find a doctor, book and pay, then keep track of every session and unfinished booking under Activities.", cta: "Find a doctor", href: "/doctors" },
  { who: "Doctors", text: "Set up a profile once, get approved, then see sessions and earnings in one place.", cta: "Doctor login", href: "/therapist/login" },
  { who: "Hospital staff", text: "Run the front desk, patient records, doctors and reports from the admin panel.", cta: "Staff login", href: "/admin/login" },
];

export const stories = {
  placeholder: true,
  featured: {
    quote: "I booked late at night, paid, and had a confirmed slot for the next evening. I didn't have to call anyone.",
    name: "Patient name",
    detail: "Online sessions, Chennai",
  },
  more: [
    { quote: "I could see all my past sessions and dates in one place, which helped when my doctor asked how often I'd been coming.", name: "Patient name", detail: "In-person visits" },
    { quote: "I stopped halfway through booking to check my calendar. When I came back, everything I'd filled in was still there.", name: "Patient name", detail: "Couple sessions" },
  ],
};

// Booking from the patient's side (shown as a short numbered list).
export const bookingSteps = [
  { title: "Choose a doctor", text: "Filter by language, fee, concern or specialty. Listen to a short voice intro before you decide." },
  { title: "Pick a time and pay", text: "See open slots, choose online or in person, and pay by UPI, card, net banking or wallet." },
  { title: "Meet your doctor", text: "Your slot is confirmed the moment payment goes through. Details reach your email." },
  { title: "Keep track", text: "Every session, with the doctor's name and date, is listed under Activities." },
];

// How patient data and payments are handled. Keep these true to how the system actually works.
export const safeguards = [
  { title: "Login with your phone", text: "Patients sign in with a one-time password sent to their mobile. No passwords to remember or leak." },
  { title: "Payments through Razorpay", text: "Card and UPI details are entered on Razorpay's secure page. MediCore never sees or stores them." },
  { title: "Only your doctor sees your details", text: "What you share while booking goes to the doctor you booked, not to other doctors." },
  { title: "Every doctor is checked", text: "Doctors submit qualifications and ID proof, and the hospital team approves them before they can take bookings." },
];

export const faqs = [
  {
    q: "Do I pay before or after the session?",
    a: "Before. A slot is only confirmed once payment goes through, so the time you pick is held for you and the doctor knows you're coming.",
  },
  {
    q: "What if I stop halfway through booking?",
    a: "Your answers are saved as a draft. Open the same doctor again, or go to Activities, and you'll continue from the step where you stopped.",
  },
  {
    q: "Can I see a doctor in my own language?",
    a: "Yes. Every doctor lists the languages they speak, and you can filter the doctor list by language.",
  },
  {
    q: "Are sessions online or in person?",
    a: "Each doctor chooses what they offer: audio, video, in person at the clinic, or a mix. You pick one while booking.",
  },
  {
    q: "Where do I find my past sessions?",
    a: "Under Activities in the menu. It lists completed and upcoming sessions with the doctor's name, date and time, plus any unfinished bookings.",
  },
  {
    q: "I'm a doctor. How do I join?",
    a: "Use Doctor login to create your profile. Add your details, fees and available times; once the team approves you, patients can book you.",
  },
];