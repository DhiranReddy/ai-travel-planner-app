export function TripCardSkeleton() {
  return (
    <div className="bg-neutral-900 rounded-2xl border border-neutral-800 p-6 animate-pulse">
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <div className="h-5 bg-neutral-800 w-3/4 rounded mb-2"></div>
          <div className="flex items-center gap-1.5">
            <div className="w-3.5 h-3.5 bg-neutral-800 rounded"></div>
            <div className="h-3.5 bg-neutral-800 w-24 rounded"></div>
          </div>
        </div>
        <div className="h-7 bg-neutral-800 w-20 rounded-full"></div>
      </div>
      <div className="flex items-center gap-1.5 mb-3">
        <div className="w-3.5 h-3.5 bg-neutral-800 rounded"></div>
        <div className="h-3.5 bg-neutral-800 w-32 rounded"></div>
      </div>
      <div className="space-y-2">
        <div className="h-3.5 bg-neutral-800 w-full rounded"></div>
        <div className="h-3.5 bg-neutral-800 w-4/5 rounded"></div>
      </div>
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
      <div className="h-8 bg-neutral-900 w-1/4 rounded"></div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-neutral-900 rounded-2xl p-6 border border-neutral-800">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-4 h-4 bg-neutral-800 rounded"></div>
              <div className="h-3 bg-neutral-800 w-20 rounded"></div>
            </div>
            <div className="h-8 bg-neutral-800 w-16 rounded mb-1"></div>
            <div className="h-3 bg-neutral-800 w-24 rounded"></div>
          </div>
        ))}
      </div>
    </div>
  );
}
