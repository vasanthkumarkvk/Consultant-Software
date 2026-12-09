// src/app/privacy/page.js  ->  URL: /privacy
import LegalPage from "@/components/layout/LegalPage";
import { privacy } from "@/data/legal";

export const metadata = { title: "Privacy policy · MediCore" };

export default function PrivacyPage() {
  return <LegalPage doc={privacy} />;
}