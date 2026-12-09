export default function Loading() {
  return (
    <div className="min-h-screen bg-fog flex items-center justify-center">
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 bg-fog border border-neutral-200 rounded-2xl mb-4 shadow-sm">
          <div className="w-7 h-7 border-2 border-ink border-t-transparent rounded-full animate-spin"></div>
        </div>
        <p className="text-neutral-500 font-medium">Loading...</p>
      </div>
    </div>
  );
}
