import { redirect } from 'next/navigation';

// The former "Review & Pay" mock showed fake prices and a fake payment confirmation.
// Booking/payments are out of MVP scope (PRODUCT_DECISIONS.md), so send users to the trip.
export default async function LegacyTripReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/trips/${encodeURIComponent(id)}`);
}
