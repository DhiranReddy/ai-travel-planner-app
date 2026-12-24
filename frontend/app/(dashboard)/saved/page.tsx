'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { exploreService } from '@/lib/explore-service';
import { toast } from 'sonner';
import Link from 'next/link';
import DynamicImage from '@/components/DynamicImage';
import { Bookmark, Heart, MapPin, Calendar, Eye } from 'lucide-react';
import Pagination from '@/components/Pagination';
import { EmptyState } from '@/components/EmptyState';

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
      {/* Header (phones: the title is in the top bar) */}
      <div className="hidden md:block max-md:[&+*]:!mt-0">
        <h1 className="mb-2 font-serif text-4xl text-neutral-950 sm:text-5xl">Saved</h1>
        <p className="text-sm text-neutral-500">
          Your bookmarked travel plans from the community.
        </p>
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white rounded-3xl border border-line overflow-hidden animate-pulse">
              <div className="h-48 bg-neutral-200" />
              <div className="p-5 space-y-3">
                <div className="h-5 bg-neutral-200 rounded w-3/4" />
                <div className="h-4 bg-neutral-100 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="Nothing saved yet"
          description="Bookmark itineraries on Explore and they'll collect here."
          actionLabel="Explore itineraries"
          actionHref="/explore"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <div key={item.id} className="group bg-white rounded-3xl border border-line shadow-[0_4px_20px_rgba(0,0,0,0.03)] overflow-hidden hover:shadow-[0_8px_30px_rgba(0,0,0,0.08)] transition-all duration-300">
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
                    type="button"
                    onClick={() => unsaveMutation.mutate(item.id)}
                    aria-label="Remove from saved"
                    className="grid h-10 w-10 place-items-center md:h-auto md:w-auto md:p-1.5 rounded-lg text-ink bg-signal/10 hover:bg-signal/20 transition"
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
