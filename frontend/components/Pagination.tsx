import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function Pagination({ page, totalPages, onPageChange }: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  const button = 'inline-flex h-10 items-center gap-1 rounded-xl border border-neutral-200 bg-white px-3 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50 disabled:opacity-40 disabled:hover:bg-white';
  return (
    <nav className="flex items-center justify-center gap-3 pt-4" aria-label="Pagination">
      <button type="button" className={button} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        <ChevronLeft className="h-4 w-4" /> Previous
      </button>
      <span className="text-sm text-neutral-600" aria-live="polite">Page {page} of {totalPages}</span>
      <button type="button" className={button} disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
        Next <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
}
