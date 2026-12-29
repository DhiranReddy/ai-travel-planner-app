'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Download, Share, SquarePlus, Smartphone } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { isInstalled, useInstallPrompt } from '@/lib/install-prompt';

/** Served from public/downloads; rebuild with `./gradlew assembleRelease` and copy it there. */
export const APK_URL = '/downloads/wandrai.apk';

const noop = () => () => {};

const btnPrimary = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-signal px-5 text-sm font-medium text-white shadow-[0_2px_6px_rgb(15_82_70/.25)] hover:bg-signal-hover';
const btnLight = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-white px-5 text-sm font-medium text-ink shadow-[0_1px_3px_rgb(0_0_0/.1),0_0_0_1px_rgb(0_0_0/.05)] hover:bg-fog';

export function GetApp() {
  const install = useInstallPrompt();
  const installed = useSyncExternalStore(noop, isInstalled, () => false);

  return (
    <div className="min-h-screen bg-white font-sans text-ink">
      <header className="safe-top border-b border-line">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between px-6 py-5">
          <Logo />
          <Link href="/login" className="text-sm text-muted hover:text-ink">Sign in</Link>
        </div>
      </header>

      <main className="mx-auto max-w-[880px] px-6 py-14">
        <h1 className="font-serif text-4xl font-medium leading-tight tracking-[-.02em] md:text-5xl">WandrAI on your phone</h1>
        <p className="mt-4 max-w-xl leading-7 text-muted">
          Free on Android and iPhone. It opens full screen from your home screen, like any other app, and keeps the pages you&apos;ve opened readable offline.
        </p>

        {installed && (
          <p className="mt-6 rounded-xl bg-fog px-4 py-3 text-sm">You&apos;re already using the installed app.</p>
        )}

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <section className="rounded-2xl border border-line p-6">
            <Smartphone className="h-6 w-6 text-signal" aria-hidden />
            <h2 className="mt-4 font-serif text-2xl font-medium">Android</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Download the app and open the file. If Android asks, allow your browser to install apps.</p>
            <div className="mt-6 grid gap-3">
              <a href={APK_URL} download className={btnPrimary}>
                <Download className="h-4 w-4" aria-hidden /> Download for Android
              </a>
              {install && (
                <button type="button" onClick={install} className={btnLight}>Install from Chrome instead</button>
              )}
            </div>
            <p className="mt-3 text-xs text-muted">Android 7 or later, about 3 MB.</p>
          </section>

          <section className="rounded-2xl border border-line p-6">
            <Smartphone className="h-6 w-6 text-signal" aria-hidden />
            <h2 className="mt-4 font-serif text-2xl font-medium">iPhone</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Add WandrAI to your home screen from Safari.</p>
            <ol className="mt-6 space-y-4 text-[15px]">
              <li className="flex gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-fog text-xs font-medium">1</span>
                <span>Open <strong className="font-medium">wandrai.dhiranreddy.cyou</strong> in Safari.</span>
              </li>
              <li className="flex gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-fog text-xs font-medium">2</span>
                <span>Tap Share <Share className="inline h-4 w-4 align-[-2px]" aria-label="(the square with an arrow)" /> in the toolbar.</span>
              </li>
              <li className="flex gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-fog text-xs font-medium">3</span>
                <span>Choose Add to Home Screen <SquarePlus className="inline h-4 w-4 align-[-2px]" aria-hidden />, then Add.</span>
              </li>
            </ol>
          </section>
        </div>

        <p className="mt-10 text-sm text-muted">
          Prefer the browser? <Link href="/register" className="font-medium text-signal hover:underline">Start planning on the web</Link>.
        </p>
      </main>
    </div>
  );
}
