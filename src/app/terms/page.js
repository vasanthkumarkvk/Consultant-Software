// src/app/terms/page.js  ->  URL: /terms
import LegalPage from "@/components/layout/LegalPage";
import { terms } from "@/data/legal";

export const metadata = { title: "Terms & conditions · MediCore" };

export default function TermsPage() {
  return <LegalPage doc={terms} />;
}