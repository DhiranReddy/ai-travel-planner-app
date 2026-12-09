import type { Metadata } from "next";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "./globals.css";
import { Providers } from "./providers";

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
  themeColor: "#292928",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}

