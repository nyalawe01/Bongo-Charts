import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Host_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { CookieConsent } from "@/components/CookieConsent";
import { TopProgressBar } from "@/components/TopProgressBar";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

const hostGrotesk = Host_Grotesk({
  weight: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
  variable: "--font-host-grotesk",
});

const jetbrainsMono = JetBrains_Mono({
  weight: ["400", "600", "700"],
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.bongo-chart.com"),
  title: {
    default: "Bongo Charts — Official Tanzania Music Charts | Top 50 Songs, Albums & Artists",
    template: "%s | Bongo Charts",
  },
  description:
    "Tanzania's official music chart platform. Track weekly, daily, and all-time Top 50 Songs, Top 50 Albums, and Top 25 Artists across Apple Music, YouTube, Spotify, and Audiomack.",
  keywords: [
    "Bongo Charts",
    "Tanzania Music Charts",
    "Bongo Flava Charts",
    "Top 50 Songs Tanzania",
    "Most Streamed Tanzanian Artists",
    "Apple Music Tanzania Top Songs",
    "YouTube Tanzania Music Charts",
    "East Africa Music Charts",
  ],
  alternates: {
    canonical: "https://www.bongo-chart.com",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://www.bongo-chart.com",
    siteName: "Bongo Charts",
    title: "Bongo Charts — Official Tanzania Music Charts",
    description:
      "Discover the songs, albums, and artists shaping Tanzania's music industry. Official All-DSP, Apple Music, YouTube, Audiomack, and All-Time rankings.",
    images: [
      {
        url: "/images/bongo-charts-logo.png",
        width: 1200,
        height: 630,
        alt: "Bongo Charts — Official Tanzania Music Charts",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Bongo Charts — Official Tanzania Music Charts",
    description:
      "Official weekly, daily, and all-time Tanzanian music charts across Apple Music, YouTube, Spotify, and Audiomack.",
    images: ["/images/bongo-charts-logo.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico?v=2", sizes: "any" },
      { url: "/images/bongo-charts-logo.png?v=2", type: "image/png" },
    ],
    shortcut: "/favicon.ico?v=2",
    apple: "/images/bongo-charts-logo.png?v=2",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const adsenseClient =
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || "ca-pub-9673174972612434";

  return (
    <html
      lang="en"
      className={`${hostGrotesk.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/@fontsource/nohemi@5.0.0/900.css"
        />
        {adsenseClient && (
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClient}`}
            crossOrigin="anonymous"
          />
        )}
      </head>
      <body>
        <Suspense fallback={null}>
          <TopProgressBar />
        </Suspense>
        {children}
        <CookieConsent />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}

