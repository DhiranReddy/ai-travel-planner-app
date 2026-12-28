'use client';

import { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, XCircle } from 'lucide-react';
import { authService } from '@/lib/auth-service';
import { AuthShell, authError, authInput, authLabel, authPrimary } from '@/components/AuthShell';

const schema = z.object({
  new_password: z.string()
    .min(8, 'At least 8 characters')
    .regex(/[A-Z]/, 'Must contain an uppercase letter')
    .regex(/[a-z]/, 'Must contain a lowercase letter')
    .regex(/[0-9]/, 'Must contain a number'),
  confirm_password: z.string(),
}).refine((d) => d.new_password === d.confirm_password, {
  message: 'Passwords don’t match',
  path: ['confirm_password'],
});

type FormData = z.infer<typeof schema>;

const backToLogin = <Link href="/login" className="inline-flex items-center gap-1.5 hover:text-ink"><ArrowLeft className="h-3.5 w-3.5" /> Back to sign in</Link>;

function ResetPasswordForm() {
  const token = useSearchParams()?.get('token') ?? '';
  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [show, setShow] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setIsLoading(true);
    try {
      await authService.resetPassword(token, data.new_password);
      setDone(true);
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Could not reset your password. The link may have expired.');
    } finally {
      setIsLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthShell title="This link doesn’t work" footer={backToLogin}>
        <div className="text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-red-50 text-red-600"><XCircle className="h-6 w-6" /></span>
          <p className="mt-4 text-[15px] leading-6 text-muted">The reset link is incomplete. Request a new one and use the link from the latest email.</p>
          <Link href="/forgot-password" className={`${authPrimary} mt-6`}>Request a new link</Link>
        </div>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell title="Password updated">
        <div className="text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-mint-soft text-signal"><CheckCircle2 className="h-6 w-6" /></span>
          <p className="mt-4 text-[15px] leading-6 text-muted">Your password has been changed and other devices have been signed out.</p>
          <Link href="/login" className={`${authPrimary} mt-6`}>Sign in</Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Set a new password" subtitle="Use at least 8 characters with an uppercase letter, a lowercase letter and a number." footer={backToLogin}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div>
          <label htmlFor="new_password" className={authLabel}>New password</label>
          <div className="relative">
            <input {...register('new_password')} id="new_password" type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="New password" className={`${authInput} pr-11`} disabled={isLoading} aria-invalid={!!errors.new_password} />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide passwords' : 'Show passwords'} className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-muted hover:text-ink">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.new_password && <p className={authError}>{errors.new_password.message}</p>}
        </div>
        <div>
          <label htmlFor="confirm_password" className={authLabel}>Confirm new password</label>
          <input {...register('confirm_password')} id="confirm_password" type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="Confirm new password" className={authInput} disabled={isLoading} aria-invalid={!!errors.confirm_password} />
          {errors.confirm_password && <p className={authError}>{errors.confirm_password.message}</p>}
        </div>
        <button type="submit" disabled={isLoading} className={authPrimary}>
          {isLoading ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</> : 'Save new password'}
        </button>
      </form>
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
