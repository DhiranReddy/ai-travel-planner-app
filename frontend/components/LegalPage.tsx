import Link from 'next/link';
import { Logo } from '@/components/Logo';

export const CONTACT_EMAIL = 'work@dhiranreddy.cyou';

/** Shell for the privacy policy and terms: plain reading column, same chrome as the site. */
export function LegalPage({ title, updated, intro, children }: {
  title: string;
  updated: string;
  intro: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-white font-sans text-ink">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between px-6 py-5">
          <Logo />
          <nav aria-label="Legal" className="flex gap-5 text-sm text-muted">
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[680px] px-6 py-14">
        <h1 className="font-serif text-4xl leading-tight text-neutral-950 md:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-muted">Last updated {updated}</p>
        <div className="mt-8 text-[17px] leading-8 text-neutral-700">{intro}</div>
        <div className="legal mt-10 space-y-10">{children}</div>
        <p className="mt-14 border-t border-line pt-6 text-sm leading-7 text-muted">
          Questions? Write to <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-signal hover:underline">{CONTACT_EMAIL}</a>.
        </p>
      </main>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="font-serif text-2xl text-neutral-950">{title}</h2>
      <div className="mt-3 space-y-4 text-[15px] leading-7 text-neutral-700 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}
