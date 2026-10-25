'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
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
  }, [router]);

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF6EE]" role="status" aria-label="Checking session">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-stone-200 border-t-[#C05C38]" />
      </div>
    );
  }

  return (
    <>
      {children}
    </>
  );
}
