import Link from 'next/link';
import { Logo } from '@/components/Logo';

/** Shared input / button styles for the sign-in pages. */
export const authInput =
  'h-11 w-full rounded-[10px] border border-line bg-white px-3.5 text-[15px] text-ink placeholder:text-neutral-400 outline-none transition focus:border-ink focus:ring-2 focus:ring-ink/10 disabled:opacity-60';
export const authLabel = 'mb-1.5 block text-sm font-medium text-ink';
export const authError = 'mt-1.5 text-xs text-red-600';
export const authPrimary =
  'inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-gradient-to-b from-[#2a2a2a] to-black text-sm font-medium text-white shadow-[0_2px_6px_rgb(0_0_0/.25)] transition hover:to-[#1a1a1a] disabled:cursor-not-allowed disabled:opacity-60';
export const authSecondary =
  'inline-flex h-11 items-center justify-center gap-2 rounded-[10px] bg-white px-5 text-sm font-medium text-ink shadow-[0_1px_3px_rgb(0_0_0/.1),0_0_0_1px_rgb(0_0_0/.05)] hover:bg-fog';

interface AuthShellProps {
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  /** Text under the card, e.g. "Don't have an account? Sign up". */
  footer?: React.ReactNode;
  /** Top-right header link. */
  headerAction?: { label: string; href: string };
}

export function AuthShell({ title, subtitle, children, footer, headerAction }: AuthShellProps) {
  return (
    <div className="landing-sky flex min-h-screen flex-col text-ink">
      <header className="auth-page-panel mx-auto flex w-full max-w-[1200px] items-center justify-between px-5 !pb-0 sm:px-8">
        <Logo />
        {headerAction && <Link href={headerAction.href} className={authSecondary}>{headerAction.label}</Link>}
      </header>
      <main className="flex flex-1 items-center justify-center px-5 py-10 sm:py-16">
        <div className="w-full max-w-[420px]">
          <div className="text-center">
            <h1 className="text-[32px] font-medium leading-tight tracking-[-.035em] sm:text-[40px]">{title}</h1>
            {subtitle && <p className="mx-auto mt-3 max-w-sm text-[15px] leading-6 text-muted">{subtitle}</p>}
          </div>
          <div className="mt-8 rounded-2xl bg-white p-6 shadow-[0_20px_60px_-30px_rgb(0_0_0/.3),0_0_0_1px_rgb(0_0_0/.04)] sm:p-8">
            {children}
          </div>
          {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
