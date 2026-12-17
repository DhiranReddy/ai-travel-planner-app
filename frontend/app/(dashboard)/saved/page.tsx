'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { exploreService } from '@/lib/explore-service';
import { toast } from 'sonner';
import Link from 'next/link';
import DynamicImage from '@/components/DynamicImage';
import { Bookmark, Heart, MapPin, Calendar, Eye, BookmarkCheck } from 'lucide-react';
import Pagination from '@/components/Pagination';

export default function SavedPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['saved-itineraries', page],
    queryFn: () => exploreService.getSavedItineraries(page, 12),
  });

  const unsaveMutation = useMutation({
    mutationFn: (id: string) => exploreService.toggleSave(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['saved-itineraries'] });
      toast.success('Removed from saved');
    },
  });

  const items = data?.items || [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <BookmarkCheck className="w-5 h-5 text-ink" />
          <h1 className="text-2xl font-serif font-bold text-neutral-900">Saved Itineraries</h1>
        </div>
        <p className="text-sm text-neutral-500">
          Your bookmarked travel plans from the community.
        </p>
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white rounded-3xl border border-neutral-100 overflow-hidden animate-pulse">
              <div className="h-48 bg-neutral-200" />
              <div className="p-5 space-y-3">
                <div className="h-5 bg-neutral-200 rounded w-3/4" />
                <div className="h-4 bg-neutral-100 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-24 bg-white rounded-3xl border border-neutral-100 relative overflow-hidden">
          {/* Soft pulsing glow backdrop */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-64 h-64 rounded-full bg-signal/5 animate-ping" style={{ animationDuration: '3s' }} />
          </div>
          {/* Animated floating bookmark */}
          <div className="relative z-10 flex flex-col items-center">
            <div className="relative mb-6">
              <div
                className="w-20 h-20 rounded-2xl bg-gradient-to-br from-mint/10 to-amber-100 flex items-center justify-center shadow-sm"
                style={{ animation: 'float 3s ease-in-out infinite' }}
              >
                <Bookmark className="w-10 h-10 text-ink" />
              </div>
              {/* Orbiting sparkle dots */}
              <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: '0.2s' }} />
              <span className="absolute -bottom-1 -left-1 w-2 h-2 rounded-full bg-signal/60 animate-bounce" style={{ animationDelay: '0.5s' }} />
            </div>
            <h3 className="text-xl font-bold text-neutral-900 mb-2">Nothing saved yet</h3>
            <p className="text-sm text-neutral-500 mb-6 max-w-xs mx-auto leading-relaxed">
              Browse the Explore feed and bookmark itineraries you love. They&apos;ll appear here.
            </p>
            <Link
              href="/explore"
              className="inline-flex items-center gap-1.5 bg-signal text-white px-6 py-3 rounded-xl text-sm font-semibold hover:bg-signal-hover shadow-md hover:shadow-lg transition active:scale-95"
            >
              Explore Itineraries
            </Link>
          </div>
          <style jsx>{`
            @keyframes float {
              0%, 100% { transform: translateY(0px); }
              50% { transform: translateY(-10px); }
            }
          `}</style>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <div key={item.id} className="group bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] overflow-hidden hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] transition-all duration-300">
              <Link href={`/explore/${item.id}`} className="block relative h-48 overflow-hidden">
                <DynamicImage
                  title={item.destination}
                  destination={item.destination}
                  className="w-full h-full group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                <div className="absolute top-3 left-3 flex items-center gap-1 bg-white/90 backdrop-blur-sm px-2.5 py-1 rounded-full text-[11px] font-bold text-neutral-800">
                  <Calendar className="w-3 h-3" />
                  {item.duration_days} day{item.duration_days > 1 ? 's' : ''}
                </div>
                <div className="absolute bottom-3 left-3">
                  <div className="flex items-center gap-1 text-white text-sm font-bold">
                    <MapPin className="w-3.5 h-3.5" />
                    {item.destination}
                  </div>
                </div>
              </Link>
              <div className="p-5">
                <Link href={`/explore/${item.id}`}>
                  <h3 className="font-bold text-neutral-900 text-base mb-1 group-hover:text-ink transition-colors line-clamp-1">
                    {item.title}
                  </h3>
                </Link>
                <p className="text-xs text-neutral-500 mb-3">by {item.user_name}</p>
                <div className="flex items-center justify-between pt-3 border-t border-neutral-100">
                  <div className="flex items-center gap-3 text-neutral-500 text-xs">
                    <span className="flex items-center gap-1"><Heart className="w-3 h-3" /> {item.likes_count}</span>
                    <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {item.views_count}</span>
                  </div>
                  <button
                    onClick={() => unsaveMutation.mutate(item.id)}
                    className="p-1.5 rounded-lg text-ink bg-signal/10 hover:bg-signal/20 transition"
                    title="Remove from saved"
                  >
                    <Bookmark className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <Pagination page={page} totalPages={data?.total_pages || 1} onPageChange={setPage} />
    </div>
  );
}
