'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();

  useEffect(() => {
    // Redirect if already authenticated
    if (authService.isAuthenticated()) {
      logger.info('User already authenticated, redirecting to dashboard', {
        component: 'AuthLayout',
        action: 'REDIRECT',
      });
      router.push('/dashboard');
    }
  }, [router]);

  return (
    <>
      {children}
    </>
  );
}
