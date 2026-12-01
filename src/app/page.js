import Hero from "@/components/sections/Hero";
import AppointmentTicker from "@/components/sections/AppointmentTicker";
import Dashboard from "@/components/sections/Dashboard";
import Doctors from "@/components/sections/Doctors";

export default function Home() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f6f9f8] pb-16">
      <Hero />
      <AppointmentTicker />
      <Dashboard />
      <Doctors variant="preview" />
    </main>
  );
}