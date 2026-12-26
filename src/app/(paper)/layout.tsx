import type { Viewport } from "next";
import { fontVariables } from "@/app/fonts";
import { AdminProvider } from "@/components/admin/AdminProvider";
import { SecretAdminEntrance } from "@/components/auth/SecretAdminEntrance";
import "./paper.css";

export const viewport: Viewport = {
  themeColor: "#eeeeea",
  colorScheme: "light",
};

export default function PaperLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fontVariables} antialiased`}>
      <body className="min-h-svh">
        {children}
        {!process.env.NEXT_PUBLIC_SITE_ADMIN_API_URL && <AdminProvider />}
        <SecretAdminEntrance />
      </body>
    </html>
  );
}
