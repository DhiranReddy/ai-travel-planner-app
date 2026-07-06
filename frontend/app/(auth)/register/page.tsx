'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ArrowRight, Mail, Lock, User, Compass } from 'lucide-react';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one digit'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don&apos;t match",
  path: ['confirmPassword'],
});

type RegisterFormData = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (data: RegisterFormData) => {
    logger.formSubmit('RegisterForm', data, { component: 'RegisterPage' });
    setIsLoading(true);

    try {
      const { confirmPassword, ...registerData } = data;
      const response = await authService.register(registerData);
      const token = localStorage.getItem('auth_token');
      if (!token) {
        throw new Error('Authentication token not stored');
      }
      toast.success('Account created successfully! Logging you in...');
      logger.success('User registered successfully', {
        component: 'RegisterPage',
        userId: response.user.id,
        autoLogin: true,
      });
      setTimeout(() => {
        router.push('/dashboard');
      }, 500);
    } catch (error: any) {
      const errorMessage = error.response?.data?.detail || error.message || 'Registration failed';
      toast.error(errorMessage);
      logger.error('Registration submission failed', { component: 'RegisterPage' }, error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-white text-neutral-950 font-sans">
      {/* Left side - Hero image */}
      <div className="relative hidden lg:flex lg:w-[55%] overflow-hidden bg-neutral-900">
        <img
          src="https://images.unsplash.com/photo-1506929562872-bb421503ef21?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=1200&q=80"
          alt="Tropical beach destination"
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
              Start your next<br />adventure today.
            </h2>
            <p className="text-white/85 text-base leading-7">
              Join thousands of travelers planning smarter trips with AI-powered itineraries.
            </p>
            {/* Feature highlights */}
            <div className="flex gap-6 mt-4">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-[#C05C38]/30 border border-[#C05C38]/50 flex items-center justify-center">
                  <span className="text-white text-xs">✓</span>
                </div>
                <span className="text-white/80 text-sm">AI Planning</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-[#C05C38]/30 border border-[#C05C38]/50 flex items-center justify-center">
                  <span className="text-white text-xs">✓</span>
                </div>
                <span className="text-white/80 text-sm">Collaborate</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-[#C05C38]/30 border border-[#C05C38]/50 flex items-center justify-center">
                  <span className="text-white text-xs">✓</span>
                </div>
                <span className="text-white/80 text-sm">Free to use</span>
              </div>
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
              Create account
            </h1>
            <p className="text-neutral-600 text-sm">
              Already have an account?{' '}
              <Link href="/login" className="font-bold text-neutral-950 hover:underline">
                Sign in
              </Link>
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="name" className="block text-sm font-medium text-neutral-800">
                Full Name
              </label>
              <div className="relative shadow-sm rounded-2xl bg-white">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-400" />
                <input
                  {...register('name')}
                  type="text"
                  id="name"
                  placeholder="John Doe"
                  className="w-full h-14 pl-12 pr-4 rounded-2xl border border-neutral-100 bg-transparent text-base text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-[#C05C38] focus:ring-1 focus:ring-[#C05C38]"
                  disabled={isLoading}
                />
              </div>
              {errors.name && (
                <p className="text-xs text-red-500 mt-1">{errors.name.message}</p>
              )}
            </div>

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
              <label htmlFor="password" className="block text-sm font-medium text-neutral-800">
                Password
              </label>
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
              <p className="text-xs text-neutral-400">Min 8 chars, 1 uppercase, 1 lowercase, 1 digit</p>
            </div>

            <div className="space-y-2">
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-neutral-800">
                Confirm Password
              </label>
              <div className="relative shadow-sm rounded-2xl bg-white">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-400" />
                <input
                  {...register('confirmPassword')}
                  type="password"
                  id="confirmPassword"
                  placeholder="••••••••"
                  className="w-full h-14 pl-12 pr-4 rounded-2xl border border-neutral-100 bg-transparent text-base text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-[#C05C38] focus:ring-1 focus:ring-[#C05C38]"
                  disabled={isLoading}
                />
              </div>
              {errors.confirmPassword && (
                <p className="text-xs text-red-500 mt-1">{errors.confirmPassword.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="flex w-full h-14 items-center justify-center gap-2 rounded-2xl bg-[#C05C38] text-white font-semibold text-lg shadow-lg shadow-orange-700/10 transition hover:bg-[#A84A28] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isLoading ? 'Creating account...' : 'Create Account'}
              {!isLoading && <ArrowRight className="w-5 h-5" />}
            </button>
          </form>

          {/* Terms */}
          <p className="mt-6 text-center text-xs text-neutral-500">
            By creating an account, you agree to our{' '}
            <Link href="/terms" className="text-neutral-700 hover:underline">Terms of Service</Link>
            {' '}and{' '}
            <Link href="/privacy" className="text-neutral-700 hover:underline">Privacy Policy</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}
