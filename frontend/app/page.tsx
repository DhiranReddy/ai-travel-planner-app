'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { logger } from '@/lib/logger';
import { MapPin, Users, DollarSign, Calendar, Sparkles, Globe } from 'lucide-react';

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
    <div className="min-h-screen bg-gradient-to-b from-white to-gray-50">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm shadow-sm">
        <nav className="section-padding">
          <div className="flex items-center justify-between h-16 lg:h-20">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-indigo-600 to-purple-600 rounded-lg flex items-center justify-center">
                <Globe className="w-6 h-6 text-white" />
              </div>
              <span className="text-2xl font-bold text-gray-900">TravelPlanner</span>
            </div>
            
            <div className="hidden md:flex items-center gap-4">
              <Link
                href="/login"
                onClick={handleGetStarted}
                className="text-indigo-600 hover:text-indigo-700 font-medium px-4 py-2"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                onClick={handleSignUp}
                className="btn-primary"
              >
                Get Started
              </Link>
            </div>
          </div>
        </nav>
      </header>

      {/* Hero Section */}
      <section className="relative bg-gradient-to-br from-indigo-50 via-white to-purple-50">
        <div className="section-padding py-16 md:py-24">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            {/* Left Content */}
            <div>
              <div className="inline-flex items-center bg-indigo-100 text-indigo-700 px-4 py-2 rounded-full mb-6">
                <Sparkles className="w-4 h-4 mr-2" />
                <span className="text-sm font-semibold">AI-Powered Trip Planning</span>
              </div>
              
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-gray-900 leading-tight mb-6">
                Travel planning that starts with{' '}
                <span className="text-indigo-600">you™</span>
              </h1>
              
              <p className="text-xl text-gray-600 leading-relaxed mb-8">
                Plan unforgettable journeys with AI-powered itineraries, collaborative tools, and seamless trip management. Your perfect adventure awaits.
              </p>
              
              <div className="flex flex-col sm:flex-row gap-4">
                <Link
                  href="/register"
                  onClick={handleSignUp}
                  className="btn-primary text-center"
                >
                  Start Planning
                </Link>
                <Link
                  href="/login"
                  onClick={handleGetStarted}
                  className="btn-secondary text-center"
                >
                  Sign In
                </Link>
              </div>
              
              <div className="mt-12 grid grid-cols-3 gap-6">
                <div>
                  <div className="text-3xl font-bold text-indigo-600">10k+</div>
                  <div className="text-sm text-gray-600">Active Travelers</div>
                </div>
                <div>
                  <div className="text-3xl font-bold text-indigo-600">50k+</div>
                  <div className="text-sm text-gray-600">Trips Planned</div>
                </div>
                <div>
                  <div className="text-3xl font-bold text-indigo-600">98%</div>
                  <div className="text-sm text-gray-600">Satisfaction</div>
                </div>
              </div>
            </div>

            {/* Right Content - Features */}
            <div className="bg-white rounded-2xl shadow-xl p-8 border border-gray-100">
              <h3 className="text-lg font-bold text-gray-900 mb-6">Why Choose TravelPlanner?</h3>
              <div className="space-y-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-indigo-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Sparkles className="w-6 h-6 text-indigo-600" />
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-900 mb-1">AI-Powered Recommendations</h4>
                    <p className="text-gray-600 text-sm">Get personalized itineraries based on your preferences and travel style</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Users className="w-6 h-6 text-purple-600" />
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-900 mb-1">Collaborative Planning</h4>
                    <p className="text-gray-600 text-sm">Plan trips together with friends and family in real-time</p>
                  </div>
                </div>
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Calendar className="w-6 h-6 text-blue-600" />
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-900 mb-1">Smart Itinerary Management</h4>
                    <p className="text-gray-600 text-sm">Organize activities, manage budgets, and track everything in one place</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-16 bg-white">
        <div className="section-padding">
          <div className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
              Everything you need for perfect travel planning
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Powerful features to make your trip planning seamless and enjoyable
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 card-hover">
              <div className="w-12 h-12 bg-indigo-100 rounded-lg flex items-center justify-center mb-4">
                <MapPin className="w-6 h-6 text-indigo-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Smart Itineraries</h3>
              <p className="text-gray-600">
                AI-powered itinerary generation based on your preferences, budget, and travel dates. Get personalized recommendations for activities and attractions.
              </p>
            </div>

            <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 card-hover">
              <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                <Users className="w-6 h-6 text-purple-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Collaborative Planning</h3>
              <p className="text-gray-600">
                Invite friends and family to collaborate on trip planning. Share ideas, vote on activities, and keep everyone in sync with real-time updates.
              </p>
            </div>
            <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 card-hover">
              <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                <DollarSign className="w-6 h-6 text-green-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Budget Management</h3>
              <p className="text-gray-600">
                Track expenses, split costs with travel companions, and stay within budget. Get real-time insights on spending and save money on your trips.
              </p>
            </div>

            <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 card-hover">
              <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4">
                <Calendar className="w-6 h-6 text-orange-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Day-by-Day Planning</h3>
              <p className="text-gray-600">
                Organize your trip with detailed day-by-day itineraries. Add activities, make reservations, and keep all your travel documents in one place.
              </p>
            </div>

            <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 card-hover">
              <div className="w-12 h-12 bg-pink-100 rounded-lg flex items-center justify-center mb-4">
                <Sparkles className="w-6 h-6 text-pink-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">AI Recommendations</h3>
              <p className="text-gray-600">
                Get personalized recommendations powered by AI. Discover hidden gems, popular attractions, and experiences tailored to your travel style.
              </p>
            </div>

            <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-100 card-hover">
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                <Globe className="w-6 h-6 text-blue-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">Global Coverage</h3>
              <p className="text-gray-600">
                Plan trips to destinations worldwide. Access flight options, hotel recommendations, and local insights for thousands of cities around the globe.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16 bg-gradient-to-r from-indigo-600 via-purple-600 to-blue-600">
        <div className="section-padding">
          <div className="max-w-4xl mx-auto text-center text-white">
            <h2 className="text-3xl md:text-4xl font-bold mb-6">
              Ready to start your adventure?
            </h2>
            <p className="text-xl mb-10 text-indigo-100">
              Join thousands of travelers who plan smarter and explore better with TravelPlanner.
            </p>
            
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/register"
                onClick={handleSignUp}
                className="bg-white text-indigo-600 hover:bg-gray-50 font-bold py-3 px-8 rounded-lg transition-all duration-300 hover:shadow-xl"
              >
                Get Started Free
              </Link>
              <Link
                href="/login"
                onClick={handleGetStarted}
                className="border-2 border-white text-white hover:bg-white/10 font-bold py-3 px-8 rounded-lg transition-all duration-300"
              >
                Sign In
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-white py-12">
        <div className="section-padding">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Globe className="w-6 h-6 text-indigo-400" />
                <span className="text-xl font-bold">TravelPlanner</span>
              </div>
              <p className="text-gray-400 text-sm">
                AI-powered travel planning platform for modern explorers.
              </p>
            </div>
            <div>
              <h3 className="font-bold mb-4">Product</h3>
              <ul className="space-y-2 text-gray-400 text-sm">
                <li><a href="#" className="hover:text-white">Features</a></li>
                <li><a href="#" className="hover:text-white">Pricing</a></li>
                <li><a href="#" className="hover:text-white">API</a></li>
              </ul>
            </div>
            <div>
              <h3 className="font-bold mb-4">Company</h3>
              <ul className="space-y-2 text-gray-400 text-sm">
                <li><a href="#" className="hover:text-white">About</a></li>
                <li><a href="#" className="hover:text-white">Blog</a></li>
                <li><a href="#" className="hover:text-white">Careers</a></li>
              </ul>
            </div>
            <div>
              <h3 className="font-bold mb-4">Support</h3>
              <ul className="space-y-2 text-gray-400 text-sm">
                <li><a href="#" className="hover:text-white">Help Center</a></li>
                <li><a href="#" className="hover:text-white">Contact</a></li>
                <li><a href="#" className="hover:text-white">Terms</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-gray-800 pt-8 text-center text-gray-400 text-sm">
            © {new Date().getFullYear()} TravelPlanner. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
