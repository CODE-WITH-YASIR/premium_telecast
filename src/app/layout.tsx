import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { ToastProvider } from "@/context/ToastContext";
import { AuthProvider } from "@/context/AuthContext";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://premium-telecast.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Niyan Live Stream — The Next-Gen Streaming Experience",
    template: "%s · Niyan Live Stream",
  },
  description: "Experience liquid-glass live IPTV television streaming with personal profiles, curated channels, and instantaneous playback.",
  openGraph: {
    title: "Niyan Live Stream — The Next-Gen Streaming Experience",
    description: "Experience liquid-glass live IPTV television streaming with personal profiles, curated channels, and instantaneous playback.",
    url: SITE_URL,
    siteName: "Niyan Live Stream",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Niyan Live Stream — The Next-Gen Streaming Experience",
    description: "Experience liquid-glass live IPTV television streaming with personal profiles, curated channels, and instantaneous playback.",
  },
  alternates: {
    canonical: SITE_URL,
  },
};

export const viewport: Viewport = {
  themeColor: "#070A12",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen font-sans antialiased" style={{ background: 'var(--bg-base)', color: 'var(--text-primary)' }}>
        <ToastProvider>
          <AuthProvider>
            <Header />
            {/* Skip-nav link for keyboard/screen reader users */}
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-xl focus:bg-[var(--primary)] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-black focus:shadow-lg"
            >
              Skip to main content
            </a>
            <main id="main-content" tabIndex={-1}>{children}</main>
            <Footer />
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
