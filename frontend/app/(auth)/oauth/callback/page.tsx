'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, XCircle } from 'lucide-react';
import { authService } from '@/lib/auth-service';
import { closeGoogleSignInTab, takePendingGoogleSignIn } from '@/lib/google-sign-in';
import { AuthShell, authSecondary } from '@/components/AuthShell';

const ERRORS: Record<string, string> = {
  access_denied: 'Google sign-in was cancelled.',
  email_not_verified: 'Google didn’t confirm that email address, so we can’t sign you in with it.',
  not_started_here: 'This sign-in link was started somewhere else. Start again from WandrAI.',
};

function GoogleCallback() {
  const router = useRouter();
  const params = useSearchParams();
  const code = params?.get('code') || '';
  const [error, setError] = useState(() => {
    const given = params?.get('error');
    if (given) return ERRORS[given] ?? 'Google sign-in didn’t finish. Try again.';
    return code ? '' : ERRORS.not_started_here;
  });
  const ran = useRef(false);

  useEffect(() => {
    void closeGoogleSignInTab();
    // The code is single-use: run once, even when React mounts effects twice in development.
    if (!code || error || ran.current) return;
    ran.current = true;
    const signIn = takePendingGoogleSignIn()
      ? authService.signInWithGoogleCode(code)
      : Promise.reject({ response: { data: { detail: ERRORS.not_started_here } } });
    signIn
      .then(() => router.replace('/dashboard'))
      .catch((e: { response?: { data?: { detail?: unknown } } }) => {
        const detail = e.response?.data?.detail;
        setError(typeof detail === 'string' ? detail : 'Google sign-in didn’t finish. Try again.');
      });
  }, [code, error, router]);

  if (!error) {
    return (
      <AuthShell title="Signing you in">
        <div className="flex flex-col items-center gap-3 py-2 text-muted" role="status">
          <Loader2 className="h-7 w-7 animate-spin text-ink" />
          <p className="text-sm">Finishing Google sign-in.</p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Couldn’t sign you in">
      <div className="text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-red-50 text-red-600"><XCircle className="h-6 w-6" /></span>
        <p role="alert" className="mt-4 text-[15px] leading-6 text-muted">{error}</p>
        <Link href="/login" className={`${authSecondary} mt-6 w-full`}>Back to sign in</Link>
      </div>
    </AuthShell>
  );
}

export default function GoogleCallbackPage() {
  return (
    <Suspense fallback={null}>
      <GoogleCallback />
    </Suspense>
  );
}
