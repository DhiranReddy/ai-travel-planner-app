import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "WandrAI - Plan less. Wander more.",
  description: "WandrAI - AI-powered travel planning platform. Generate collaborative itineraries, manage group trips, and explore the world smarter.",
  icons: {
    icon: [{ url: "/wandrai-icon.svg", type: "image/svg+xml" }],
  },
  manifest: "/manifest.json",
  applicationName: "WandrAI",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "WandrAI",
  },
  formatDetection: { telephone: false },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}

