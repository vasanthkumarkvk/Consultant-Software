"use client";

// src/components/layout/ConditionalNavbar.js
// Shows the public navbar everywhere except on routes listed in HIDE_ON.

import { usePathname } from "next/navigation";
import Navbar from "@/components/layout/DockNav"; // use your actual file name

const HIDE_ON = ["/therapist"]; // add more prefixes here later, e.g. "/admin"

export default function ConditionalNavbar() {
  const pathname = usePathname() || "";
  const hidden = HIDE_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (hidden) return null;
  return <Navbar />;
}