import Link from 'next/link';

/**
 * WandrAI mark: one route that wanders from home (the open ring) to a destination
 * (the brass waypoint), drawn as a W on the passport-cover green.
 * Keep in step with public/wandrai-icon.svg (and the PNG icons rendered from it).
 */
export function LogoMark({ size = 'md', className = '' }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const px = size === 'sm' ? 28 : size === 'lg' ? 48 : 36;
  return (
    <svg width={px} height={px} viewBox="0 0 32 32" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect width="32" height="32" rx="8.5" fill="#0b2e28" />
      <path
        d="M6.6 10.2c1.5 6 2.6 13.3 5 13.3 2.3 0 3-8.6 4.4-8.6s2.1 8.6 4.4 8.6c2.4 0 3.5-7.3 5-13.3"
        stroke="#f3ece1"
        strokeWidth="2.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="6.6" cy="9" r="2.5" fill="#0b2e28" stroke="#f3ece1" strokeWidth="1.9" />
      <circle cx="25.4" cy="8.6" r="3" fill="#c9a46b" />
    </svg>
  );
}

/** The wordmark is set in the app's display serif, one colour. */
export function Wordmark({ size = 'md', className = '' }: { size?: 'sm' | 'md'; className?: string }) {
  return (
    <span className={`font-serif font-medium leading-none tracking-[-0.02em] ${size === 'sm' ? 'text-[19px]' : 'text-[23px]'} ${className}`}>
      WandrAI
    </span>
  );
}

export function Logo({ href = '/', size = 'md' }: { href?: string; size?: 'sm' | 'md' }) {
  return (
    <Link href={href} aria-label="WandrAI home" className="flex items-center gap-2.5 text-ink">
      <LogoMark size={size} />
      <Wordmark size={size} />
    </Link>
  );
}
