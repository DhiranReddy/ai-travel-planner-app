import Link from 'next/link';
import { Logo } from '@/components/Logo';

/** Shared input / button styles for the sign-in pages. */
export const authInput =
  'h-12 w-full sm:h-11 rounded-[10px] border border-line bg-white px-3.5 text-[15px] text-ink placeholder:text-neutral-400 outline-none transition focus:border-ink focus:ring-2 focus:ring-ink/10 disabled:opacity-60 max-sm:h-12 max-sm:rounded-[14px] max-sm:border-transparent max-sm:px-4 max-sm:text-[16px] max-sm:shadow-[0_4px_14px_-6px_rgba(17,17,17,0.14)]';
// Phones: the placeholder names the field, as in an app; the label stays for screen readers.
export const authLabel = 'mb-1.5 block text-sm font-medium text-ink max-sm:sr-only';
export const authError = 'mt-1.5 text-xs text-red-600';
export const authPrimary =
  'inline-flex h-12 w-full sm:h-11 items-center justify-center gap-2 rounded-[10px] bg-signal text-sm font-medium text-white shadow-[0_2px_6px_rgb(15_82_70/.25)] hover:bg-signal-hover disabled:cursor-not-allowed disabled:opacity-60 max-sm:h-[50px] max-sm:rounded-full max-sm:text-[16px] max-sm:font-[600] max-sm:active:scale-[0.98] transition-transform';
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
    <div data-app-shell className="auth-shell landing-sky flex min-h-screen flex-col text-ink">
      <header className="auth-page-panel mx-auto flex w-full max-w-[1200px] items-center justify-center px-5 !pb-0 max-sm:justify-start sm:justify-between sm:px-8">
        <Logo />
        {/* Phones: the same link is under the form, so the top stays an app's, not a website's. */}
        {headerAction && <Link href={headerAction.href} className={`${authSecondary} max-sm:hidden`}>{headerAction.label}</Link>}
      </header>
      <main className="flex flex-1 items-center justify-center px-5 py-8 max-sm:items-start max-sm:pb-6 max-sm:pt-6 sm:py-16">
        <div className="w-full max-w-[420px]">
          <div className="text-center max-sm:text-left">
            <h1 className="text-[32px] font-medium leading-tight tracking-[-.035em] max-sm:text-[28px] max-sm:font-[700] sm:text-[40px]">{title}</h1>
            {subtitle && <p className="mx-auto mt-3 max-w-sm text-[15px] leading-6 text-muted max-sm:mx-0 max-sm:mt-1.5 max-sm:text-[15px] max-sm:leading-snug">{subtitle}</p>}
          </div>
          <div className="mt-8 max-sm:mt-6 sm:rounded-2xl sm:bg-white sm:p-8 sm:shadow-[0_20px_60px_-30px_rgb(0_0_0/.3),0_0_0_1px_rgb(0_0_0/.04)]">
            {children}
          </div>
          {footer && <div className="mt-6 max-sm:mt-5 text-center text-sm text-muted">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
