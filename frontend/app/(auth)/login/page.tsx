'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ArrowRight } from 'lucide-react';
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
    <div className="flex min-h-screen bg-black">
      {/* Left side - Branding */}
      <div className="hidden lg:flex lg:w-1/2 bg-black border-r border-zinc-800 p-16 flex-col justify-between relative overflow-hidden grid-pattern">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/50 to-black pointer-events-none" />
        
        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-3 mb-20 group">
            <div className="text-2xl font-bold tracking-tighter">
              TRAVEL<span className="text-zinc-500">PLANNER</span>
            </div>
          </Link>
          
          <div className="mt-32">
            <h1 className="text-5xl font-bold text-white mb-8 leading-tight tracking-tighter">
              Welcome<br />
              <span className="text-outline">BACK</span>
            </h1>
            <p className="text-xl text-zinc-400 leading-relaxed max-w-md">
              Continue your journey with AI-powered travel planning and collaborative itineraries.
            </p>
          </div>
        </div>
        
        <div className="relative z-10">
          <div className="grid grid-cols-3 gap-8 text-white pt-8 border-t border-zinc-800">
            <div>
              <div className="text-3xl font-bold">10K+</div>
              <div className="text-xs text-zinc-500 mt-1 uppercase tracking-wider">Active Users</div>
            </div>
            <div>
              <div className="text-3xl font-bold">50K+</div>
              <div className="text-xs text-zinc-500 mt-1 uppercase tracking-wider">Trips Planned</div>
            </div>
            <div>
              <div className="text-3xl font-bold">98%</div>
              <div className="text-xs text-zinc-500 mt-1 uppercase tracking-wider">Satisfaction</div>
            </div>
          </div>
        </div>
      </div>
      
      {/* Right side - Form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-black">
        <div className="w-full max-w-md">
          {/* Tabs */}
          <div className="flex gap-8 mb-12 border-b border-neutral-800">
            <button className="pb-4 text-white font-medium border-b-2 border-white -mb-[2px] text-sm tracking-wide">
              SIGN IN
            </button>
            <Link href="/register" className="pb-4 text-neutral-500 hover:text-neutral-400 font-medium text-sm tracking-wide">
              SIGN UP
            </Link>
          </div>
          
          <div className="mb-10">
            <h2 className="text-4xl font-normal text-white mb-3">Welcome back</h2>
            <p className="text-neutral-500">
              Don't have an account?{' '}
              <Link href="/register" className="text-white hover:underline font-medium">
                Create one
              </Link>
            </p>
          </div>
          
          <div className="modern-card p-8">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-neutral-500 mb-2 uppercase tracking-wider">
                  Email
                </label>
                <input
                  {...register('email')}
                  type="email"
                  id="email"
                  placeholder="your@email.com"
                  className="corporate-input bg-black text-white"
                  disabled={isLoading}
                />
                {errors.email && (
                  <p className="mt-2 text-sm text-red-500">{errors.email.message}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="password" className="block text-sm font-medium text-neutral-500 uppercase tracking-wider">
                    Password
                  </label>
                  <Link href="/forgot-password" className="text-sm text-neutral-500 hover:text-white transition-colors">
                    Forgot?
                  </Link>
                </div>
                <input
                  {...register('password')}
                  type="password"
                  id="password"
                  placeholder="••••••••"
                  className="corporate-input bg-black text-white"
                  disabled={isLoading}
                />
                {errors.password && (
                  <p className="mt-2 text-sm text-red-500">{errors.password.message}</p>
                )}
              </div>

              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="remember"
                  className="h-4 w-4 bg-black border-neutral-700 text-white focus:ring-white rounded"
                />
                <label htmlFor="remember" className="ml-2 block text-sm text-neutral-500">
                  Keep me signed in
                </label>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full btn-primary group justify-center flex items-center"
              >
                {isLoading ? 'PLEASE WAIT...' : 'CONTINUE'}
                {!isLoading && <ArrowRight className="ml-2 w-4 h-4" />}
              </button>
            </form>
          </div>
          
          <div className="mt-8 text-center">
            <p className="text-xs text-neutral-600">
              By continuing, you agree to our{' '}
              <Link href="/terms" className="underline hover:text-white transition-colors">Terms</Link>
              {' '}and{' '}
              <Link href="/privacy" className="underline hover:text-white transition-colors">Privacy Policy</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
