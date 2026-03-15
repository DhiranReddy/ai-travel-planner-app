import { redirect } from 'next/navigation';

interface PackingListRedirectPageProps {
  params: Promise<{ id: string }>;
}

export default async function PackingListRedirectPage({ params }: PackingListRedirectPageProps) {
  const { id } = await params;
  redirect(`/trips/${id}/planning-tools?tool=packing`);
}
