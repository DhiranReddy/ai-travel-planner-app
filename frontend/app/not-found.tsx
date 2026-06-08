import Link from 'next/link';
import { Home, Search } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#f7f1e8] flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        <div className="mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-[#fbf7ef] border border-stone-200 rounded-2xl mb-6 shadow-sm">
            <Search className="w-8 h-8 text-stone-500" />
          </div>
          <h1 className="text-5xl font-semibold text-stone-950 mb-4">404</h1>
          <h2 className="text-2xl font-semibold text-stone-950 mb-2">Page not found</h2>
          <p className="text-stone-500 mb-8">
            The page you are looking for does not exist or has been moved.
          </p>
        </div>
        
        <div className="space-y-4">
          <Link
            href="/"
            className="inline-flex items-center justify-center w-full bg-stone-950 text-[#fbf7ef] px-8 py-3 rounded-full font-medium hover:bg-stone-800 transition-colors"
          >
            <Home className="w-5 h-5 mr-2" />
            Back to Home
          </Link>
          
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center w-full bg-[#fbf7ef] text-stone-700 px-8 py-3 rounded-full font-medium hover:bg-white hover:text-stone-950 transition-colors border border-stone-200"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
