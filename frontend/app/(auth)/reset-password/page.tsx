'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ArrowLeft, Lock, Eye, EyeOff, Loader2, CheckCircle, XCircle, Compass } from 'lucide-react';
import { authService } from '@/lib/auth-service';

const schema = z.object({
  new_password: z
    .string()
    .min(8, 'At least 8 characters')
    .regex(/[A-Z]/, 'Must contain an uppercase letter')
    .regex(/[a-z]/, 'Must contain a lowercase letter')
    .regex(/[0-9]/, 'Must contain a number'),
  confirm_password: z.string(),
}).refine((d) => d.new_password === d.confirm_password, {
  message: 'Passwords do not match',
  path: ['confirm_password'],
});

type FormData = z.infer<typeof schema>;

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams?.get('token') ?? '';

  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  if (!token) {
    return (
      <div className="bg-white border border-neutral-200 rounded-2xl p-8 text-center shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
        <div className="w-14 h-14 bg-red-50 border border-red-100 rounded-2xl flex items-center justify-center mx-auto mb-5">
          <XCircle className="w-7 h-7 text-red-500" />
        </div>
        <h2 className="text-xl font-serif font-semibold text-neutral-900 mb-2">Invalid link</h2>
        <p className="text-neutral-500 text-sm mb-6">
          This password reset link is missing a token. Please request a new one.
        </p>
        <Link
          href="/forgot-password"
          className="inline-flex items-center gap-2 bg-[#C05C38] text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#A84A28] transition-all shadow-lg shadow-orange-700/10"
        >
          Request new link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="bg-white border border-neutral-200 rounded-2xl p-8 text-center shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
        <div className="w-14 h-14 bg-emerald-50 border border-emerald-100 rounded-2xl flex items-center justify-center mx-auto mb-5">
          <CheckCircle className="w-7 h-7 text-emerald-600" />
        </div>
        <h2 className="text-xl font-serif font-semibold text-neutral-900 mb-2">Password updated</h2>
        <p className="text-neutral-500 text-sm mb-6">Your password has been reset. You can now log in.</p>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 bg-[#C05C38] text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#A84A28] transition-all shadow-lg shadow-orange-700/10"
        >
          Go to login
        </Link>
      </div>
    );
  }

  const onSubmit = async (data: FormData) => {
    setIsLoading(true);
    try {
      await authService.resetPassword(token, data.new_password);
      setDone(true);
    } catch (error: any) {
      const msg = error.response?.data?.detail || 'Failed to reset password. The link may have expired.';
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-white border border-neutral-200 rounded-2xl p-8 shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
      <div className="mb-6">
        <h2 className="text-xl font-serif font-semibold text-neutral-900 mb-1">Set a new password</h2>
        <p className="text-neutral-500 text-sm">Must be at least 8 chars with uppercase, lowercase, and a number.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* New password */}
        <div>
          <label className="block text-sm font-medium text-neutral-800 mb-2">New password</label>
          <div className="relative">
            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
            <input
              {...register('new_password')}
              type={showNew ? 'text' : 'password'}
              placeholder="New password"
              className="w-full h-12 pl-11 pr-10 rounded-xl border border-neutral-200 bg-white text-sm text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-[#C05C38] focus:ring-1 focus:ring-[#C05C38]"
            />
            <button
              type="button"
              onClick={() => setShowNew((v) => !v)}
              aria-label={showNew ? 'Hide new password' : 'Show new password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 transition-colors"
            >
              {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {errors.new_password && (
            <p className="text-xs text-red-500 mt-1.5">{errors.new_password.message}</p>
          )}
        </div>

        {/* Confirm password */}
        <div>
          <label className="block text-sm font-medium text-neutral-800 mb-2">Confirm password</label>
          <div className="relative">
            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
            <input
              {...register('confirm_password')}
              type={showConfirm ? 'text' : 'password'}
              placeholder="Confirm new password"
              className="w-full h-12 pl-11 pr-10 rounded-xl border border-neutral-200 bg-white text-sm text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-[#C05C38] focus:ring-1 focus:ring-[#C05C38]"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              aria-label={showConfirm ? 'Hide confirmed password' : 'Show confirmed password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 transition-colors"
            >
              {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {errors.confirm_password && (
            <p className="text-xs text-red-500 mt-1.5">{errors.confirm_password.message}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full h-12 flex items-center justify-center gap-2 rounded-xl bg-[#C05C38] text-white font-semibold text-sm shadow-lg shadow-orange-700/10 hover:bg-[#A84A28] transition-all disabled:opacity-50"
        >
          {isLoading ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> Resetting…</>
          ) : (
            'Reset password'
          )}
        </button>
      </form>

      <p className="text-center text-sm mt-6">
        <Link href="/login" className="inline-flex items-center gap-1 text-neutral-500 hover:text-neutral-900 transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to login
        </Link>
      </p>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen bg-[#FAF6EE] items-center justify-center px-4">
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
          <p className="text-neutral-500 text-sm">Plan fast. Travel smart. Powered by AI.</p>
        </div>
        <Suspense fallback={<div className="bg-white border border-neutral-200 rounded-2xl p-8 text-center text-neutral-500 text-sm shadow-[0_14px_40px_rgba(87,72,53,0.08)]">Loading…</div>}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}
