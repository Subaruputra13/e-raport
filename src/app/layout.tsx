import type { Metadata, Viewport } from "next";
import { SwRegister } from "@/components/SwRegister";
import "./globals.css";

export const metadata: Metadata = {
  title: "SF Winner E-Rapor Atlet",
  description:
    "Portal Monitoring & E-Rapor Atlet Kelompok Prestasi SF Winner Swimming Club",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SF Winner",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#0369a1",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-brand-50 text-slate-900 antialiased">
        <SwRegister />
        {children}
      </body>
    </html>
  );
}
