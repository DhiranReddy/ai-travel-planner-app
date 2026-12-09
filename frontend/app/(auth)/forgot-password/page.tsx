'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ArrowLeft, Loader2, MailCheck } from 'lucide-react';
import { authService } from '@/lib/auth-service';
import { AuthShell, authError, authInput, authLabel, authPrimary } from '@/components/AuthShell';

const schema = z.object({ email: z.string().email('Enter a valid email address') });
type FormData = z.infer<typeof schema>;

const backToLogin = <Link href="/login" className="inline-flex items-center gap-1.5 hover:text-ink"><ArrowLeft className="h-3.5 w-3.5" /> Back to sign in</Link>;

export default function ForgotPasswordPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, getValues, formState: { errors } } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setIsLoading(true);
    try {
      await authService.forgotPassword(data.email);
      setSent(true);
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Could not send the reset link. Try again.');
    } finally {
      setIsLoading(false);
    }
  };

  if (sent) {
    return (
      <AuthShell title="Check your email" footer={backToLogin}>
        <div className="text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-mint-soft text-signal"><MailCheck className="h-6 w-6" /></span>
          <p className="mt-4 text-[15px] leading-6">
            If <span className="font-medium">{getValues('email')}</span> has an account, a reset link is on its way.
          </p>
          <p className="mt-2 text-sm text-muted">The link expires in 1 hour.</p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter the email you signed up with and we’ll send you a reset link."
      headerAction={{ label: 'Sign in', href: '/login' }}
      footer={backToLogin}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div>
          <label htmlFor="email" className={authLabel}>Email</label>
          <input {...register('email')} id="email" type="email" autoComplete="email" placeholder="you@example.com" className={authInput} disabled={isLoading} aria-invalid={!!errors.email} />
          {errors.email && <p className={authError}>{errors.email.message}</p>}
        </div>
        <button type="submit" disabled={isLoading} className={authPrimary}>
          {isLoading ? <><Loader2 className="h-4 w-4 animate-spin" /> Sending…</> : 'Send reset link'}
        </button>
      </form>
    </AuthShell>
  );
}
