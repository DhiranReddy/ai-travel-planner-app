'use client';

import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { exploreService } from '@/lib/explore-service';
import { toast } from 'sonner';
import Link from 'next/link';
import DynamicImage from '@/components/DynamicImage';
import { ArrowLeft, Heart, Bookmark, MapPin, Calendar, Wallet, Clock, Eye, Copy } from 'lucide-react';
import { formatCurrencyCompact } from '@/lib/currency';
import { parseTimestamp } from '@/lib/utils';

export default function ExploreDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const id = params?.id as string;

  const { data: item, isLoading } = useQuery({
    queryKey: ['explore-detail', id],
    queryFn: () => exploreService.getPublishedItinerary(id),
    enabled: !!id,
  });

  const likeMutation = useMutation({
    mutationFn: () => exploreService.toggleLike(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['explore-detail', id] }),
  });

  const saveMutation = useMutation({
    mutationFn: () => exploreService.toggleSave(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['explore-detail', id] });
      toast.success('Updated saved itineraries');
    },
  });

  const cloneMutation = useMutation({
    mutationFn: () => exploreService.cloneItinerary(id),
    onSuccess: (result) => {
      toast.success('Itinerary cloned! Redirecting to your new trip...');
      setTimeout(() => router.push(`/trips/${result.trip_id}`), 1500);
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-72 bg-neutral-200 rounded-3xl animate-pulse" />
        <div className="h-8 bg-neutral-200 rounded w-1/2 animate-pulse" />
        <div className="h-4 bg-neutral-100 rounded w-3/4 animate-pulse" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="text-center py-20">
        <p className="text-neutral-500">Itinerary not found</p>
        <Link href="/explore" className="text-ink text-sm font-semibold mt-2 inline-block">
          Back to Explore
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {/* Back */}
      <Link
        href="/explore"
        className="inline-flex items-center gap-1.5 text-neutral-500 hover:text-neutral-900 text-sm font-medium transition"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Explore
      </Link>

      {/* Hero Image */}
      <div className="relative h-72 md:h-96 rounded-3xl overflow-hidden">
        <DynamicImage
          title={item.destination}
          destination={item.destination}
          className="w-full h-full"
          size="800x500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />

        {/* Overlay Content */}
        <div className="absolute bottom-6 left-6 right-6">
          <div className="flex items-center gap-2 mb-2">
            <MapPin className="w-4 h-4 text-white/80" />
            <span className="text-white/80 text-sm font-medium">{item.destinations.join(' → ')}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-serif font-bold text-white">{item.title}</h1>
        </div>
      </div>

      {/* Author + Stats Bar */}
      <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Author */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-signal/20 flex items-center justify-center text-sm font-bold text-ink">
              {item.user_name.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-semibold text-neutral-900">{item.user_name}</p>
              <p className="text-xs text-neutral-500">
                Published {item.published_at ? parseTimestamp(item.published_at).toLocaleDateString() : ''}
              </p>
            </div>
          </div>

          {/* Stats */}
          <div className="flex items-center gap-5">
            <div className="flex items-center gap-1.5 text-neutral-600">
              <Calendar className="w-4 h-4 text-neutral-400" />
              <span className="text-sm font-medium">{item.duration_days} days</span>
            </div>
            {item.budget_estimate && (
              <div className="flex items-center gap-1.5 text-neutral-600">
                <Wallet className="w-4 h-4 text-neutral-400" />
                <span className="text-sm font-medium">{formatCurrencyCompact(item.budget_estimate, item.currency || 'USD')}</span>
              </div>
            )}
            <div className="flex items-center gap-1.5 text-neutral-600">
              <Eye className="w-4 h-4 text-neutral-400" />
              <span className="text-sm font-medium">{item.views_count} views</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => likeMutation.mutate()}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                item.liked_by_me
                  ? 'bg-red-50 text-red-500 border border-red-200'
                  : 'bg-white border border-neutral-200 text-neutral-600 hover:border-red-200 hover:text-red-500'
              }`}
            >
              <Heart className={`w-4 h-4 ${item.liked_by_me ? 'fill-current' : ''}`} />
              {item.likes_count}
            </button>
            <button
              onClick={() => saveMutation.mutate()}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                item.saved_by_me
                  ? 'bg-signal/10 text-ink border border-ink/20'
                  : 'bg-white border border-neutral-200 text-neutral-600 hover:border-ink/30 hover:text-ink'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${item.saved_by_me ? 'fill-current' : ''}`} />
              Save
            </button>
            <button
              onClick={() => cloneMutation.mutate()}
              disabled={cloneMutation.isPending}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold bg-signal text-white hover:bg-signal-hover transition-all shadow-md disabled:opacity-50"
            >
              <Copy className="w-4 h-4" />
              {cloneMutation.isPending ? 'Cloning...' : 'Clone Trip'}
            </button>
          </div>
        </div>
      </div>

      {/* Description */}
      {item.description && (
        <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-6">
          <h2 className="text-lg font-semibold text-neutral-900 mb-3">About this trip</h2>
          <p className="text-neutral-600 text-sm leading-relaxed">{item.description}</p>
          {item.tags.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-4">
              {item.tags.map((tag) => (
                <span key={tag} className="px-2.5 py-1 rounded-lg bg-neutral-100 text-neutral-600 text-xs font-semibold">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Daily Schedule */}
      <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-6">
        <h2 className="text-lg font-semibold text-neutral-900 mb-6">Daily Schedule</h2>
        <div className="space-y-8">
          {item.daily_schedule.map((day: any, idx: number) => (
            <div key={idx} className="relative">
              {/* Day Header */}
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 rounded-full bg-signal text-white font-bold text-sm flex items-center justify-center flex-shrink-0">
                  {day.day || idx + 1}
                </div>
                <h3 className="font-bold text-neutral-900">
                  {day.title || `Day ${day.day || idx + 1}`}
                </h3>
              </div>

              {/* Activities */}
              <div className="pl-4 ml-4 border-l-2 border-neutral-200 space-y-3">
                {(day.activities || []).map((act: any, ai: number) => (
                  <div key={ai} className="relative flex items-start gap-3 pl-4">
                    <div className="absolute -left-[9px] top-1.5 w-2.5 h-2.5 rounded-full bg-white border-2 border-ink" />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 text-xs text-neutral-500 mb-0.5">
                        <Clock className="w-3 h-3" />
                        <span className="font-medium">{act.time || ''}</span>
                      </div>
                      <p className="text-sm font-semibold text-neutral-900">{act.activity || act.title || act.name || ''}</p>
                      {act.description && (
                        <p className="text-xs text-neutral-500 mt-0.5">{act.description}</p>
                      )}
                    </div>
                  </div>
                ))}

                {/* Restaurants */}
                {(day.restaurants || []).map((r: any, ri: number) => (
                  <div key={`r-${ri}`} className="relative flex items-start gap-3 pl-4">
                    <div className="absolute -left-[9px] top-1.5 w-2.5 h-2.5 rounded-full bg-white border-2 border-amber-400" />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 text-xs text-amber-600 mb-0.5">
                        <span className="font-bold uppercase text-[9px]">Dining</span>
                        {r.meal && <span className="text-neutral-400">• {r.meal}</span>}
                      </div>
                      <p className="text-sm font-semibold text-neutral-900">{r.name || 'Restaurant'}</p>
                    </div>
                  </div>
                ))}

                {/* Attractions */}
                {(day.attractions || []).map((a: any, ai: number) => (
                  <div key={`a-${ai}`} className="relative flex items-start gap-3 pl-4">
                    <div className="absolute -left-[9px] top-1.5 w-2.5 h-2.5 rounded-full bg-white border-2 border-emerald-500" />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-neutral-900">{a.name || 'Attraction'}</p>
                      {a.description && (
                        <p className="text-xs text-neutral-500 mt-0.5">{a.description}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
