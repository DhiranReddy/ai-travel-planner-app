'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { authService } from '@/lib/auth-service';
import { toast } from 'sonner';
import { Compass, CheckCircle, XCircle, Loader2 } from 'lucide-react';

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
    <div className="min-h-screen bg-[#FAF6EE] flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-10">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="w-10 h-10 bg-[#C05C38] text-white shadow-lg rounded-full flex justify-center items-center">
              <Compass className="w-5 h-5" />
            </div>
            <span className="font-serif font-semibold text-2xl tracking-wide text-neutral-900">
              Wandr <span className="font-sans font-light text-neutral-600">AI</span>
            </span>
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-2xl p-8 text-center shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
          <h1 className="text-xl font-serif font-semibold text-neutral-900 mb-4">Email Verification</h1>

          {status === 'loading' && (
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 text-[#C05C38] animate-spin" />
              <p className="text-sm text-neutral-500">Verifying your email…</p>
            </div>
          )}

          {status === 'success' && (
            <>
              <div className="w-14 h-14 bg-emerald-50 border border-emerald-100 rounded-2xl flex items-center justify-center mx-auto mb-5">
                <CheckCircle className="w-7 h-7 text-emerald-600" />
              </div>
              <p className="text-sm text-emerald-700 mb-6">Your email has been verified successfully.</p>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 bg-[#C05C38] text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#A84A28] transition-all shadow-lg shadow-orange-700/10"
              >
                Continue to Login
              </Link>
            </>
          )}

          {status === 'error' && (
            <>
              <div className="w-14 h-14 bg-red-50 border border-red-100 rounded-2xl flex items-center justify-center mx-auto mb-5">
                <XCircle className="w-7 h-7 text-red-500" />
              </div>
              <p className="text-sm text-red-600 mb-6">Could not verify email. The link may be invalid or expired.</p>
              <Link
                href="/settings"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-neutral-200 text-sm font-medium text-neutral-700 hover:bg-neutral-50 hover:text-neutral-900 transition-colors"
              >
                Back to Settings
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
