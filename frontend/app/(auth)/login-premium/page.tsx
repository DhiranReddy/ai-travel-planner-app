'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ArrowRight, Apple, Mail, Lock, Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function PremiumLoginPage() {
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
    logger.formSubmit('PremiumLoginForm', data, { component: 'PremiumLoginPage' });
    setIsLoading(true);

    try {
      const response = await authService.login(data);
      toast.success('Welcome back!');
      logger.success('User logged in successfully', {
        component: 'PremiumLoginPage',
        userId: response.user.id,
      });
      router.push('/dashboard');
    } catch (error: any) {
      const errorMessage = error.response?.data?.detail || error.message || 'Login failed';
      toast.error(errorMessage);
      logger.error('Login submission failed', { component: 'PremiumLoginPage' }, error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-white text-neutral-950">
      {/* Left side - Hero image */}
      <div className="relative hidden lg:flex lg:w-[55%] overflow-hidden bg-neutral-900">
        <img
          src="https://images.unsplash.com/photo-1759077801196-7d7c56c9fb8b?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3ODc2NDd8MHwxfHNlYXJjaHwxfHxzdW4tZHJlbmNoZWQlMjBjb2FzdGFsJTIwY2xpZmZzJTIwdHVycXVvaXNlJTIwd2F0ZXIlMjBnb2xkZW4lMjBsaWdodCUyME1lZGl0ZXJyYW5lYW58ZW58MXwxfHx8MTc4MDgzMzk2Mnww&ixlib=rb-4.1.0&q=80&w=1200"
          alt="Coastal destination"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/50 via-black/30 to-transparent" />
        <div className="relative z-10 flex flex-col justify-between h-full p-12">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-600 text-white shadow-lg rounded-full flex justify-center items-center">
              <Compass className="w-6 h-6" />
            </div>
            <span className="text-white font-serif font-semibold text-2xl">Surfr AI</span>
          </div>
          <div className="flex flex-col gap-4 max-w-md">
            <h2 className="text-white font-serif font-medium text-5xl leading-tight">
              Your world, intelligently planned.
            </h2>
            <p className="text-white/85 text-base leading-6">
              Curated journeys, crafted by AI and tailored to the way you love to travel.
            </p>
            <div className="flex gap-2 items-center mt-2">
              <div className="w-8 h-1.5 rounded-full bg-amber-600" />
              <div className="w-2 h-1.5 rounded-full bg-white/50" />
              <div className="w-2 h-1.5 rounded-full bg-white/50" />
            </div>
          </div>
        </div>
      </div>

      {/* Right side - Form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-white">
        <div className="w-full max-w-sm">
          <div className="mb-10">
            <h1 className="font-serif font-semibold text-neutral-900 text-4xl leading-10 tracking-tight mb-2">
              Welcome back
            </h1>
            <p className="text-neutral-600 text-sm">
              Sign in to continue planning your next adventure.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="email" className="font-medium text-neutral-900 text-sm">
                Email
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-600" />
                <Input
                  {...register('email')}
                  type="email"
                  id="email"
                  placeholder="you@example.com"
                  className="pl-10 h-12 rounded-xl bg-white text-neutral-900 border-neutral-200"
                  disabled={isLoading}
                />
              </div>
              {errors.email && (
                <p className="text-sm text-red-500 mt-2">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between mb-2">
                <Label htmlFor="password" className="font-medium text-neutral-900 text-sm">
                  Password
                </Label>
                <Link href="/forgot-password" className="text-sm text-amber-600 font-medium hover:text-amber-700">
                  Forgot?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-600" />
                <Input
                  {...register('password')}
                  type="password"
                  id="password"
                  placeholder="••••••••"
                  className="pl-10 h-12 rounded-xl bg-white text-neutral-900 border-neutral-200"
                  disabled={isLoading}
                />
              </div>
              {errors.password && (
                <p className="text-sm text-red-500 mt-2">{errors.password.message}</p>
              )}
            </div>

            <Button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 bg-amber-600 text-white hover:bg-amber-700 rounded-xl font-semibold text-base"
            >
              {isLoading ? 'Signing in...' : 'Sign In'}
              {!isLoading && <ArrowRight className="w-4 h-4 ml-2" />}
            </Button>
          </form>

          <div className="flex items-center gap-4 my-6">
            <div className="flex-1 h-px bg-neutral-200" />
            <span className="text-neutral-600 font-medium text-xs">or continue with</span>
            <div className="flex-1 h-px bg-neutral-200" />
          </div>

          <div className="flex gap-4">
            <Button
              variant="outline"
              className="flex-1 h-12 rounded-xl border-neutral-200 text-neutral-900"
            >
              <svg className="w-4 h-4 mr-2" viewBox="0 0 24 24">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.9 2.3 2.8 6.4 2.8 11.5S6.9 20.7 12 20.7c5.2 0 8.6-3.6 8.6-8.7 0-.6-.1-1-.2-1.5H12z"
                />
              </svg>
              Google
            </Button>
            <Button
              variant="outline"
              className="flex-1 h-12 rounded-xl border-neutral-200 text-neutral-900"
            >
              <Apple className="w-4 h-4 mr-2" />
              Apple
            </Button>
          </div>

          <p className="text-center text-neutral-600 text-sm mt-6">
            Don&apos;t have an account?{' '}
            <Link href="/register" className="font-semibold text-neutral-900 hover:underline">
              Create one
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
