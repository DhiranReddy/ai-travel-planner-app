/** Grey placeholder shapes in the layout of the screen that is loading, instead of a spinner. */
function Bone({ className = '' }: { className?: string }) {
  return <div className={`rounded-lg bg-black/[0.06] ${className}`} />;
}

/** Matches TripCard: a photo with the name over it. */
export function TripCardSkeleton() {
  return (
    <div className="overflow-hidden surface animate-pulse max-md:rounded-[22px]">
      <div className="h-[176px] bg-black/[0.06] sm:h-56" />
    </div>
  );
}

export function TripListSkeleton() {
  return (
    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <TripCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-8 bg-neutral-200 w-1/4 rounded"></div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="surface p-6">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-4 h-4 bg-neutral-200 rounded"></div>
              <div className="h-3 bg-neutral-200 w-20 rounded"></div>
            </div>
            <div className="h-8 bg-neutral-200 w-16 rounded mb-1"></div>
            <div className="h-3 bg-neutral-200 w-24 rounded"></div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A trip's overview: photo header, actions, section tabs, then cards. */
export function TripOverviewSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" role="status" aria-label="Loading trip">
      <Bone className="h-[184px] !rounded-[24px] sm:h-[22rem]" />
      <div className="flex gap-2">
        {['w-16', 'w-20', 'w-24', 'w-10'].map((w) => <Bone key={w} className={`h-10 !rounded-full ${w}`} />)}
      </div>
      <Bone className="h-12 !rounded-full" />
      <ListSkeleton rows={4} />
    </div>
  );
}

/** A card of rows: itinerary days, expenses, settings groups. */
export function ListSkeleton({ rows = 5, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div className="surface divide-y divide-line animate-pulse" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 p-4">
          <Bone className="h-10 w-10 shrink-0 !rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Bone className="h-3.5 w-3/4" />
            <Bone className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Passport: intro lines, the cover, then the stamp list. */
export function PassportSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" role="status" aria-label="Loading passport">
      <Bone className="h-4 w-4/5" />
      <Bone className="h-11 w-36 !rounded-full" />
      <div className="flex justify-center rounded-[28px] border border-line py-6">
        <Bone className="aspect-[71/100] w-[210px] !rounded-[22px]" />
      </div>
      <ListSkeleton rows={3} />
    </div>
  );
}
