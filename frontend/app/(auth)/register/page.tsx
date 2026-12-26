'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Check, Eye, EyeOff, Loader2 } from 'lucide-react';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { GoogleSignIn } from '@/components/auth/GoogleSignIn';
import { AuthShell, authError, authInput, authLabel, authPrimary } from '@/components/AuthShell';

const passwordRules = [
  { label: '8 or more characters', test: (v: string) => v.length >= 8 },
  { label: 'An uppercase letter', test: (v: string) => /[A-Z]/.test(v) },
  { label: 'A lowercase letter', test: (v: string) => /[a-z]/.test(v) },
  { label: 'A number', test: (v: string) => /[0-9]/.test(v) },
];

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Enter a valid email address'),
  hometown: z.string().trim().min(2, 'Enter the city you live in'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords don’t match',
  path: ['confirmPassword'],
});

type RegisterFormData = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const { register, handleSubmit, control, formState: { errors } } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  });
  const password = useWatch({ control, name: 'password' }) || '';

  const onSubmit = async (data: RegisterFormData) => {
    logger.formSubmit('RegisterForm', data, { component: 'RegisterPage' });
    setIsLoading(true);
    try {
      const { confirmPassword: _confirm, ...registerData } = data;
      const response = await authService.register(registerData);
      toast.success('Account created. Check your inbox to verify your email.');
      logger.success('User registered successfully', { component: 'RegisterPage', userId: response.user.id, autoLogin: true });
      router.push('/dashboard');
    } catch (error: any) {
      toast.error(error.response?.data?.detail || error.message || 'Could not create your account. Try again.');
      logger.error('Registration submission failed', { component: 'RegisterPage' }, error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Plan your first trip in minutes. Free to start."
      headerAction={{ label: 'Sign in', href: '/login' }}
      footer={<>Already have an account? <Link href="/login" className="font-medium text-ink hover:underline">Sign in</Link></>}
    >
      <GoogleSignIn />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div>
          <label htmlFor="name" className={authLabel}>Full name</label>
          <input {...register('name')} id="name" type="text" autoComplete="name" placeholder="Alex Morgan" className={authInput} disabled={isLoading} aria-invalid={!!errors.name} />
          {errors.name && <p className={authError}>{errors.name.message}</p>}
        </div>

        <div>
          <label htmlFor="email" className={authLabel}>Email</label>
          <input {...register('email')} id="email" type="email" autoComplete="email" placeholder="you@example.com" className={authInput} disabled={isLoading} aria-invalid={!!errors.email} />
          {errors.email && <p className={authError}>{errors.email.message}</p>}
        </div>

        <div>
          <label htmlFor="hometown" className={authLabel}>Hometown</label>
          <input {...register('hometown')} id="hometown" type="text" autoComplete="address-level2" placeholder="Pune, India" className={authInput} disabled={isLoading} aria-invalid={!!errors.hometown} aria-describedby="hometown-hint" />
          {errors.hometown
            ? <p className={authError}>{errors.hometown.message}</p>
            : <p id="hometown-hint" className="mt-1.5 text-xs text-muted">Where you live. Trips start from here, and home doesn’t count as travel in your passport.</p>}
        </div>

        <div>
          <label htmlFor="password" className={authLabel}>Password</label>
          <div className="relative">
            <input {...register('password')} id="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Create a password" className={`${authInput} pr-11`} disabled={isLoading} aria-invalid={!!errors.password} aria-describedby="password-rules" />
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-muted hover:text-ink">
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <ul id="password-rules" className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
            {passwordRules.map((rule) => {
              const ok = rule.test(password);
              return (
                <li key={rule.label} className={`flex items-center gap-1.5 text-xs ${ok ? 'text-ink' : 'text-muted'}`}>
                  <span className={`grid h-3.5 w-3.5 place-items-center rounded-full ${ok ? 'bg-mint text-white' : 'border border-line'}`}>{ok && <Check className="h-2.5 w-2.5" strokeWidth={3.5} />}</span>
                  {rule.label}
                </li>
              );
            })}
          </ul>
          {errors.password && <p className={authError}>{errors.password.message}</p>}
        </div>

        <div>
          <label htmlFor="confirmPassword" className={authLabel}>Confirm password</label>
          <input {...register('confirmPassword')} id="confirmPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Repeat your password" className={authInput} disabled={isLoading} aria-invalid={!!errors.confirmPassword} />
          {errors.confirmPassword && <p className={authError}>{errors.confirmPassword.message}</p>}
        </div>

        <button type="submit" disabled={isLoading} className={authPrimary}>
          {isLoading ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating account…</> : 'Create account'}
        </button>
        <p className="text-center text-xs leading-5 text-muted">
          By creating an account you agree to the{' '}
          <Link href="/terms" className="font-medium text-ink underline-offset-2 hover:underline">terms of use</Link> and{' '}
          <Link href="/privacy" className="font-medium text-ink underline-offset-2 hover:underline">privacy policy</Link>.
        </p>
      </form>
    </AuthShell>
  );
}
