'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname() || '';
  // Email links must work while signed in (registration signs you in straight away).
  const allowSignedIn = pathname.startsWith('/verify-email') || pathname.startsWith('/reset-password');
  const [checkingSession, setCheckingSession] = useState(!allowSignedIn);

  useEffect(() => {
    if (allowSignedIn) return;
    let active = true;
    authService.getCurrentUser()
      .then(() => {
        if (!active) return;
        logger.info('Active session found, redirecting to dashboard', {
          component: 'AuthLayout',
          action: 'REDIRECT',
        });
        router.replace('/dashboard');
      })
      .catch(() => {
        if (active) setCheckingSession(false);
      });
    return () => { active = false; };
  }, [router, allowSignedIn]);

  if (checkingSession) {
    return (
      <div className="landing-sky flex min-h-screen items-center justify-center" role="status" aria-label="Checking session">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-neutral-200 border-t-ink" />
      </div>
    );
  }

  return (
    <>
      {children}
    </>
  );
}
