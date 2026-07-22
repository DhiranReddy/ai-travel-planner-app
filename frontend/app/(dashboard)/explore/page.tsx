'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { exploreService, type PublishedItinerary, type ExploreFilters } from '@/lib/explore-service';
import { toast } from 'sonner';
import Link from 'next/link';
import DynamicImage from '@/components/DynamicImage';
import {
  Search, Heart, Bookmark, MapPin, Calendar, DollarSign,
  TrendingUp, Clock, Star, ArrowUpDown, ChevronRight,
  Compass, Globe, Users, Eye, Copy,
} from 'lucide-react';

const SORT_OPTIONS = [
  { value: 'trending', label: 'Trending', icon: TrendingUp },
  { value: 'newest', label: 'Newest', icon: Clock },
  { value: 'top_rated', label: 'Most Loved', icon: Star },
  { value: 'budget_low', label: 'Budget ↑', icon: DollarSign },
  { value: 'budget_high', label: 'Budget ↓', icon: DollarSign },
] as const;

const POPULAR_DESTINATIONS = [
  'Tokyo', 'Paris', 'Bali', 'London', 'New York',
  'Hyderabad', 'Dubai', 'Rome', 'Barcelona', 'Bangkok',
];

export default function ExplorePage() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeDestination, setActiveDestination] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<ExploreFilters['sort_by']>('trending');
  const [page, setPage] = useState(1);

  const filters: ExploreFilters = {
    destination: activeDestination || searchQuery || undefined,
    sort_by: sortBy,
    page,
    limit: 12,
  };

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['explore-feed', filters],
    queryFn: () => exploreService.getFeed(filters),
    placeholderData: (prev) => prev,
  });

  const likeMutation = useMutation({
    mutationFn: (id: string) => exploreService.toggleLike(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['explore-feed'] }),
  });

  const saveMutation = useMutation({
    mutationFn: (id: string) => exploreService.toggleSave(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['explore-feed'] });
      toast.success('Updated saved itineraries');
    },
  });

  const cloneMutation = useMutation({
    mutationFn: (id: string) => exploreService.cloneItinerary(id),
    onSuccess: (result) => {
      toast.success('Itinerary cloned to your trips!');
    },
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveDestination(null);
    setPage(1);
  };

  const handleDestinationClick = (dest: string) => {
    if (activeDestination === dest) {
      setActiveDestination(null);
    } else {
      setActiveDestination(dest);
      setSearchQuery('');
    }
    setPage(1);
  };

  const items = data?.items || [];
  const totalPages = data?.total_pages || 1;

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#2E1E12] via-[#3D2A1A] to-[#1A0F08] p-8 md:p-12">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 right-10 w-64 h-64 rounded-full bg-[#C05C38] blur-[120px]" />
          <div className="absolute bottom-10 left-10 w-48 h-48 rounded-full bg-amber-400 blur-[100px]" />
        </div>
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-3">
            <Globe className="w-5 h-5 text-[#C05C38]" />
            <span className="text-sm font-semibold text-[#C05C38] tracking-wider uppercase">Community</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-serif font-bold text-white mb-3">
            Explore Itineraries
          </h1>
          <p className="text-white/60 text-sm md:text-base max-w-xl mb-8">
            Discover travel plans crafted by fellow wanderers. Save your favourites, 
            get inspired, and clone entire itineraries into your own trips.
          </p>

          {/* Search Bar */}
          <form onSubmit={handleSearch} className="relative max-w-lg">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by destination..."
              className="w-full pl-12 pr-4 py-3.5 bg-white/10 backdrop-blur-sm border border-white/10 rounded-2xl text-white placeholder:text-white/30 focus:outline-none focus:border-[#C05C38]/50 focus:ring-1 focus:ring-[#C05C38]/30 transition text-sm"
            />
          </form>

          {/* Destination Pills */}
          <div className="mt-5 space-y-2">
            <span className="text-[10px] font-bold text-white/40 tracking-wider uppercase block">Trending Destinations</span>
            <div className="flex flex-wrap gap-2">
              {POPULAR_DESTINATIONS.map((dest) => (
                <button
                  key={dest}
                  onClick={() => handleDestinationClick(dest)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    activeDestination === dest
                      ? 'bg-[#C05C38] text-white shadow-lg shadow-[#C05C38]/30'
                      : 'bg-white/10 text-white/70 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {dest}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Trending Destinations Section */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Compass className="w-5 h-5 text-[#C05C38]" />
          <h2 className="text-xl font-serif font-bold text-neutral-900">Trending Destinations</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
          {POPULAR_DESTINATIONS.slice(0, 6).map((dest) => (
            <button
              key={dest}
              onClick={() => handleDestinationClick(dest)}
              className={`group relative aspect-[4/5] rounded-3xl overflow-hidden text-left border border-neutral-100 hover:border-[#C05C38] hover:shadow-md transition-all duration-300 ${
                activeDestination === dest ? 'ring-2 ring-[#C05C38]' : ''
              }`}
            >
              <div className="absolute inset-0 z-0">
                <DynamicImage
                  title={dest}
                  destination={dest}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
              </div>
              <div className="absolute bottom-4 left-4 right-4 z-10">
                <span className="text-[9px] font-bold text-[#C05C38] bg-white/95 px-2 py-0.5 rounded-full uppercase tracking-wider mb-1 inline-block">
                  Trending
                </span>
                <h3 className="font-bold text-white text-sm line-clamp-1">{dest}</h3>
              </div>
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {SORT_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.value}
                onClick={() => { setSortBy(opt.value as any); setPage(1); }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                  sortBy === opt.value
                    ? 'bg-neutral-900 text-white shadow-sm'
                    : 'bg-white border border-neutral-200 text-neutral-600 hover:border-neutral-300 hover:bg-neutral-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-neutral-500 font-medium">
          {data?.total ?? 0} itineraries
        </p>
      </div>

      {/* Feed Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-white rounded-3xl border border-neutral-100 overflow-hidden animate-pulse">
              <div className="h-48 bg-neutral-200" />
              <div className="p-5 space-y-3">
                <div className="h-5 bg-neutral-200 rounded w-3/4" />
                <div className="h-4 bg-neutral-100 rounded w-1/2" />
                <div className="h-4 bg-neutral-100 rounded w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-3xl border border-neutral-100">
          <Compass className="w-12 h-12 text-neutral-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-neutral-900 mb-2">No itineraries yet</h3>
          <p className="text-sm text-neutral-500 max-w-md mx-auto">
            Be the first to share your travel plans! Publish an itinerary from any of your completed trips.
          </p>
        </div>
      ) : (
        <div className="columns-1 md:columns-2 lg:columns-3 gap-6 space-y-0">
          {items.map((item) => (
            <div key={item.id} className="break-inside-avoid mb-6">
              <ItineraryCard
                item={item}
                onLike={() => likeMutation.mutate(item.id)}
                onSave={() => saveMutation.mutate(item.id)}
                onClone={() => cloneMutation.mutate(item.id)}
              />
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-4">
          {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              className={`w-10 h-10 rounded-xl text-sm font-semibold transition-all ${
                page === p
                  ? 'bg-neutral-900 text-white'
                  : 'bg-white border border-neutral-200 text-neutral-600 hover:bg-neutral-50'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}


// ── Itinerary Card Component ──────────────────────────────────────────────

function ItineraryCard({
  item,
  onLike,
  onSave,
  onClone,
}: {
  item: PublishedItinerary;
  onLike: () => void;
  onSave: () => void;
  onClone: () => void;
}) {
  return (
    <div className="group bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] overflow-hidden hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] hover:border-neutral-200 transition-all duration-300">
      {/* Image */}
      <Link href={`/explore/${item.id}`} className="block relative h-48 overflow-hidden">
        <DynamicImage
          title={item.destination}
          destination={item.destination}
          className="w-full h-full group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />

        {/* Duration badge */}
        <div className="absolute top-3 left-3 flex items-center gap-1 bg-white/90 backdrop-blur-sm px-2.5 py-1 rounded-full text-[11px] font-bold text-neutral-800">
          <Calendar className="w-3 h-3" />
          {item.duration_days} day{item.duration_days > 1 ? 's' : ''}
        </div>

        {/* Budget badge */}
        {item.budget_estimate && (
          <div className="absolute top-3 right-3 flex items-center gap-1 bg-[#C05C38]/90 backdrop-blur-sm px-2.5 py-1 rounded-full text-[11px] font-bold text-white">
            <DollarSign className="w-3 h-3" />
            {Math.round(item.budget_estimate).toLocaleString()}
          </div>
        )}

        {/* Destination */}
        <div className="absolute bottom-3 left-3 right-3">
          <div className="flex items-center gap-1.5 text-white">
            <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="text-sm font-bold truncate">{item.destinations.join(' → ')}</span>
          </div>
        </div>
      </Link>

      {/* Content */}
      <div className="p-5">
        <Link href={`/explore/${item.id}`}>
          <h3 className="font-bold text-neutral-900 text-base mb-1.5 group-hover:text-[#C05C38] transition-colors line-clamp-1">
            {item.title}
          </h3>
        </Link>
        {item.description && (
          <p className="text-neutral-500 text-xs line-clamp-2 mb-4 leading-relaxed">
            {item.description}
          </p>
        )}

        {/* Tags */}
        {item.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {item.tags.slice(0, 3).map((tag) => (
              <span key={tag} className="px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-600 text-[10px] font-semibold">
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between pt-3 border-t border-neutral-100">
          {/* Author */}
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-[#C05C38]/20 flex items-center justify-center text-[10px] font-bold text-[#C05C38]">
              {item.user_name.charAt(0).toUpperCase()}
            </div>
            <span className="text-xs font-medium text-neutral-600 truncate max-w-[100px]">
              {item.user_name}
            </span>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1">
            {/* Views */}
            <div className="flex items-center gap-1 text-neutral-400 mr-1">
              <Eye className="w-3 h-3" />
              <span className="text-[10px] font-medium">{item.views_count}</span>
            </div>

            {/* Like */}
            <button
              onClick={(e) => { e.preventDefault(); onLike(); }}
              className={`p-1.5 rounded-lg transition-all ${
                item.liked_by_me
                  ? 'text-red-500 bg-red-50 hover:bg-red-100'
                  : 'text-neutral-400 hover:text-red-500 hover:bg-red-50'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${item.liked_by_me ? 'fill-current' : ''}`} />
            </button>
            <span className="text-[10px] font-medium text-neutral-500 -ml-0.5 mr-1">{item.likes_count}</span>

            {/* Save */}
            <button
              onClick={(e) => { e.preventDefault(); onSave(); }}
              className={`p-1.5 rounded-lg transition-all ${
                item.saved_by_me
                  ? 'text-[#C05C38] bg-[#C05C38]/10 hover:bg-[#C05C38]/20'
                  : 'text-neutral-400 hover:text-[#C05C38] hover:bg-[#C05C38]/10'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${item.saved_by_me ? 'fill-current' : ''}`} />
            </button>

            {/* Clone */}
            <button
              onClick={(e) => { e.preventDefault(); onClone(); }}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-emerald-600 hover:bg-emerald-50 transition-all"
              title="Clone to my trips"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
