'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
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
  message: "Passwords don't match",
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
      
      // Verify token was stored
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
      
      // Small delay to show success message, then redirect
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
              Start your<br />
              <span className="text-outline">JOURNEY</span>
            </h1>
            <p className="text-xl text-zinc-400 leading-relaxed max-w-md mb-12">
              Join thousands of travelers planning better trips with AI-powered itineraries.
            </p>
            
            <div className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-8 h-8 border border-zinc-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <div className="text-white">
                  <div className="font-semibold text-lg">AI-Powered Planning</div>
                  <div className="text-sm text-zinc-500">Smart recommendations</div>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="w-8 h-8 border border-zinc-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <div className="text-white">
                  <div className="font-semibold text-lg">Collaborate</div>
                  <div className="text-sm text-zinc-500">Plan with friends & family</div>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="w-8 h-8 border border-zinc-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <div className="text-white">
                  <div className="font-semibold">Seamless Management</div>
                  <div className="text-sm text-indigo-100">All your trip details in one place</div>
                </div>
              </div>
            </div>
          </div>
        </div>
        
        <div className="relative z-10">
          <p className="text-sm text-indigo-100">
            "TravelPlanner transformed how we plan our family vacations. The AI recommendations were spot-on!"
          </p>
          <p className="text-white font-semibold mt-2">— Sarah Johnson, Travel Enthusiast</p>
        </div>
      </div>
      
      {/* Right side - Form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-black">
        <div className="w-full max-w-md">
          {/* Tabs */}
          <div className="flex gap-8 mb-12 border-b border-neutral-800">
            <Link href="/login" className="pb-4 text-neutral-500 hover:text-neutral-400 font-medium text-sm tracking-wide">
              SIGN IN
            </Link>
            <button className="pb-4 text-white font-medium border-b-2 border-white -mb-[2px] text-sm tracking-wide">
              SIGN UP
            </button>
          </div>
          
          <div className="mb-10">
            <h2 className="text-4xl font-normal text-white mb-3">Create account</h2>
            <p className="text-neutral-500">
              Already have an account?{' '}
              <Link href="/login" className="text-white hover:underline font-medium">
                Sign in
              </Link>
            </p>
          </div>
          
          <div className="modern-card p-8">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-neutral-500 mb-2 uppercase tracking-wider">
                  Full Name
                </label>
                <input
                  {...register('name')}
                  type="text"
                  id="name"
                  placeholder="John Doe"
                  className="corporate-input bg-black text-white"
                  disabled={isLoading}
                />
                {errors.name && (
                  <p className="mt-2 text-sm text-red-500">{errors.name.message}</p>
                )}
              </div>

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
                <label htmlFor="password" className="block text-sm font-medium text-neutral-500 mb-2 uppercase tracking-wider">
                  Password
                </label>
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

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-neutral-500 mb-2 uppercase tracking-wider">
                  Confirm Password
                </label>
                <input
                  {...register('confirmPassword')}
                  type="password"
                  id="confirmPassword"
                  placeholder="••••••••"
                  className="corporate-input bg-black text-white"
                  disabled={isLoading}
                />
                {errors.confirmPassword && (
                  <p className="mt-2 text-sm text-red-500">{errors.confirmPassword.message}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full btn-primary group justify-center flex items-center"
              >
                {isLoading ? 'CREATING ACCOUNT...' : 'CONTINUE'}
                {isLoading ? 'CREATING ACCOUNT...' : 'CREATE ACCOUNT'}
              </button>
            </form>
          </div>
          
          <div className="mt-8 text-center">
            <p className="text-xs text-zinc-500">
              By creating an account, you agree to our{' '}
              <Link href="/terms" className="underline hover:text-white transition-colors">Terms of Service</Link>
              {' '}and{' '}
              <Link href="/privacy" className="underline hover:text-white transition-colors">Privacy Policy</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
