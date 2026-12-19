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
    <div className="rounded-3xl border border-line bg-white py-16">
      <div className="flex flex-col items-center justify-center text-center max-w-md mx-auto px-4">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-mint-soft">
          <Icon className="h-7 w-7 text-signal" aria-hidden="true" />
        </div>
        <h3 className="mb-2 text-lg font-medium text-neutral-950">{title}</h3>
        <p className="mb-6 text-sm text-neutral-600">{description}</p>
        {(actionLabel && (actionHref || onAction)) && (
          actionHref ? (
            <Link
              href={actionHref}
              className="inline-flex items-center gap-2 rounded-full bg-signal px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-signal-hover"
            >
              {actionLabel}
            </Link>
          ) : (
            <button
              onClick={onAction}
              className="inline-flex items-center gap-2 rounded-full bg-signal px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-signal-hover"
            >
              {actionLabel}
            </button>
          )
        )}
      </div>
    </div>
  );
}
