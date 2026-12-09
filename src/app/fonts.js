// src/app/fonts.js
// One font for the whole app: Figtree (self-hosted from ./fonts, OFL licence), regular 400 for body text.
// To try a different font later, change it here only — every page imports `appFont`.

import localFont from "next/font/local";

export const appFont = localFont({
  src: [
    { path: "./fonts/figtree-latin-wght-normal.woff2", weight: "300 900", style: "normal" },
    { path: "./fonts/figtree-latin-wght-italic.woff2", weight: "300 900", style: "italic" },
  ],
  display: "swap",
  variable: "--font-app",
  fallback: ["system-ui", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
});
