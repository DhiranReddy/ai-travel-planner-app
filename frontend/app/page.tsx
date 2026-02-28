'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { logger } from '@/lib/logger';
import { ArrowRight, MapPin, Users, Calendar, Sparkles, Globe2, Award, Zap, Shield } from 'lucide-react';

export default function HomePage() {
  useEffect(() => {
    logger.componentMount('HomePage', { action: 'PAGE_LOAD' });
    logger.info('Home page loaded', { component: 'HomePage', action: 'PAGE_LOAD' });

    return () => {
      logger.componentUnmount('HomePage');
    };
  }, []);

  const handleGetStarted = () => {
    logger.userAction('Navigate to login', {
      component: 'HomePage',
      action: 'BUTTON_CLICK',
      details: 'Get Started button',
    });
  };

  const handleSignUp = () => {
    logger.userAction('Navigate to register', {
      component: 'HomePage',
      action: 'BUTTON_CLICK',
      details: 'Sign Up button',
    });
  };

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-black/80 backdrop-blur-xl border-b border-neutral-800/50">
        <nav className="section-padding">
          <div className="flex items-center justify-between h-20">
            <div className="flex items-center gap-3">
              <div className="text-2xl font-bold tracking-tighter">
                TRAVEL<span className="text-neutral-600">PLANNER</span>
              </div>
            </div>
            
            <div className="hidden md:flex items-center gap-8">
              <Link
                href="/login"
                onClick={handleGetStarted}
                className="text-sm text-neutral-500 hover:text-white transition-colors duration-300"
              >
                SIGN IN
              </Link>
              <Link
                href="/register"
                onClick={handleSignUp}
                className="btn-primary group"
              >
                GET STARTED
                <ArrowRight className="w-4 h-4 ml-2 inline-block transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
            </div>
          </div>
        </nav>
      </header>

      {/* Hero Section */}
      <section className="relative min-h-screen flex items-center grid-pattern pt-20">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/50 to-black pointer-events-none" />
        
        <div className="section-padding py-20 md:py-32 relative z-10">
          <div className="max-w-5xl">
            {/* Label */}
            <div className="inline-flex items-center border border-neutral-800 px-4 py-2 rounded-lg mb-8 animate-fade-in">
              <Sparkles className="w-4 h-4 mr-2 text-neutral-500" />
              <span className="text-xs uppercase tracking-wider text-neutral-500">AI-Powered Travel Planning</span>
            </div>
            
            {/* Main Heading */}
            <h1 className="text-6xl md:text-8xl lg:text-9xl font-bold leading-[0.9] mb-8 animate-slide-up">
              PLAN YOUR<br />
              <span className="text-outline">PERFECT</span><br />
              JOURNEY<span className="text-neutral-600">_</span>
            </h1>
            
            <p className="text-xl md:text-2xl text-neutral-400 max-w-2xl mb-12 leading-relaxed animate-slide-up" style={{ animationDelay: '0.2s' }}>
              Experience the future of travel planning with AI-powered itineraries,<br className="hidden md:block" /> 
              collaborative tools, and seamless trip management.
            </p>
            
            <div className="flex flex-col sm:flex-row gap-4 animate-slide-up" style={{ animationDelay: '0.4s' }}>
              <Link
                href="/register"
                onClick={handleSignUp}
                className="btn-primary group inline-flex items-center justify-center"
              >
                START PLANNING
                <ArrowRight className="w-4 h-4 ml-2 inline-block transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
              <Link
                href="/login"
                onClick={handleGetStarted}
                className="btn-secondary inline-flex items-center justify-center"
              >
                SIGN IN
              </Link>
            </div>

            {/* Stats */}
            <div className="mt-20 grid grid-cols-3 gap-8 pt-12 border-t border-neutral-800">
              <div>
                <div className="text-4xl md:text-5xl font-bold mb-2">10K+</div>
                <div className="text-sm uppercase tracking-wider text-neutral-600">Active Users</div>
              </div>
              <div>
                <div className="text-4xl md:text-5xl font-bold mb-2">50K+</div>
                <div className="text-sm uppercase tracking-wider text-neutral-600">Trips Planned</div>
              </div>
              <div>
                <div className="text-4xl md:text-5xl font-bold mb-2">98%</div>
                <div className="text-sm uppercase tracking-wider text-neutral-600">Satisfaction</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Philosophy Section */}
      <section className="py-32 border-t border-zinc-800">
        <div className="section-padding">
          <div className="max-w-4xl">
            <div className="text-sm uppercase tracking-wider text-zinc-500 mb-8">[ OUR PHILOSOPHY ]</div>
            <h2 className="text-4xl md:text-6xl font-bold leading-tight mb-8">
              Travel planning<br />
              reimagined for the<br />
              <span className="text-zinc-500">modern explorer</span>
            </h2>
            <p className="text-xl text-zinc-400 leading-relaxed max-w-2xl">
              We combine cutting-edge AI technology with intuitive design to create 
              travel experiences that are both personalized and effortless. 
              Your journey begins here.
            </p>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-32 border-t border-zinc-800">
        <div className="section-padding">
          <div className="text-sm uppercase tracking-wider text-zinc-500 mb-16">[ FEATURES ]</div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-px bg-zinc-800">
            {/* Feature 1 */}
            <div className="bg-black p-12 card-hover">
              <MapPin className="w-8 h-8 mb-6 text-zinc-400" />
              <h3 className="text-2xl font-bold mb-4">AI Itineraries</h3>
              <p className="text-zinc-400 leading-relaxed">
                Personalized travel plans generated by advanced AI based on your preferences, budget, and style.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="bg-black p-12 card-hover">
              <Users className="w-8 h-8 mb-6 text-zinc-400" />
              <h3 className="text-2xl font-bold mb-4">Collaboration</h3>
              <p className="text-zinc-400 leading-relaxed">
                Plan together with friends and family. Share ideas, vote on activities, and stay in sync.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="bg-black p-12 card-hover">
              <Calendar className="w-8 h-8 mb-6 text-zinc-400" />
              <h3 className="text-2xl font-bold mb-4">Smart Planning</h3>
              <p className="text-zinc-400 leading-relaxed">
                Day-by-day itinerary planning with activity scheduling and real-time updates.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="bg-black p-12 card-hover">
              <Award className="w-8 h-8 mb-6 text-zinc-400" />
              <h3 className="text-2xl font-bold mb-4">Premium Experience</h3>
              <p className="text-zinc-400 leading-relaxed">
                Curated recommendations from local experts and verified travelers worldwide.
              </p>
            </div>

            {/* Feature 5 */}
            <div className="bg-black p-12 card-hover">
              <Zap className="w-8 h-8 mb-6 text-zinc-400" />
              <h3 className="text-2xl font-bold mb-4">Lightning Fast</h3>
              <p className="text-zinc-400 leading-relaxed">
                Generate complete itineraries in seconds. No more hours of research and planning.
              </p>
            </div>

            {/* Feature 6 */}
            <div className="bg-black p-12 card-hover">
              <Shield className="w-8 h-8 mb-6 text-zinc-400" />
              <h3 className="text-2xl font-bold mb-4">Secure & Private</h3>
              <p className="text-zinc-400 leading-relaxed">
                Your travel data is encrypted and protected. We never share your information.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-32 border-t border-zinc-800">
        <div className="section-padding">
          <div className="max-w-4xl mx-auto text-center">
            <h2 className="text-5xl md:text-7xl font-bold leading-tight mb-8">
              Ready to start<br />
              your next<br />
              <span className="text-outline">ADVENTURE</span>?
            </h2>
            <p className="text-xl text-zinc-400 mb-12 max-w-2xl mx-auto">
              Join thousands of travelers who plan their perfect trips with TravelPlanner
            </p>
            <Link
              href="/register"
              onClick={handleSignUp}
              className="btn-primary group inline-flex items-center"
            >
              GET STARTED NOW
              <ArrowRight className="w-4 h-4 ml-2 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-zinc-800 py-12">
        <div className="section-padding">
          <div className="grid md:grid-cols-4 gap-12 mb-12">
            <div className="col-span-2">
              <div className="text-xl font-bold mb-4">TRAVELPLANNER</div>
              <p className="text-zinc-500 max-w-sm">
                AI-powered travel planning platform for modern explorers.
              </p>
            </div>
            <div>
              <div className="text-sm font-bold mb-4 uppercase tracking-wider">Product</div>
              <div className="space-y-2">
                <div><Link href="/login" className="text-zinc-500 hover:text-white transition-colors text-sm">Features</Link></div>
                <div><Link href="/login" className="text-zinc-500 hover:text-white transition-colors text-sm">Pricing</Link></div>
                <div><Link href="/login" className="text-zinc-500 hover:text-white transition-colors text-sm">FAQ</Link></div>
              </div>
            </div>
            <div>
              <div className="text-sm font-bold mb-4 uppercase tracking-wider">Company</div>
              <div className="space-y-2">
                <div><Link href="/login" className="text-zinc-500 hover:text-white transition-colors text-sm">About</Link></div>
                <div><Link href="/login" className="text-zinc-500 hover:text-white transition-colors text-sm">Contact</Link></div>
                <div><Link href="/login" className="text-zinc-500 hover:text-white transition-colors text-sm">Privacy</Link></div>
              </div>
            </div>
          </div>
          <div className="pt-8 border-t border-zinc-800 flex justify-between items-center">
            <div className="text-sm text-zinc-500">© 2026 TravelPlanner. All rights reserved.</div>
            <div className="text-sm text-zinc-500">Made with AI</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
