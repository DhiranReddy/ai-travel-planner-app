'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ArrowRight, Apple, Mail, Lock, Compass } from 'lucide-react';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginFormData) => {
    logger.formSubmit('LoginForm', data, { component: 'LoginPage' });
    setIsLoading(true);

    try {
      const response = await authService.login(data);
      toast.success('Welcome back!');
      logger.success('User logged in successfully', {
        component: 'LoginPage',
        userId: response.user.id,
      });
      router.push('/dashboard');
    } catch (error: any) {
      const errorMessage = error.response?.data?.detail || error.message || 'Login failed';
      toast.error(errorMessage);
      logger.error('Login submission failed', { component: 'LoginPage' }, error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-neutral-950">
      <div className="grid min-h-screen lg:grid-cols-[1.1fr_0.9fr]">
        <div className="relative hidden lg:flex items-center justify-center overflow-hidden bg-cover bg-center" style={{ backgroundImage: 'url(https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1600&q=80)' }}>
          <div className="absolute inset-0 bg-slate-950/45" />
          <div className="relative z-10 max-w-xl px-16 py-20 text-white">
            <div className="inline-flex items-center gap-3 rounded-full bg-white/10 px-4 py-3 mb-10 backdrop-blur-sm border border-white/10">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-orange-500 shadow-xl">
                <Compass className="h-5 w-5" />
              </div>
              <span className="text-lg font-semibold tracking-wide">Wandr AI</span>
            </div>
            <h2 className="text-5xl font-semibold leading-tight tracking-tight mb-6">Your world, intelligently planned.</h2>
            <p className="max-w-xl text-neutral-200 text-base leading-7">Curated journeys, crafted by AI and tailored to the way you love to travel.</p>
          </div>
        </div>

        <div className="flex items-center justify-center px-6 py-10">
          <div className="w-full max-w-md">
            <div className="mb-10">
              <h1 className="text-4xl font-semibold text-neutral-950 mb-2">Welcome back</h1>
              <p className="text-sm text-neutral-600">Sign in to continue planning your next adventure.</p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 bg-white border border-neutral-200 rounded-[2rem] p-8 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-neutral-700 mb-2">Email</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                  <input
                    {...register('email')}
                    type="email"
                    id="email"
                    placeholder="you@example.com"
                    className="w-full rounded-3xl border border-neutral-200 bg-white py-4 pl-12 pr-4 text-sm text-neutral-900 shadow-sm outline-none transition focus:border-orange-500"
                    disabled={isLoading}
                  />
                </div>
                {errors.email && <p className="mt-2 text-sm text-red-500">{errors.email.message}</p>}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="password" className="text-sm font-medium text-neutral-700">Password</label>
                  <Link href="/forgot-password" className="text-sm text-orange-600 hover:text-orange-700">Forgot password?</Link>
                </div>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                  <input
                    {...register('password')}
                    type="password"
                    id="password"
                    placeholder="••••••••"
                    className="w-full rounded-3xl border border-neutral-200 bg-white py-4 pl-12 pr-4 text-sm text-neutral-900 shadow-sm outline-none transition focus:border-orange-500"
                    disabled={isLoading}
                  />
                </div>
                {errors.password && <p className="mt-2 text-sm text-red-500">{errors.password.message}</p>}
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="flex w-full items-center justify-center gap-2 rounded-3xl bg-orange-600 px-6 py-4 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isLoading ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="flex items-center gap-4 my-6">
              <div className="h-px flex-1 bg-neutral-200" />
              <span className="text-xs uppercase tracking-[0.25em] text-neutral-400">or continue with</span>
              <div className="h-px flex-1 bg-neutral-200" />
            </div>

            <div className="grid gap-3">
              <button className="flex w-full items-center justify-center gap-3 rounded-3xl border border-neutral-200 bg-white py-3 text-sm text-neutral-800 transition hover:border-orange-400">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.9 2.3 2.8 6.4 2.8 11.5S6.9 20.7 12 20.7c5.2 0 8.6-3.6 8.6-8.7 0-.6-.1-1-.2-1.5H12z" fill="#EA4335"/>
                </svg>
                Continue with Google
              </button>
              <button className="flex w-full items-center justify-center gap-3 rounded-3xl border border-neutral-200 bg-white py-3 text-sm text-neutral-800 transition hover:border-orange-400">
                <Apple className="w-4 h-4" />
                Continue with Apple
              </button>
            </div>

            <p className="mt-6 text-center text-sm text-neutral-600">
              Don't have an account?{' '}
              <Link href="/register" className="font-semibold text-orange-600 hover:text-orange-700">Create one</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
