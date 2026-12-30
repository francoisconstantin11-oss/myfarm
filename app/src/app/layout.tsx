import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/layout/AppShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Serre Aquaponique — MyFarm Passion",
  description:
    "Application de gestion de culture en serre aquaponique familiale MyFarm Passion (12 tours, 3 bacs, bassin 800 L, 8 plateaux de semis).",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#1F5E3B",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className="min-h-screen bg-[#F8FAF7] text-[var(--color-ink)] antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
