import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TenantFlow | Multi-Tenant SaaS & RBAC Platform",
  description:
    "Multi-tenant workspace platform with granular RBAC, HMAC-signed webhooks, SHA-256 API keys, and audit logging.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased bg-slate-950 text-slate-100">{children}</body>
    </html>
  );
}
