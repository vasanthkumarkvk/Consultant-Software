export const content = {
  brand: "MediCore",
  badge: "Trusted by 200+ hospitals & clinics",
  titleTop: "One platform to run",
  titleAccent: "every ward and desk.",
  subtitle:
    "Appointments, patient records, billing, pharmacy and beds, unified in a workspace your staff will actually enjoy using.",
  points: [
    "OPD & appointments",
    "Billing & insurance",
    "Pharmacy & lab",
    "IPD & bed management",
  ],
  stats: [
    { value: "4.8/5", label: "Customer rating" },
    { value: "99.9%", label: "Uptime" },
    { value: "24 hrs", label: "Go-live setup" },
  ],
};

// Main menu (top bar + bottom dock). `href` is where each item goes.
export const navItems = [
  { id: "home", label: "Home", href: "/", icon: "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9z" },
  { id: "about", label: "About", href: "/about", icon: "M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-4M12 8h.01" },
  { id: "doctors", label: "Doctors", href: "/doctors", icon: "M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8z" },
  { id: "jobs", label: "Jobs", href: "/jobapply", icon: "M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2" },
  { id: "activities", label: "Activities", href: "/activities", icon: "M22 12h-4l-3 9L9 3l-3 9H2" },
];

export const states = [
  "Tamil Nadu", "Karnataka", "Kerala", "Andhra Pradesh",
  "Telangana", "Maharashtra", "Delhi", "Other",
];

export const sizes = ["1 – 50 beds", "51 – 200 beds", "201 – 500 beds", "500+ beds"];

/* status badge colors, shared by Dashboard and AppointmentTicker */
export const tones = {
  teal: "bg-primary-light text-primary-dark",
  amber: "bg-secondary text-slate-900",
  sky: "bg-sky-50 text-sky-700",
  emerald: "bg-emerald-50 text-emerald-700",
  slate: "bg-slate-100 text-slate-600",
};