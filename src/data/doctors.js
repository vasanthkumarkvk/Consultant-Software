export const departments = [
  "All",
  "Cardiology",
  "Pediatrics",
  "Orthopedics",
  "Neurology",
  "Dermatology",
  "Gynecology",
];

/* avatar tile colors (flat) */
export const avatarTones = {
  teal: "bg-primary-light text-primary-dark",
  sky: "bg-sky-50 text-sky-700",
  amber: "bg-secondary text-slate-900",
  violet: "bg-violet-50 text-violet-700",
  rose: "bg-rose-50 text-rose-700",
  emerald: "bg-emerald-50 text-emerald-700",
};

export const doctors = [
  {
    id: 1, name: "Dr. Ananya Mehta", dept: "Cardiology", qual: "MD, DM Cardiology",
    exp: 14, langs: "English, Hindi", fee: 800, rating: 4.9, reviews: 312,
    tags: ["Heart failure", "Hypertension"], available: true, nextIn: "Now",
    slots: ["10:30 AM", "11:00 AM", "11:45 AM"], tone: "teal",
  },
  {
    id: 2, name: "Dr. Karthik Iyer", dept: "Pediatrics", qual: "MD Pediatrics",
    exp: 9, langs: "Tamil, English", fee: 600, rating: 4.8, reviews: 268,
    tags: ["Newborn care", "Vaccination"], available: true, nextIn: "17 mins",
    slots: ["10:45 AM", "12:15 PM", "01:00 PM"], tone: "sky",
  },
  {
    id: 3, name: "Dr. Meera Rao", dept: "Orthopedics", qual: "MS Orthopedics",
    exp: 12, langs: "Kannada, English", fee: 900, rating: 4.7, reviews: 190,
    tags: ["Joint replacement", "Sports injury"], available: false, nextIn: "Tomorrow, 9:00 AM",
    slots: ["09:00 AM", "09:30 AM", "10:15 AM"], tone: "amber",
  },
  {
    id: 4, name: "Dr. Arjun Pillai", dept: "Neurology", qual: "DM Neurology",
    exp: 16, langs: "Malayalam, English", fee: 1200, rating: 4.9, reviews: 421,
    tags: ["Epilepsy", "Migraine"], available: true, nextIn: "32 mins",
    slots: ["11:45 AM", "12:30 PM", "02:00 PM"], tone: "violet",
  },
  {
    id: 5, name: "Dr. Divya Sharma", dept: "Dermatology", qual: "MD Dermatology",
    exp: 8, langs: "Hindi, English", fee: 700, rating: 4.8, reviews: 154,
    tags: ["Acne & scars", "Hair loss"], available: true, nextIn: "Now",
    slots: ["11:30 AM", "12:00 PM", "03:15 PM"], tone: "rose",
  },
  {
    id: 6, name: "Dr. Sneha Menon", dept: "Gynecology", qual: "MS OBG",
    exp: 11, langs: "Malayalam, Tamil", fee: 850, rating: 4.9, reviews: 297,
    tags: ["Pregnancy care", "PCOS"], available: false, nextIn: "Today, 4:00 PM",
    slots: ["04:00 PM", "04:30 PM", "05:15 PM"], tone: "emerald",
  },
  {
    id: 7, name: "Dr. Suresh Reddy", dept: "Cardiology", qual: "MD, DNB Cardiology",
    exp: 18, langs: "Telugu, English", fee: 1000, rating: 4.8, reviews: 356,
    tags: ["Angioplasty", "ECG & Echo"], available: true, nextIn: "45 mins",
    slots: ["12:45 PM", "01:30 PM", "02:15 PM"], tone: "sky",
  },
  {
    id: 8, name: "Dr. Pooja Nair", dept: "Pediatrics", qual: "DCH, MD Pediatrics",
    exp: 7, langs: "Malayalam, English", fee: 550, rating: 4.7, reviews: 121,
    tags: ["Child nutrition", "Growth"], available: true, nextIn: "Now",
    slots: ["01:00 PM", "01:45 PM", "02:30 PM"], tone: "amber",
  },
  {
    id: 9, name: "Dr. Naveen Das", dept: "Orthopedics", qual: "MS, DNB Ortho",
    exp: 15, langs: "Hindi, Bengali", fee: 950, rating: 4.8, reviews: 233,
    tags: ["Spine", "Fracture care"], available: false, nextIn: "Tomorrow, 10:00 AM",
    slots: ["10:00 AM", "10:45 AM", "11:30 AM"], tone: "teal",
  },
];