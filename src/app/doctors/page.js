// src/app/doctors/page.js
// URL: /doctors ("Doctors" in the top menu and bottom menu).
// Every doctor, with search, sort and the filter panel on the left. Booking works the same as on the home page.
// The home page shows the first 6 of these with a "See all doctors" button that links here.

import Doctors from "@/components/sections/Doctors";

export const metadata = {
  title: "Doctors · MediCore",
  description: "Find a therapist by specialty, language, fee or concern, and book a session.",
};

export default function DoctorsPage() {
  return (
    <main className="min-h-screen bg-primary-light/40 pb-16 pt-28">
      <Doctors variant="full" className="mt-0" />
    </main>
  );
}