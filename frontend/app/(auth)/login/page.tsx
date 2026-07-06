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
    <div className="flex min-h-screen bg-white text-neutral-950 font-sans">
      {/* Left side - Hero image */}
      <div className="relative hidden lg:flex lg:w-[55%] overflow-hidden bg-neutral-900">
        <img
          src="https://images.unsplash.com/photo-1759077801196-7d7c56c9fb8b?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=1200&q=80"
          alt="Coastal destination"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/35 to-transparent" />
        <div className="relative z-10 flex flex-col justify-between h-full p-12">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#C05C38] text-white shadow-lg rounded-full flex justify-center items-center">
              <Compass className="w-5 h-5" />
            </div>
            <span className="text-white font-serif font-semibold text-2xl tracking-wide">
              Wandr <span className="font-sans font-light text-white/90">AI</span>
            </span>
          </div>

          {/* Heading Content */}
          <div className="flex flex-col gap-4 max-w-lg mb-4">
            <h2 className="text-white font-serif font-medium text-5xl leading-[3.75rem] tracking-tight">
              Your world,<br />intelligently planned.
            </h2>
            <p className="text-white/85 text-base leading-7">
              Curated journeys, crafted by AI and tailored to the way you love to travel.
            </p>
            {/* Pagination Dots */}
            <div className="flex gap-2 items-center mt-4">
              <div className="w-8 h-1.5 rounded-full bg-[#C05C38]" />
              <div className="w-2 h-1.5 rounded-full bg-white/50" />
              <div className="w-2 h-1.5 rounded-full bg-white/50" />
            </div>
          </div>
        </div>
      </div>

      {/* Right side - Form */}
      <div className="flex-1 flex items-center justify-center p-8 sm:p-12 bg-[#FAF6EE]">
        <div className="w-full max-w-sm">
          {/* Header */}
          <div className="mb-10">
            <h1 className="font-serif font-semibold text-neutral-900 text-4xl leading-tight tracking-tight mb-2">
              Welcome back
            </h1>
            <p className="text-neutral-600 text-sm">
              Sign in to continue planning your next adventure.
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-2">
              <label htmlFor="email" className="block text-sm font-medium text-neutral-800">
                Email
              </label>
              <div className="relative shadow-sm rounded-2xl bg-white">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-400" />
                <input
                  {...register('email')}
                  type="email"
                  id="email"
                  placeholder="you@example.com"
                  className="w-full h-14 pl-12 pr-4 rounded-2xl border border-neutral-100 bg-transparent text-base text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-[#C05C38] focus:ring-1 focus:ring-[#C05C38]"
                  disabled={isLoading}
                />
              </div>
              {errors.email && (
                <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium text-neutral-800">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-sm font-semibold text-[#C05C38] hover:text-[#A84A28] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative shadow-sm rounded-2xl bg-white">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-400" />
                <input
                  {...register('password')}
                  type="password"
                  id="password"
                  placeholder="••••••••"
                  className="w-full h-14 pl-12 pr-4 rounded-2xl border border-neutral-100 bg-transparent text-base text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-[#C05C38] focus:ring-1 focus:ring-[#C05C38]"
                  disabled={isLoading}
                />
              </div>
              {errors.password && (
                <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="flex w-full h-14 items-center justify-center gap-2 rounded-2xl bg-[#C05C38] text-white font-semibold text-lg shadow-lg shadow-orange-700/10 transition hover:bg-[#A84A28] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isLoading ? 'Signing in...' : 'Sign In'}
              {!isLoading && <ArrowRight className="w-5 h-5" />}
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-4 my-6">
            <div className="flex-1 h-px bg-neutral-200" />
            <span className="text-neutral-400 font-medium text-xs tracking-wider uppercase">or continue with</span>
            <div className="flex-1 h-px bg-neutral-200" />
          </div>

          {/* Social Logins */}
          <div className="flex gap-4">
            <button className="flex-1 h-12 rounded-2xl bg-black/5 hover:bg-black/10 font-semibold text-sm text-neutral-900 flex items-center justify-center gap-2 transition">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.9 2.3 2.8 6.4 2.8 11.5S6.9 20.7 12 20.7c5.2 0 8.6-3.6 8.6-8.7 0-.6-.1-1-.2-1.5H12z" fill="#EA4335"/>
              </svg>
              Google
            </button>
            <button className="flex-1 h-12 rounded-2xl bg-black/5 hover:bg-black/10 font-semibold text-sm text-neutral-900 flex items-center justify-center gap-2 transition">
              <Apple className="w-5 h-5 text-black" />
              Apple
            </button>
          </div>

          {/* Signup Link */}
          <p className="mt-8 text-center text-sm text-neutral-600">
            Don&apos;t have an account?{' '}
            <Link href="/register" className="font-bold text-neutral-950 hover:underline">
              Create one
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
