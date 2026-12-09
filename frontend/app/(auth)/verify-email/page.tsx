'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { authService } from '@/lib/auth-service';
import { AuthShell, authPrimary, authSecondary } from '@/components/AuthShell';

function VerifyEmail() {
  const token = useSearchParams()?.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(token ? 'loading' : 'error');

  useEffect(() => {
    if (!token) return;
    authService.verifyEmail(token).then(() => setStatus('success')).catch(() => setStatus('error'));
  }, [token]);

  if (status === 'loading') {
    return (
      <AuthShell title="Verifying your email">
        <div className="flex flex-col items-center gap-3 py-2 text-muted" role="status">
          <Loader2 className="h-7 w-7 animate-spin text-ink" />
          <p className="text-sm">This only takes a moment.</p>
        </div>
      </AuthShell>
    );
  }

  if (status === 'success') {
    return (
      <AuthShell title="Email verified">
        <div className="text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-mint-soft text-signal"><CheckCircle2 className="h-6 w-6" /></span>
          <p className="mt-4 text-[15px] leading-6 text-muted">Your email address is confirmed. You’re all set.</p>
          <Link href="/dashboard" className={`${authPrimary} mt-6`}>Go to my trips</Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="We couldn’t verify your email">
      <div className="text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-red-50 text-red-600"><XCircle className="h-6 w-6" /></span>
        <p className="mt-4 text-[15px] leading-6 text-muted">The link is invalid or has expired. Send a new one from your account settings.</p>
        <Link href="/settings" className={`${authSecondary} mt-6 w-full`}>Open settings</Link>
      </div>
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmail />
    </Suspense>
  );
}
