'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authService } from '@/lib/auth-service';
import { Compass, Sparkles, Map, Users, DollarSign, Calendar, ChevronRight, Globe, ArrowRight } from 'lucide-react';
import { ScrollAnimate } from '@/components/ScrollAnimate';

const DESTINATIONS = [
  "Paris, France", "Kyoto, Japan", "Santorini, Greece", "Bali, Indonesia",
  "Rome, Italy", "New York, USA", "Cape Town, South Africa", "Banff, Canada",
  "Machu Picchu, Peru", "Queenstown, New Zealand"
];

export default function HomePage() {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    // Check if user is already logged in
    const isAuth = authService.isAuthenticated();
    setIsAuthenticated(isAuth);
  }, []);

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-neutral-900 font-sans selection:bg-[#C05C38] selection:text-white">
      {/* Navigation */}
      <nav className="absolute top-0 left-0 right-0 z-50 py-6 px-6 lg:px-12">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-semibold text-white">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#C05C38] text-white shadow-lg shadow-[#C05C38]/30">
              <Compass className="w-6 h-6" />
            </div>
            <span className="font-serif font-semibold text-2xl tracking-wide drop-shadow-md">
              Wandr<span className="font-sans font-light">AI</span>
            </span>
          </div>
          
          <div className="flex items-center gap-4">
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className="bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white px-6 py-2.5 rounded-full text-sm font-semibold transition-all duration-300"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-white hover:text-white/80 font-medium px-4 py-2 transition hidden sm:block"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="bg-[#C05C38] hover:bg-[#A84A28] text-white px-6 py-2.5 rounded-full text-sm font-semibold shadow-lg shadow-[#C05C38]/30 transition-all duration-300 hover:-translate-y-0.5"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative min-h-[90vh] flex items-center justify-center overflow-hidden">
        {/* Background Image & Gradient */}
        <div className="absolute inset-0 z-0">
          <img
            src="https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=2000&q=80"
            alt="Travel Landscape"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#2E1E12]/80 via-[#2E1E12]/60 to-[#FAF6EE]" />
        </div>

        <div className="relative z-10 max-w-5xl mx-auto px-6 text-center pt-20">
          <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md border border-white/20 rounded-full px-5 py-2 text-white text-xs font-semibold uppercase tracking-widest mb-8 animate-fade-in-up">
            <Sparkles className="w-4 h-4 text-[#C05C38]" />
            Your Personal AI Travel Concierge
          </div>
          
          <h1 className="text-5xl md:text-7xl lg:text-8xl font-serif font-bold text-white leading-tight mb-8 animate-fade-in-up delay-100 drop-shadow-xl">
            Plan less.<br />
            <span className="text-[#C05C38]">Wander more.</span>
          </h1>
          
          <p className="text-lg md:text-xl text-white/90 max-w-2xl mx-auto mb-10 font-light leading-relaxed animate-fade-in-up delay-200">
            Design perfect group itineraries in seconds. Let AI handle the logistics, mapping, and budgets so you can focus on the adventure.
          </p>
          
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-fade-in-up delay-300">
            <Link
              href={isAuthenticated ? "/dashboard" : "/register"}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#C05C38] hover:bg-[#A84A28] text-white px-8 py-4 rounded-full text-base font-semibold shadow-xl shadow-[#C05C38]/20 transition-all duration-300 hover:scale-105"
            >
              Start Planning Free <ArrowRight className="w-5 h-5" />
            </Link>
            <Link
              href="#how-it-works"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white px-8 py-4 rounded-full text-base font-semibold transition-all duration-300"
            >
              See how it works
            </Link>
          </div>
        </div>
      </section>

      {/* Infinite Scroll Marquee */}
      <section className="bg-[#2E1E12] border-y border-white/10 py-6 overflow-hidden flex whitespace-nowrap">
        <div className="flex w-max animate-marquee gap-8 items-center">
          {[...DESTINATIONS, ...DESTINATIONS, ...DESTINATIONS, ...DESTINATIONS].map((dest, i) => (
            <div key={i} className="flex items-center gap-8">
              <span className="text-white/40 font-serif font-medium text-lg tracking-wider uppercase">
                {dest}
              </span>
              <div className="w-1.5 h-1.5 rounded-full bg-[#C05C38]" />
            </div>
          ))}
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-24 px-6 lg:px-12 max-w-7xl mx-auto" id="features">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-serif font-bold text-[#2E1E12] mb-4">
            Everything you need for the perfect trip
          </h2>
          <p className="text-neutral-500 max-w-2xl mx-auto">
            Say goodbye to messy spreadsheets and endless group chats. WandrAI brings all your travel planning into one elegant workspace.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {[
            {
              icon: Sparkles,
              title: 'AI-Powered Itineraries',
              desc: 'Tell us your vibe, and our AI generates day-by-day plans tailored perfectly to your group\'s preferences and pace.'
            },
            {
              icon: Users,
              title: 'Group Collaboration',
              desc: 'Invite friends, share ideas, and vote on activities together. Democratic travel planning without the headache.'
            },
            {
              icon: DollarSign,
              title: 'Smart Budgeting',
              desc: 'Track expenses in real-time, handle multiple currencies, and let us automatically calculate who owes who at the end.'
            },
            {
              icon: Map,
              title: 'Interactive Maps',
              desc: 'Visualize your entire journey. Our smart routing ensures you\'re not criss-crossing the city unnecessarily.'
            },
            {
              icon: Calendar,
              title: 'Calendar Sync',
              desc: 'Export your finalized itinerary directly to Google Calendar or Apple Calendar with one click.'
            },
            {
              icon: Globe,
              title: 'Offline Access',
              desc: 'Download your itineraries and documents before you fly. Never get stuck without your plans abroad.'
            }
          ].map((feature, idx) => (
            <ScrollAnimate key={idx} className="bg-white rounded-3xl p-8 border border-neutral-100 shadow-[0_4px_20px_rgba(87,72,53,0.03)] hover:shadow-xl transition-all duration-300 hover:-translate-y-1 group">
              <div className="w-14 h-14 bg-[#FAF6EE] rounded-2xl flex items-center justify-center mb-6 group-hover:bg-[#C05C38] transition-colors duration-300">
                <feature.icon className="w-7 h-7 text-[#C05C38] group-hover:text-white transition-colors" />
              </div>
              <h3 className="text-xl font-bold text-[#2E1E12] mb-3">{feature.title}</h3>
              <p className="text-neutral-500 leading-relaxed text-sm">{feature.desc}</p>
            </ScrollAnimate>
          ))}
        </div>
      </section>

      {/* How It Works Section */}
      <section className="py-24 bg-[#2E1E12] text-white" id="how-it-works">
        <div className="max-w-7xl mx-auto px-6 lg:px-12">
          <div className="text-center mb-20">
            <h2 className="text-3xl md:text-4xl font-serif font-bold mb-4">
              Three steps to departure
            </h2>
            <p className="text-white/60 max-w-2xl mx-auto">
              We&apos;ve streamlined the entire process from dream to destination.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-12 relative">
            {/* Connecting line for desktop */}
            <div className="hidden md:block absolute top-12 left-[15%] right-[15%] h-0.5 bg-gradient-to-r from-transparent via-white/10 to-transparent z-0" />
            
            {[
              {
                step: '01',
                title: 'Set the Vision',
                desc: 'Enter your destination, dates, and invite your crew. Everyone answers a quick questionnaire about their travel style.'
              },
              {
                step: '02',
                title: 'Let AI Draft',
                desc: 'Our AI analyzes everyone\'s preferences and drafts the perfect balanced itinerary, complete with restaurants and attractions.'
              },
              {
                step: '03',
                title: 'Refine & Go',
                desc: 'Vote on alternatives, tweak the schedule, and finalize. Sync it to your calendar and you are ready for takeoff.'
              }
            ].map((step, idx) => (
              <ScrollAnimate key={idx} className="relative z-10 flex flex-col items-center text-center">
                <div className="w-24 h-24 rounded-full bg-[#3B291D] border-4 border-[#2E1E12] flex items-center justify-center mb-6 shadow-xl text-3xl font-serif font-bold text-[#C05C38]">
                  {step.step}
                </div>
                <h3 className="text-xl font-bold mb-3">{step.title}</h3>
                <p className="text-white/60 text-sm leading-relaxed">{step.desc}</p>
              </ScrollAnimate>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-32 px-6 relative overflow-hidden">
        <div className="absolute inset-0 bg-[#C05C38] opacity-5" />
        <ScrollAnimate className="max-w-4xl mx-auto text-center relative z-10">
          <h2 className="text-4xl md:text-6xl font-serif font-bold text-[#2E1E12] mb-6">
            Ready for your next adventure?
          </h2>
          <p className="text-lg text-neutral-600 mb-10 max-w-2xl mx-auto">
            Join thousands of travelers who have already discovered a better way to plan their trips. Free for individuals and small groups.
          </p>
          <Link
            href={isAuthenticated ? "/dashboard" : "/register"}
            className="inline-flex items-center justify-center gap-2 bg-[#2E1E12] hover:bg-black text-white px-10 py-5 rounded-full text-lg font-semibold shadow-2xl transition-all duration-300 hover:scale-105"
          >
            Start Planning Now <ChevronRight className="w-5 h-5" />
          </Link>
        </ScrollAnimate>
      </section>

      {/* Footer */}
      <footer className="bg-[#2E1E12] border-t border-white/10 text-white/50 py-12 px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#C05C38]" />
            <span className="font-serif font-semibold text-xl text-white">
              Wandr<span className="font-sans font-light">AI</span>
            </span>
          </div>
          
          <div className="text-sm">
            © {new Date().getFullYear()} WandrAI. All rights reserved.
          </div>
          
          <div className="flex gap-6 text-sm">
            <a href="#" className="hover:text-white transition">Privacy</a>
            <a href="#" className="hover:text-white transition">Terms</a>
            <a href="#" className="hover:text-white transition">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
