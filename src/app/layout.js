import "./globals.css";
import { appFont } from "./fonts";
import ConditionalNavbar from "@/components/layout/ConditionalNavbar";
import { AuthProvider } from "@/context/AuthContext";
import LoginModal from "@/components/LoginModal";
import SiteFooter from "@/components/layout/SiteFooter";

export const metadata = {
  title: "MediCore",
  description: "One platform to run every ward and desk.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${appFont.variable} ${appFont.className}`}>
      <body>
        <AuthProvider>
          <ConditionalNavbar />
          {children}
          <SiteFooter />
          <LoginModal />
        </AuthProvider>
      </body>
    </html>
  );
}