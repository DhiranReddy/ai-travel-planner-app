'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { authService } from '@/lib/auth-service';
import { toast } from 'sonner';

export default function VerifyEmailPage() {
  const searchParams = useSearchParams();
  const token = useMemo(() => searchParams.get('token') || '', [searchParams]);
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');

  useEffect(() => {
    const runVerification = async () => {
      if (!token) {
        setStatus('error');
        return;
      }

      try {
        await authService.verifyEmail(token);
        setStatus('success');
        toast.success('Email verified successfully');
      } catch (error: any) {
        setStatus('error');
        const msg = error.response?.data?.detail || 'Verification link is invalid or expired';
        toast.error(msg);
      }
    };

    runVerification();
  }, [token]);

  return (
    <div className="min-h-screen bg-black text-white flex items-center justify-center px-4">
      <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-2xl p-8 text-center">
        <h1 className="text-2xl font-semibold mb-2">Email Verification</h1>

        {status === 'loading' && (
          <p className="text-sm text-neutral-400">Verifying your email...</p>
        )}

        {status === 'success' && (
          <>
            <p className="text-sm text-emerald-400">Your email has been verified.</p>
            <Link
              href="/login"
              className="mt-5 inline-flex px-4 py-2 rounded-full bg-white text-black text-sm font-medium hover:bg-neutral-200 transition-colors"
            >
              Continue to Login
            </Link>
          </>
        )}

        {status === 'error' && (
          <>
            <p className="text-sm text-red-400">Could not verify email. The link may be invalid or expired.</p>
            <Link
              href="/settings"
              className="mt-5 inline-flex px-4 py-2 rounded-full border border-neutral-700 text-sm text-neutral-300 hover:text-white hover:border-neutral-500 transition-colors"
            >
              Back to Settings
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
