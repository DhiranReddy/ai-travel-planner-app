import type { Metadata } from "next";
import { Inter, Newsreader } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { SITE_URL } from "@/lib/site";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// Editorial serif for destination names and page titles; optical sizing keeps it crisp large and small.
const newsreader = Newsreader({ subsets: ["latin"], variable: "--font-display", display: "swap", axes: ["opsz"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "./" },
  title: "WandrAI - Plan less. Wander more.",
  description: "WandrAI - AI-powered travel planning platform. Generate collaborative itineraries, manage group trips, and explore the world smarter.",
  icons: {
    icon: [{ url: "/wandrai-icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  manifest: "/manifest.json",
  applicationName: "WandrAI",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "WandrAI",
  },
  formatDetection: { telephone: false },
  openGraph: {
    title: "WandrAI - Plan less. Wander more.",
    description: "Day-by-day trip plans in minutes. Decide together, split costs and share the plan with anyone.",
    siteName: "WandrAI",
    type: "website",
    url: "/",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f7f5f0",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable}`} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}

