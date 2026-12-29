import type { Metadata } from 'next';
import { getSharedPreview, tripDates } from '@/lib/og';

// The page itself is a client component, so the link-preview text lives here.
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const trip = await getSharedPreview((await params).token);
  const title = trip ? `${trip.name} · WandrAI` : 'A trip shared on WandrAI';
  const description = trip
    ? [trip.destinations?.filter(Boolean).join(', '), tripDates(trip)].filter(Boolean).join(' · ') + '. Day-by-day plan, shared on WandrAI.'
    : 'Open the shared itinerary on WandrAI.';
  return {
    title,
    description,
    robots: { index: false }, // share links are unlisted
    openGraph: { title, description, type: 'article', siteName: 'WandrAI' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default function SharedTripLayout({ children }: { children: React.ReactNode }) {
  return children;
}
