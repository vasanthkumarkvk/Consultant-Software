// src/app/admin/page.js
// URL: /admin -> send people to the dashboard (the panel layout handles the login check).
import { redirect } from "next/navigation";

export default function AdminIndex() {
  redirect("/admin/dashboard");
}
