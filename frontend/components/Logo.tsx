import Link from 'next/link';
import { Compass } from 'lucide-react';

/** WandrAI mark: white compass on a deep-green rounded square. */
export function LogoMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <span className={`grid shrink-0 place-items-center bg-signal text-white ${size === 'sm' ? 'h-7 w-7 rounded-[7px]' : 'h-9 w-9 rounded-[9px]'}`}>
      <Compass className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} strokeWidth={2.2} />
    </span>
  );
}

export function Logo({ href = '/', size = 'md' }: { href?: string; size?: 'sm' | 'md' }) {
  return (
    <Link href={href} className={`flex items-center gap-2.5 font-medium tracking-[-.02em] text-ink ${size === 'sm' ? 'text-base' : 'text-xl'}`}>
      <LogoMark size={size} />
      WandrAI
    </Link>
  );
}
