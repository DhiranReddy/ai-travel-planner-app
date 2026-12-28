'use client';

import { useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { authService, SIGNED_IN_BEFORE_KEY } from '@/lib/auth-service';
import { PhoneWelcome } from '@/components/auth/PhoneWelcome';
import { logger } from '@/lib/logger';
import { GoogleSignIn } from '@/components/auth/GoogleSignIn';
import { AuthShell, authError, authInput, authLabel, authPrimary } from '@/components/AuthShell';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

type LoginFormData = z.infer<typeof loginSchema>;

const noSubscribe = () => () => {};

export default function LoginPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Phones: newcomers meet the welcome screen first; anyone who has signed in here before
  // goes straight to the form.
  const returning = useSyncExternalStore(noSubscribe, () => Boolean(localStorage.getItem(SIGNED_IN_BEFORE_KEY) || localStorage.getItem('user')), () => false);
  const [chosenSignIn, setChosenSignIn] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginFormData) => {
    logger.formSubmit('LoginForm', data, { component: 'LoginPage' });
    setIsLoading(true);
    try {
      const response = await authService.login(data);
      toast.success('Welcome back!');
      logger.success('User logged in successfully', { component: 'LoginPage', userId: response.user.id });
      router.push('/dashboard');
    } catch (error: any) {
      toast.error(error.response?.data?.detail || error.message || 'Sign in failed. Check your email and password.');
      logger.error('Login submission failed', { component: 'LoginPage' }, error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
    {!returning && !chosenSignIn && <PhoneWelcome onSignIn={() => setChosenSignIn(true)} />}
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to pick up your trips where you left off."
      headerAction={{ label: 'Sign up', href: '/register' }}
      footer={<>Don&apos;t have an account? <Link href="/register" className="font-medium text-ink hover:underline">Create one</Link></>}
    >
      <GoogleSignIn />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 max-sm:space-y-3" noValidate>
        <div>
          <label htmlFor="email" className={authLabel}>Email</label>
          <input {...register('email')} id="email" type="email" autoComplete="email" placeholder="Email address" className={authInput} disabled={isLoading} aria-invalid={!!errors.email} />
          {errors.email && <p className={authError}>{errors.email.message}</p>}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between max-sm:mb-0">
            <label htmlFor="password" className="text-sm font-medium max-sm:sr-only">Password</label>
            <Link href="/forgot-password" className="text-sm text-muted hover:text-ink max-sm:hidden">Forgot password?</Link>
          </div>
          <div className="relative">
            <input {...register('password')} id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Password" className={`${authInput} pr-11`} disabled={isLoading} aria-invalid={!!errors.password} />
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-muted hover:text-ink">
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className={authError}>{errors.password.message}</p>}
          <Link href="/forgot-password" className="mt-2.5 block text-right text-sm text-muted sm:hidden">Forgot password?</Link>
        </div>

        <button type="submit" disabled={isLoading} className={authPrimary}>
          {isLoading ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</> : 'Sign in'}
        </button>
      </form>
    </AuthShell>
    </>
  );
}
