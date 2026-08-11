'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ArrowLeft, Mail, Loader2, CheckCircle, Compass } from 'lucide-react';
import { authService } from '@/lib/auth-service';

const schema = z.object({
  email: z.string().email('Invalid email address'),
});

type FormData = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setIsLoading(true);
    try {
      await authService.forgotPassword(data.email);
      setSent(true);
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Something went wrong. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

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

        {sent ? (
          <div className="bg-white border border-neutral-200 rounded-2xl p-8 text-center shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
            <div className="w-14 h-14 bg-emerald-50 border border-emerald-100 rounded-2xl flex items-center justify-center mx-auto mb-5">
              <CheckCircle className="w-7 h-7 text-emerald-600" />
            </div>
            <h2 className="text-xl font-serif font-semibold text-neutral-900 mb-2">Check your email</h2>
            <p className="text-neutral-500 text-sm mb-2">
              If <span className="text-neutral-900 font-medium">{getValues('email')}</span> is registered, you&apos;ll receive a reset link shortly.
            </p>
            <p className="text-neutral-400 text-xs mb-8">The link expires in 1 hour.</p>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 text-sm text-neutral-500 hover:text-neutral-900 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Back to login
            </Link>
          </div>
        ) : (
          <div className="bg-white border border-neutral-200 rounded-2xl p-8 shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
            <div className="mb-6">
              <h2 className="text-xl font-serif font-semibold text-neutral-900 mb-1">Forgot your password?</h2>
              <p className="text-neutral-500 text-sm">Enter your email and we&apos;ll send you a reset link.</p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-800 mb-2">Email address</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                  <input
                    {...register('email')}
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full h-12 pl-11 pr-4 rounded-xl border border-neutral-200 bg-white text-sm text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-[#C05C38] focus:ring-1 focus:ring-[#C05C38]"
                  />
                </div>
                {errors.email && (
                  <p className="text-xs text-red-500 mt-1.5">{errors.email.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-12 flex items-center justify-center gap-2 rounded-xl bg-[#C05C38] text-white font-semibold text-sm shadow-lg shadow-orange-700/10 hover:bg-[#A84A28] transition-all disabled:opacity-50"
              >
                {isLoading ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Sending…</>
                ) : (
                  'Send reset link'
                )}
              </button>
            </form>

            <p className="text-center text-sm text-neutral-500 mt-6">
              <Link href="/login" className="inline-flex items-center gap-1 text-neutral-500 hover:text-neutral-900 transition-colors">
                <ArrowLeft className="w-3.5 h-3.5" /> Back to login
              </Link>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
