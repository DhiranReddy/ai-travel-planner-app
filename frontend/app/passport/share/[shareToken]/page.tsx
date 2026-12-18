'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { LoaderCircle, ShieldAlert } from 'lucide-react';
import PassportCard from '@/components/PassportCard';
import { HometownBadge } from '@/components/HometownPanel';
import { Logo } from '@/components/Logo';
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
    <main className="landing-sky min-h-screen px-4 py-12 text-ink">
      <div className="mx-auto flex max-w-5xl flex-col items-center gap-8 text-center">
        <div>
          <div className="flex justify-center"><Logo /></div>
          <h1 className="mt-6 font-serif text-4xl text-neutral-950">
            {data ? `${data.passport.user_name || 'A traveller'}’s passport` : 'Travel passport'}
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-muted">
            Shared by its owner. Exact locations and trip details stay private.
          </p>
          {data?.hometown?.verified && <div className="mt-3 flex justify-center"><HometownBadge /></div>}
        </div>
        {isLoading && <LoaderCircle className="h-8 w-8 animate-spin text-signal" aria-label="Loading passport" />}
        {isError && (
          <div className="flex max-w-md items-center gap-3 rounded-2xl border border-line bg-white p-5 text-left">
            <ShieldAlert className="h-5 w-5 shrink-0 text-muted" />
            <p className="text-sm text-neutral-700">This link no longer works. Its owner may have turned it off. Ask them for a new one.</p>
          </div>
        )}
        {data && <PassportCard passport={data.passport} stamps={data.stamps} open />}
      </div>
    </main>
  );
}
