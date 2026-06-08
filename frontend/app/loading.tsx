export default function Loading() {
  return (
    <div className="min-h-screen bg-[#f7f1e8] flex items-center justify-center">
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 bg-[#fbf7ef] border border-stone-200 rounded-2xl mb-4 shadow-sm">
          <div className="w-7 h-7 border-2 border-amber-700 border-t-transparent rounded-full animate-spin"></div>
        </div>
        <p className="text-stone-500 font-medium">Loading...</p>
      </div>
    </div>
  );
}
