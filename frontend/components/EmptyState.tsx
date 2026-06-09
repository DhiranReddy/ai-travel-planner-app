import { LucideIcon } from 'lucide-react';
import Link from 'next/link';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="bg-[#fbf7ef] rounded-2xl border border-stone-200 py-20 shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
      <div className="flex flex-col items-center justify-center text-center max-w-md mx-auto px-4">
        <div className="w-16 h-16 bg-stone-100 rounded-2xl flex items-center justify-center mb-6">
          <Icon className="w-8 h-8 text-stone-500" />
        </div>
        <h3 className="text-lg font-semibold text-stone-950 mb-2">{title}</h3>
        <p className="text-sm text-stone-500 mb-6">{description}</p>
        {(actionLabel && (actionHref || onAction)) && (
          actionHref ? (
            <Link
              href={actionHref}
              className="inline-flex items-center gap-2 bg-stone-950 text-[#fbf7ef] px-6 py-3 rounded-full text-sm font-medium hover:bg-stone-800 transition-colors"
            >
              {actionLabel}
            </Link>
          ) : (
            <button
              onClick={onAction}
              className="inline-flex items-center gap-2 bg-stone-950 text-[#fbf7ef] px-6 py-3 rounded-full text-sm font-medium hover:bg-stone-800 transition-colors"
            >
              {actionLabel}
            </button>
          )
        )}
      </div>
    </div>
  );
}
