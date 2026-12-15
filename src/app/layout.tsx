import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter, Outfit } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-inter", display: "swap" });
const outfit = Outfit({ subsets: ["latin"], weight: ["100", "200", "300", "600", "800"], variable: "--font-outfit", display: "swap" });

export const metadata: Metadata = {
  title: "AURA — медиаплеер",
  description: "Полные треки, клипы вместо обложек, импорт из Spotify и SoundCloud.",
};

export const viewport: Viewport = { themeColor: "#05040a" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={`${inter.variable} ${outfit.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
