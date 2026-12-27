import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Funnel_Display, Fraunces, Inter, Outfit, Oswald } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-inter", display: "swap" });
const outfit = Outfit({ subsets: ["latin"], weight: ["100", "200", "300", "600", "800"], variable: "--font-outfit", display: "swap" });
const caption = Oswald({ subsets: ["latin", "cyrillic"], weight: ["400", "600", "700"], variable: "--font-caption", display: "swap" });
// reference display face for the clock and headings, heavy rounded serif for the lyrics
const funnel = Funnel_Display({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700", "800"], variable: "--font-funnel", display: "swap" });
const lyrics = Fraunces({ subsets: ["latin"], weight: ["600", "700", "900"], variable: "--font-lyrics", display: "swap" });

export const metadata: Metadata = {
  title: "AURA — медиаплеер",
  description: "Полные треки, клипы, импорт из Spotify, SoundCloud и Яндекс Музыки, моя волна и эквалайзер.",
};

export const viewport: Viewport = {
  themeColor: "#05040a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // notch / home-indicator safe areas
  interactiveWidget: "resizes-content", // Android: the layout shrinks with the keyboard, sheets stay above it
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={`${inter.variable} ${outfit.variable} ${caption.variable} ${funnel.variable} ${lyrics.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
