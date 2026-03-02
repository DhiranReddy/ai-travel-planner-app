import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { logger } from "@/lib/logger";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Voyanta – Travel, Engineered.",
  description: "Voyanta – AI-powered travel planning platform. Generate collaborative itineraries, manage trips, and explore the world smarter.",
  icons: {
    icon: [
      { url: '/voyanta-icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/voyanta-icon.svg',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Log app initialization (server-side)
  if (typeof window === 'undefined') {
    console.log('🚀 Voyanta – Travel, Engineered. [SSR]');
  }

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className} suppressHydrationWarning>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
