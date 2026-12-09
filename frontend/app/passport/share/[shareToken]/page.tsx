'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { LoaderCircle, ShieldAlert } from 'lucide-react';
import PassportCard from '@/components/PassportCard';
import { passportService } from '@/lib/passport-service';

export default function SharedPassportPage() {
  const params = useParams();
  const shareToken = params?.shareToken as string;
  const { data, isLoading, isError } = useQuery({
    queryKey: ['shared-passport', shareToken],
    queryFn: () => passportService.getSharedPassport(shareToken),
    enabled: Boolean(shareToken),
    retry: false,
  });

  return (
    <main className="min-h-screen bg-neutral-950 px-4 py-12 text-white">
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-6 text-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-neutral-400">WandrAI</p>
          <h1 className="mt-2 text-2xl font-semibold">Shared travel passport</h1>
          <p className="mt-2 max-w-xl text-sm text-neutral-400">
            This passport was shared by its owner. Exact GPS coordinates and trip identifiers are hidden.
          </p>
        </div>
        {isLoading && <LoaderCircle className="h-8 w-8 animate-spin text-neutral-400" aria-label="Loading passport" />}
        {isError && (
          <div className="flex max-w-md items-center gap-3 rounded-2xl border border-neutral-800 bg-neutral-900 p-5 text-left">
            <ShieldAlert className="h-5 w-5 shrink-0 text-neutral-400" />
            <p className="text-sm text-neutral-300">This passport link is invalid or has been revoked.</p>
          </div>
        )}
        {data && <PassportCard passport={data.passport} stamps={data.stamps} />}
      </div>
    </main>
  );
}
