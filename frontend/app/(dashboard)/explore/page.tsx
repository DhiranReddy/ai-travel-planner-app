'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { exploreService, type PublishedItinerary, type ExploreFilters } from '@/lib/explore-service';
import { toast } from 'sonner';
import Link from 'next/link';
import DynamicImage from '@/components/DynamicImage';
import { formatCurrencyCompact } from '@/lib/currency';
import { Search, Heart, Bookmark, MapPin, Calendar, TrendingUp, Clock, Compass, Globe, Eye, Copy, X } from 'lucide-react';
import Pagination from '@/components/Pagination';
import { EmptyState } from '@/components/EmptyState';

export default function ExplorePage() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const query = searchQuery.trim();
  const [debouncedQuery, setDebouncedQuery] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  const feedFilters: ExploreFilters = {
    destination: debouncedQuery || undefined,
    sort_by: 'newest',
    page,
    limit: 12,
  };

  const { data: trendingData } = useQuery({
    queryKey: ['explore-feed', 'trending'],
    queryFn: () => exploreService.getFeed({ sort_by: 'trending', limit: 4 }),
    staleTime: 5 * 60 * 1000,
  });

  // Suggest only places someone has published a plan for, so every chip finds something.
  const { data: placesData } = useQuery({
    queryKey: ['explore-feed', 'places'],
    queryFn: () => exploreService.getFeed({ sort_by: 'trending', limit: 50 }),
    staleTime: 5 * 60 * 1000,
  });
  const places = useMemo(() => {
    const seen = new Map<string, string>();
    for (const item of placesData?.items ?? []) {
      const name = (item.destinations?.[0] || item.destination || '').split(',')[0].trim();
      const key = name.toLowerCase();
      if (name && !seen.has(key)) seen.set(key, name.charAt(0).toUpperCase() + name.slice(1));
    }
    return [...seen.values()].slice(0, 10);
  }, [placesData]);

  const { data: feedData, isLoading: isFeedLoading } = useQuery({
    queryKey: ['explore-feed', feedFilters],
    queryFn: () => exploreService.getFeed(feedFilters),
    placeholderData: (prev) => prev,
  });

  const likeMutation = useMutation({
    mutationFn: (id: string) => exploreService.toggleLike(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['explore-feed'] }),
    onError: () => toast.error("Couldn't like that itinerary. Try again."),
  });

  const saveMutation = useMutation({
    mutationFn: (id: string) => exploreService.toggleSave(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['explore-feed'] });
      toast.success('Saved list updated');
    },
    onError: () => toast.error("Couldn't update your saved list. Try again."),
  });

  const cloneMutation = useMutation({
    mutationFn: (id: string) => exploreService.cloneItinerary(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Copied to your trips');
    },
    onError: () => toast.error("Couldn't copy that itinerary. Try again."),
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
  };

  // A chip fills the search box, so what is being searched is always visible.
  const handleDestinationClick = (dest: string) => {
    setSearchQuery(query.toLowerCase() === dest.toLowerCase() ? '' : dest);
    setPage(1);
  };

  const items = feedData?.items || [];
  const totalPages = feedData?.total_pages || 1;
  const trendingItems = trendingData?.items || [];

  return (
    <div className="space-y-6 md:space-y-8">
      {/* Phones: a search field and a row of places, like an app's browse tab. */}
      <div className="space-y-3 md:hidden">
        <form onSubmit={handleSearch} className="relative" role="search">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-neutral-500" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search itineraries by destination"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
            placeholder="Search a destination"
            className="h-12 w-full rounded-[14px] bg-white pl-10 pr-10 text-ink shadow-[0_4px_14px_-6px_rgba(17,17,17,0.14)] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-ink/10 [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery && (
            <button type="button" onClick={() => { setSearchQuery(''); setPage(1); }} aria-label="Clear search" className="absolute right-0 top-0 grid h-12 w-12 place-items-center text-neutral-500">
              <X className="h-4 w-4" />
            </button>
          )}
        </form>
        {places.length > 0 && <div className="-mx-5 -my-1.5 flex gap-2 overflow-x-auto px-5 py-1.5 no-scrollbar">
          {places.map((dest) => {
            const on = query.toLowerCase() === dest.toLowerCase();
            return (
              <button key={dest} type="button" aria-pressed={on} onClick={() => handleDestinationClick(dest)}
                className="pill">
                {dest}
              </button>
            );
          })}
        </div>}
      </div>

      {/* Hero Section */}
      <div className="relative hidden overflow-hidden rounded-3xl bg-gradient-to-br from-forest via-forest-soft to-forest p-8 md:block md:p-12">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-10 right-10 w-64 h-64 rounded-full bg-signal blur-[120px]" />
          <div className="absolute bottom-10 left-10 w-48 h-48 rounded-full bg-brass blur-[100px]" />
        </div>
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-3">
            <Globe className="w-5 h-5 text-mint" aria-hidden="true" />
            <span className="text-sm font-medium text-mint">Community</span>
          </div>
          <h1 className="mb-3 font-serif text-4xl text-white sm:text-5xl">
            Explore itineraries
          </h1>
          <p className="text-white/60 text-sm md:text-base max-w-xl mb-8">
            Day-by-day plans other travellers have published. Save the ones you like,
            or copy one into your own trips and adjust it.
          </p>

          {/* Search Bar */}
          <form onSubmit={handleSearch} className="relative max-w-lg">
            <input
              type="search"
              aria-label="Search itineraries by destination"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              placeholder="Search by destination"
              className="w-full rounded-2xl border border-white/15 bg-white/10 py-3.5 pl-12 pr-11 text-sm text-white placeholder:text-white/60 transition focus:border-white/40 focus:outline-none focus:ring-2 focus:ring-white/20 [&::-webkit-search-cancel-button]:hidden"
            />
            {/* After the input so its backdrop blur doesn't blur the icon. */}
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-white/70" aria-hidden="true" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => { setSearchQuery(''); setPage(1); }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-white/70 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </form>

          {/* Destination Pills */}
          {places.length > 0 && <div className="mt-5 space-y-2">
            <span className="block text-xs font-medium text-white/70">Try a place</span>
            <div className="flex flex-wrap gap-2">
              {places.map((dest) => (
                <button
                  key={dest}
                  type="button"
                  aria-pressed={query.toLowerCase() === dest.toLowerCase()}
                  onClick={() => handleDestinationClick(dest)}
                  className={`inline-flex h-10 items-center px-4 rounded-full text-sm font-medium transition-colors ${
                    query.toLowerCase() === dest.toLowerCase()
                      ? 'bg-signal text-white shadow-lg'
                      : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {dest}
                </button>
              ))}
            </div>
          </div>}
        </div>
      </div>

      {/* Trending Trips Section */}
      {!query && trendingItems.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="hidden w-5 h-5 text-ink md:block" />
            <h2 className="text-[20px] font-semibold text-neutral-950 md:text-xl md:font-medium">Popular right now</h2>
          </div>
          <div className="-mx-5 flex scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 snap-x snap-mandatory no-scrollbar md:gap-4 md:pb-6">
            {trendingItems.map((item) => (
              <div key={item.id} className="w-[78vw] max-w-[320px] shrink-0 snap-start md:w-auto md:min-w-[320px]">
                <ItineraryCard
                  item={item}
                  onLike={() => likeMutation.mutate(item.id)}
                  onSave={() => saveMutation.mutate(item.id)}
                  onClone={() => cloneMutation.mutate(item.id)}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Feed Section Header */}
      <div className="flex items-center justify-between md:border-b md:border-neutral-100 md:pb-4">
        <div className="flex items-center gap-2">
          <Clock className="hidden w-5 h-5 text-ink md:block" />
          <h2 className="text-[20px] font-semibold text-neutral-950 md:text-xl md:font-medium">
            {query ? `Itineraries for “${query}”` : 'Latest itineraries'}
          </h2>
        </div>
        <p className="text-xs text-neutral-500 font-medium">
          {feedData?.total ?? 0} {(feedData?.total ?? 0) === 1 ? 'itinerary' : 'itineraries'}
        </p>
      </div>

      {/* Feed Grid */}
      {isFeedLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="surface overflow-hidden animate-pulse">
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
        <EmptyState
          icon={Compass}
          title={query ? `Nothing published for “${query}” yet` : 'No itineraries yet'}
          description={query
            ? 'Try another place, or clear the search to see everything.'
            : 'Publish one of your own: open a trip with an AI plan and choose Publish at the top of the trip.'}
          actionLabel={query ? 'Clear search' : undefined}
          onAction={() => { setSearchQuery(''); setPage(1); }}
        />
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

      <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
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
    <div className="group surface overflow-hidden hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] hover:border-line transition-all duration-300">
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
          <div className="absolute top-3 right-3 flex items-center gap-1 bg-signal/90 backdrop-blur-sm px-2.5 py-1 rounded-full text-[11px] font-bold text-white">
            {formatCurrencyCompact(item.budget_estimate, item.currency || 'USD')}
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
          <h3 className="font-bold text-neutral-900 text-base mb-1.5 group-hover:text-ink transition-colors line-clamp-1">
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

        {/* Footer: the author gives way so the actions never clip, and counts keep a fixed width
            so liking or saving doesn't nudge the icons sideways. */}
        <div className="flex items-center justify-between gap-2 border-t border-neutral-100 pt-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-signal/20 text-[10px] font-bold text-ink">
              {item.user_name.charAt(0).toUpperCase()}
            </div>
            <span className="truncate text-xs font-medium text-neutral-600">{item.user_name}</span>
          </div>

          <div className="flex shrink-0 items-center gap-0.5 text-xs tabular-nums">
            <span className="mr-1 flex items-center gap-1 text-neutral-500" title={`${item.views_count} views`}>
              <Eye className="h-3.5 w-3.5" />
              <span className="min-w-[2ch]">{item.views_count}</span>
            </span>

            <button
              type="button"
              onClick={(e) => { e.preventDefault(); onLike(); }}
              aria-pressed={item.liked_by_me}
              aria-label={item.liked_by_me ? 'Unlike' : 'Like'}
              className={`flex h-10 items-center gap-1 rounded-lg px-2 transition-colors md:h-auto md:px-1.5 md:py-1.5 ${
                item.liked_by_me ? 'bg-red-50 text-red-500 hover:bg-red-100' : 'text-neutral-400 hover:bg-red-50 hover:text-red-500'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${item.liked_by_me ? 'fill-current' : ''}`} />
              <span className="min-w-[2ch] text-left text-neutral-500">{item.likes_count}</span>
            </button>

            <button
              type="button"
              onClick={(e) => { e.preventDefault(); onSave(); }}
              aria-pressed={item.saved_by_me}
              aria-label={item.saved_by_me ? 'Remove from saved' : 'Save'}
              title={item.saved_by_me ? 'Saved' : 'Save'}
              className={`grid h-10 w-10 place-items-center rounded-lg transition-colors md:h-auto md:w-auto md:p-1.5 ${
                item.saved_by_me ? 'bg-signal/10 text-ink hover:bg-signal/20' : 'text-neutral-400 hover:bg-signal/10 hover:text-ink'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${item.saved_by_me ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={(e) => { e.preventDefault(); onClone(); }}
              aria-label="Copy to my trips"
              title="Copy to my trips"
              className="grid h-10 w-10 place-items-center rounded-lg text-neutral-400 transition-colors hover:bg-mint-soft md:h-auto md:w-auto md:p-1.5 hover:text-signal"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
