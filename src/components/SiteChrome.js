"use client";

import { usePathname } from "next/navigation";

// Add any path here where the website navbar/footer should NOT show
const HIDDEN_PATHS = ["/admin"];

export default function SiteChrome({ children }) {
  const pathname = usePathname() || "";

  const hide = HIDDEN_PATHS.some(
    (path) => pathname === path || pathname.startsWith(path + "/")
  );

  if (hide) return null;

  return <>{children}</>;
}