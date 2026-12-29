import { OG_SIZE, getSharedPreview, renderCard, siteCard, tripDates } from '@/lib/og';

export const alt = 'A trip shared on WandrAI';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const trip = await getSharedPreview((await params).token);
  if (!trip) return siteCard();
  const places = trip.destinations?.filter(Boolean).join(', ') || '';
  return renderCard({
    headline: trip.name,
    detail: [places !== trip.name ? places : '', tripDates(trip)].filter(Boolean).join('  ·  '),
    footer: 'Shared itinerary on WandrAI',
  });
}
