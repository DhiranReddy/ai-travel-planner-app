'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { logger } from '@/lib/logger';
import { ArrowRight, MapPin, Users, Calendar, Sparkles, Globe2, Award, Zap, Shield } from 'lucide-react';

export default function HomePage() {
  const observerRef = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    logger.componentMount('HomePage', { action: 'PAGE_LOAD' });
    logger.info('Home page loaded', { component: 'HomePage', action: 'PAGE_LOAD' });

    // Set up Intersection Observer for scroll animations
    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('animate-in');
            // Optional: Unobserve after animation to improve performance
            observerRef.current?.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.1,
        rootMargin: '0px 0px -100px 0px',
      }
    );

    // Observe all elements with scroll-animate class
    const elements = document.querySelectorAll('.scroll-animate');
    elements.forEach((el) => observerRef.current?.observe(el));

    // Add subtle parallax effect to hero section
    const handleScroll = () => {
      const scrolled = window.scrollY;
      const hero = document.querySelector('.hero-parallax');
      if (hero) {
        (hero as HTMLElement).style.transform = `translateY(${scrolled * 0.3}px)`;
        (hero as HTMLElement).style.opacity = `${Math.max(0, 1 - scrolled / 600)}`;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      logger.componentUnmount('HomePage');
      observerRef.current?.disconnect();
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const handleGetStarted = () => {
    logger.userAction('Navigate to login', 'HomePage');
  };

  const handleSignUp = () => {
    logger.userAction('Navigate to register', 'HomePage');
  };

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-black/80 backdrop-blur-xl border-b border-neutral-800/50">
        <nav className="section-padding">
          <div className="flex items-center justify-between h-20">
            <div className="flex items-center gap-3">
              <img src="/Surfr-dark.svg" alt="Surfr" className="h-9 w-auto" />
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
        
        <div className="section-padding py-20 md:py-32 relative z-10 hero-parallax">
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
            <div className="mt-20 grid grid-cols-3 gap-8 pt-12 border-t border-neutral-800 animate-slide-up" style={{ animationDelay: '0.6s' }}>
              <div className="text-center">
                <div className="text-4xl md:text-5xl font-bold mb-2">10K+</div>
                <div className="text-sm uppercase tracking-wider text-neutral-600">Active Users</div>
              </div>
              <div className="text-center">
                <div className="text-4xl md:text-5xl font-bold mb-2">50K+</div>
                <div className="text-sm uppercase tracking-wider text-neutral-600">Trips Planned</div>
              </div>
              <div className="text-center">
                <div className="text-4xl md:text-5xl font-bold mb-2">98%</div>
                <div className="text-sm uppercase tracking-wider text-neutral-600">Satisfaction</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="py-32 border-t border-zinc-800">
        <div className="section-padding">
          <div className="scroll-animate text-sm uppercase tracking-wider text-zinc-500 mb-16 text-center">[ HOW IT WORKS ]</div>
          <h2 className="scroll-animate text-4xl md:text-6xl font-bold text-center mb-20 leading-tight">
            Your journey in<br />
            <span className="text-zinc-500">three simple steps</span>
          </h2>
          
          <div className="max-w-6xl mx-auto grid md:grid-cols-3 gap-12">
            {/* Step 1 */}
            <div className="relative scroll-animate" style={{ animationDelay: '0.1s' }}>
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center text-2xl font-bold mb-6">
                  1
                </div>
                <h3 className="text-2xl font-bold mb-4">Create Your Trip</h3>
                <p className="text-zinc-400 leading-relaxed">
                  Tell us your destination, dates, budget, and preferences. Our AI analyzes your inputs to understand your travel style.
                </p>
              </div>
              <div className="hidden md:block absolute top-8 left-full w-full h-px bg-gradient-to-r from-zinc-800 to-transparent -ml-6"></div>
            </div>

            {/* Step 2 */}
            <div className="relative scroll-animate" style={{ animationDelay: '0.2s' }}>
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center text-2xl font-bold mb-6">
                  2
                </div>
                <h3 className="text-2xl font-bold mb-4">AI Generates Plan</h3>
                <p className="text-zinc-400 leading-relaxed">
                  Within seconds, receive a personalized itinerary with daily activities, timelines, and budget breakdowns tailored to you.
                </p>
              </div>
              <div className="hidden md:block absolute top-8 left-full w-full h-px bg-gradient-to-r from-zinc-800 to-transparent -ml-6"></div>
            </div>

            {/* Step 3 */}
            <div className="relative scroll-animate" style={{ animationDelay: '0.3s' }}>
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center text-2xl font-bold mb-6">
                  3
                </div>
                <h3 className="text-2xl font-bold mb-4">Collaborate & Go</h3>
                <p className="text-zinc-400 leading-relaxed">
                  Invite travel companions, share your plans, track expenses, and access your itinerary anywhere, anytime.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Philosophy Section */}
      <section id="about" className="py-32 border-t border-zinc-800">
        <div className="section-padding">
          <div className="max-w-4xl scroll-animate">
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
      <section id="features" className="py-32 border-t border-zinc-800">
        <div className="section-padding">
          <div className="scroll-animate text-sm uppercase tracking-wider text-zinc-500 mb-16">[ FEATURES ]</div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-px bg-zinc-800">
            {/* Feature 1 */}
            <div className="bg-black p-12 card-hover scroll-animate" style={{ animationDelay: '0.1s' }}>
              <MapPin className="w-8 h-8 mb-6 text-zinc-400" />
              <h3 className="text-2xl font-bold mb-4">AI Itineraries</h3>
              <p className="text-zinc-400 leading-relaxed">
                Personalized travel plans generated by advanced AI based on your preferences, budget, and style.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="bg-black p-12 card-hover scroll-animate" style={{ animationDelay: '0.15s' }}>
              <Users className="w-8 h-8 mb-6 text-zinc-400" />
              <h3 className="text-2xl font-bold mb-4">Collaboration</h3>
              <p className="text-zinc-400 leading-relaxed">
                Plan together with friends and family. Share trips with public links and privacy controls.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="bg-black p-12 card-hover scroll-animate" style={{ animationDelay: '0.2s' }}>
              <Calendar className="w-8 h-8 mb-6 text-zinc-400" />
              <h3 className="text-2xl font-bold mb-4">Visual Timelines</h3>
              <p className="text-zinc-400 leading-relaxed">
                Day-by-day calendar view and list view of all activities and expenses organized by date.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="bg-black p-12 card-hover scroll-animate" style={{ animationDelay: '0.25s' }}>
              <Globe2 className="w-8 h-8 mb-6 text-zinc-400" />
              <h3 className="text-2xl font-bold mb-4">Budget Tracking</h3>
              <p className="text-zinc-400 leading-relaxed">
                Real-time expense monitoring with smart alerts when approaching budget limits.
              </p>
            </div>

            {/* Feature 5 */}
            <div className="bg-black p-12 card-hover scroll-animate" style={{ animationDelay: '0.3s' }}>
              <Zap className="w-8 h-8 mb-6 text-zinc-400" />
              <h3 className="text-2xl font-bold mb-4">Photo Gallery</h3>
              <p className="text-zinc-400 leading-relaxed">
                Upload and organize trip photos with captions. Relive your memories in a beautiful gallery.
              </p>
            </div>

            {/* Feature 6 */}
            <div className="bg-black p-12 card-hover scroll-animate" style={{ animationDelay: '0.35s' }}>
              <Shield className="w-8 h-8 mb-6 text-zinc-400" />
              <h3 className="text-2xl font-bold mb-4">Secure & Private</h3>
              <p className="text-zinc-400 leading-relaxed">
                Your travel data is encrypted and protected. Control who sees your trips with sharing settings.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials Section */}
      <section id="testimonials" className="py-32 border-t border-zinc-800">
        <div className="section-padding">
          <div className="scroll-animate text-sm uppercase tracking-wider text-zinc-500 mb-16 text-center">[ TESTIMONIALS ]</div>
          <h2 className="scroll-animate text-4xl md:text-6xl font-bold text-center mb-20 leading-tight">
            Loved by travelers<br />
            <span className="text-zinc-500">around the world</span>
          </h2>
          
          <div className="max-w-7xl mx-auto grid md:grid-cols-3 gap-8">
            {/* Testimonial 1 */}
            <div className="bg-black border border-zinc-800 p-8 rounded-2xl card-hover scroll-animate" style={{ animationDelay: '0.1s' }}>
              <div className="flex gap-1 mb-6">
                {[...Array(5)].map((_, i) => (
                  <span key={i} className="text-yellow-500 text-xl">★</span>
                ))}
              </div>
              <p className="text-zinc-300 leading-relaxed mb-6">
                "Surfr completely transformed how I plan trips. The AI itinerary was spot-on, and the budget tracking kept us on track throughout our Europe adventure."
              </p>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center text-sm font-bold">
                  SK
                </div>
                <div>
                  <div className="font-medium text-white">Sarah Kim</div>
                  <div className="text-sm text-zinc-500">Traveled to Europe</div>
                </div>
              </div>
            </div>

            {/* Testimonial 2 */}
            <div className="bg-black border border-zinc-800 p-8 rounded-2xl card-hover scroll-animate" style={{ animationDelay: '0.2s' }}>
              <div className="flex gap-1 mb-6">
                {[...Array(5)].map((_, i) => (
                  <span key={i} className="text-yellow-500 text-xl">★</span>
                ))}
              </div>
              <p className="text-zinc-300 leading-relaxed mb-6">
                "The collaboration features are incredible! Planning our group trip to Japan was seamless. Everyone could contribute and we stayed organized the entire time."
              </p>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center text-sm font-bold">
                  MP
                </div>
                <div>
                  <div className="font-medium text-white">Marcus Powell</div>
                  <div className="text-sm text-zinc-500">Traveled to Japan</div>
                </div>
              </div>
            </div>

            {/* Testimonial 3 */}
            <div className="bg-black border border-zinc-800 p-8 rounded-2xl card-hover scroll-animate" style={{ animationDelay: '0.3s' }}>
              <div className="flex gap-1 mb-6">
                {[...Array(5)].map((_, i) => (
                  <span key={i} className="text-yellow-500 text-xl">★</span>
                ))}
              </div>
              <p className="text-zinc-300 leading-relaxed mb-6">
                "I love the timeline view and photo gallery! Being able to see our whole trip laid out day-by-day made planning so much easier. Can't wait to use it for our next trip!"
              </p>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center text-sm font-bold">
                  AL
                </div>
                <div>
                  <div className="font-medium text-white">Alicia Lopez</div>
                  <div className="text-sm text-zinc-500">Traveled to Costa Rica</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-32 border-t border-zinc-800">
        <div className="section-padding">
          <div className="max-w-4xl mx-auto text-center scroll-animate">
            <h2 className="text-5xl md:text-7xl font-bold leading-tight mb-8">
              Ready to start<br />
              your next<br />
              <span className="text-outline">ADVENTURE</span>?
            </h2>
            <p className="text-xl text-zinc-400 mb-12 max-w-2xl mx-auto">
              Join thousands of travelers engineering their perfect trips with Surfr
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
              <img src="/Surfr-dark.svg" alt="Surfr" className="h-8 w-auto mb-4" />
              <p className="text-zinc-500 max-w-sm">
                Surfr - Plan fast. Travel smart. Powered by AI. AI-powered planning for modern explorers.
              </p>
            </div>
            <div>
              <div className="text-sm font-bold mb-4 uppercase tracking-wider">Product</div>
              <div className="space-y-2">
                <div><a href="#features" className="text-zinc-500 hover:text-white transition-colors text-sm">Features</a></div>
                <div><a href="#how-it-works" className="text-zinc-500 hover:text-white transition-colors text-sm">How It Works</a></div>
                <div><Link href="/register" className="text-zinc-500 hover:text-white transition-colors text-sm">Get Started</Link></div>
              </div>
            </div>
            <div>
              <div className="text-sm font-bold mb-4 uppercase tracking-wider">Company</div>
              <div className="space-y-2">
                <div><a href="#about" className="text-zinc-500 hover:text-white transition-colors text-sm">About</a></div>
                <div><a href="#testimonials" className="text-zinc-500 hover:text-white transition-colors text-sm">Testimonials</a></div>
                <div><Link href="/login" className="text-zinc-500 hover:text-white transition-colors text-sm">Sign In</Link></div>
              </div>
            </div>
          </div>
          <div className="pt-8 border-t border-zinc-800 flex justify-between items-center">
            <div className="text-sm text-zinc-500">© 2026 Surfr. All rights reserved.</div>
          </div>
        </div>
      </footer>
    </div>
  );
}

