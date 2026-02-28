'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { itineraryService, type Itinerary, type ItineraryRestaurant, type ItineraryAttraction } from '@/lib/itinerary-service';
import { tripService } from '@/lib/trip-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { ArrowLeft, Sparkles, Calendar, Clock, MapPin, Loader2, Trash2, Utensils, Landmark, Star, ChevronDown } from 'lucide-react';
import { format } from 'date-fns';

export default function TripItineraryPage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;

  useEffect(() => {
    logger.componentMount('TripItineraryPage', { tripId });
    return () => logger.componentUnmount('TripItineraryPage');
  }, [tripId]);

  const { data: trip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  const { data: itineraries = [], isLoading } = useQuery({
    queryKey: ['itineraries', tripId],
    queryFn: () => itineraryService.getTripItineraries(tripId),
    enabled: !!tripId,
  });

  // Sort versions descending; selectedId defaults to the latest
  const sorted = [...itineraries].sort((a, b) => b.version - a.version);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const activeItinerary = sorted.find((it) => it.id === selectedId) ?? sorted[0] ?? null;

  const generateMutation = useMutation({
    mutationFn: () => itineraryService.generateItinerary(tripId),
    onSuccess: () => {
      toast.success('Generating itinerary… this may take up to a minute.');
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] });
      }, 8000);
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.detail || error.message || 'Failed to generate itinerary');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => itineraryService.deleteItinerary(id),
    onSuccess: () => {
      setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] });
      toast.success('Itinerary deleted');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.detail || 'Failed to delete itinerary');
    },
  });

  const renderItinerary = (itinerary: Itinerary) => {
    const days = itinerary.daily_schedule ?? [];
    const cost = itinerary.estimated_cost;

    return (
      <div key={itinerary.id} className="space-y-4">
        {/* Summary bar */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl px-5 py-4">
          <p className="text-sm font-semibold text-white">
            {days.length} day{days.length !== 1 ? 's' : ''}
          </p>
          <p className="text-xs text-neutral-500 mt-0.5">
            Generated {format(new Date(itinerary.created_at), 'MMM d, yyyy · h:mm a')}
          </p>
        </div>

        {/* Budget summary */}
        {cost && Object.keys(cost).length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(['accommodation', 'food', 'activities', 'transportation'] as const).map((key) =>
              cost[key] != null ? (
                <div key={key} className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4">
                  <p className="text-xs text-neutral-500 capitalize mb-1">{key}</p>
                  <p className="text-base font-semibold text-white">${cost[key].toLocaleString()}</p>
                </div>
              ) : null
            )}
          </div>
        )}

        {/* Daily schedule */}
        <div className="space-y-3">
          {days.map((day) => (
            <div key={day.day} className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
              {/* Day header */}
              <div className="flex items-center gap-3 px-5 py-4 border-b border-neutral-800">
                <div className="w-8 h-8 rounded-xl bg-neutral-800 flex items-center justify-center flex-shrink-0">
                  <span className="text-xs font-bold text-white">{day.day}</span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Day {day.day}</p>
                  <p className="text-xs text-neutral-500">
                    <Calendar className="w-3 h-3 inline mr-1" />
                    {day.date ? format(new Date(day.date), 'EEE, MMM d yyyy') : ''}
                    {day.estimatedBudget ? ` · $${day.estimatedBudget} est.` : ''}
                  </p>
                </div>
              </div>

              {/* Activities */}
              {(day.activities ?? []).length > 0 && (
                <div className="divide-y divide-neutral-800">
                  {(day.activities ?? []).map((activity, idx) => (
                    <div key={idx} className="flex items-start gap-4 px-5 py-4 hover:bg-neutral-800/40 transition-colors">
                      {activity.time && (
                        <div className="flex-shrink-0 w-14 text-xs text-neutral-500 font-medium pt-0.5">
                          <Clock className="w-3 h-3 inline mr-1" />
                          {activity.time}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white leading-snug">{activity.activity}</p>
                        {activity.notes && (
                          <p className="text-xs text-neutral-500 mt-0.5 leading-snug">{activity.notes}</p>
                        )}
                        {activity.location && (
                          <p className="text-xs text-neutral-600 mt-1 flex items-center gap-1">
                            <MapPin className="w-3 h-3 flex-shrink-0" />
                            {activity.location}
                          </p>
                        )}
                        {activity.cost && (
                          <p className="text-xs text-neutral-600 mt-0.5">{activity.cost}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Restaurants */}
              {(day.restaurants ?? []).length > 0 && (
                <div className="border-t border-neutral-800">
                  <div className="flex items-center gap-2 px-5 py-3 bg-amber-950/20">
                    <Utensils className="w-3.5 h-3.5 text-amber-500" />
                    <span className="text-xs font-semibold text-amber-500 uppercase tracking-wide">Restaurants</span>
                  </div>
                  <div className="divide-y divide-neutral-800">
                    {(day.restaurants ?? []).map((r: ItineraryRestaurant, idx: number) => (
                      <div key={idx} className="px-5 py-4 hover:bg-neutral-800/40 transition-colors">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-[10px] font-semibold uppercase tracking-wide bg-amber-900/50 text-amber-400 px-2 py-0.5 rounded-full">
                                {r.meal}
                              </span>
                              {r.cuisine && (
                                <span className="text-[10px] text-neutral-500">{r.cuisine}</span>
                              )}
                            </div>
                            <p className="text-sm font-semibold text-white leading-snug">{r.name}</p>
                            {r.specialty && (
                              <p className="text-xs text-neutral-400 mt-0.5">
                                <Star className="w-3 h-3 inline mr-1 text-amber-500" />
                                {r.specialty}
                              </p>
                            )}
                            {r.address && (
                              <p className="text-xs text-neutral-600 mt-1 flex items-center gap-1">
                                <MapPin className="w-3 h-3 flex-shrink-0" />
                                {r.address}
                              </p>
                            )}
                            {r.tip && (
                              <p className="text-xs text-neutral-500 mt-1 italic">{r.tip}</p>
                            )}
                          </div>
                          {r.cost && (
                            <span className="text-xs font-medium text-amber-400 flex-shrink-0">{r.cost}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Attractions */}
              {(day.attractions ?? []).length > 0 && (
                <div className="border-t border-neutral-800">
                  <div className="flex items-center gap-2 px-5 py-3 bg-blue-950/20">
                    <Landmark className="w-3.5 h-3.5 text-blue-400" />
                    <span className="text-xs font-semibold text-blue-400 uppercase tracking-wide">Attractions</span>
                  </div>
                  <div className="divide-y divide-neutral-800">
                    {(day.attractions ?? []).map((a: ItineraryAttraction, idx: number) => (
                      <div key={idx} className="px-5 py-4 hover:bg-neutral-800/40 transition-colors">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-white leading-snug">{a.name}</p>
                            <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                              {a.duration && (
                                <span className="text-xs text-neutral-500">
                                  <Clock className="w-3 h-3 inline mr-1" />{a.duration}
                                </span>
                              )}
                              {a.best_time && (
                                <span className="text-xs text-neutral-500">Best: {a.best_time}</span>
                              )}
                            </div>
                            {a.address && (
                              <p className="text-xs text-neutral-600 mt-1 flex items-center gap-1">
                                <MapPin className="w-3 h-3 flex-shrink-0" />{a.address}
                              </p>
                            )}
                            {a.tip && (
                              <p className="text-xs text-neutral-500 mt-1 italic">{a.tip}</p>
                            )}
                          </div>
                          {a.cost && (
                            <span className="text-xs font-medium text-blue-400 flex-shrink-0">{a.cost}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="relative w-10 h-10">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-neutral-800 border-t-white"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-4">
          <Link href={`/trips/${tripId}`} className="p-2 hover:bg-neutral-800 rounded-xl transition-colors">
            <ArrowLeft className="w-5 h-5 text-neutral-400" />
          </Link>
          <div>
            <h1 className="text-2xl font-semibold text-white">Itinerary</h1>
            {trip && <p className="text-sm text-neutral-500 mt-0.5">{trip.name}</p>}
          </div>
        </div>
        <button
          onClick={() => generateMutation.mutate()}
          disabled={generateMutation.isPending}
          className="inline-flex items-center gap-2 bg-white text-black px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors disabled:opacity-50"
        >
          {generateMutation.isPending
            ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating…</>
            : <><Sparkles className="w-4 h-4" /> Generate with AI</>}
        </button>
      </div>

      {/* Version picker */}
      {sorted.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <div className="relative">
            <select
              value={selectedId ?? sorted[0]?.id ?? ''}
              onChange={(e) => setSelectedId(e.target.value)}
              className="appearance-none bg-neutral-900 border border-neutral-800 text-white text-sm rounded-xl pl-4 pr-9 py-2.5 cursor-pointer hover:border-neutral-700 focus:outline-none focus:border-neutral-600 transition-colors"
            >
              {sorted.map((it) => (
                <option key={it.id} value={it.id}>
                  Version {it.version} &mdash; {format(new Date(it.created_at), 'MMM d, yyyy')}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 pointer-events-none" />
          </div>
          {activeItinerary && (
            <button
              onClick={() => deleteMutation.mutate(activeItinerary.id)}
              disabled={deleteMutation.isPending}
              className="p-2.5 text-neutral-600 hover:text-red-400 hover:bg-neutral-800 rounded-xl transition-colors"
              title="Delete this version"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Content */}
      {activeItinerary ? (
        renderItinerary(activeItinerary)
      ) : (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-neutral-800 flex items-center justify-center mx-auto mb-4">
            <Sparkles className="w-7 h-7 text-neutral-400" />
          </div>
          <h3 className="text-lg font-semibold text-white mb-2">No itinerary yet</h3>
          <p className="text-sm text-neutral-500 mb-6 max-w-sm mx-auto">
            Let AI create a personalised day-by-day plan based on your trip details and questionnaire responses.
          </p>
          <button
            onClick={() => generateMutation.mutate()}
            disabled={generateMutation.isPending}
            className="inline-flex items-center gap-2 bg-white text-black px-6 py-3 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors disabled:opacity-50"
          >
            {generateMutation.isPending
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating…</>
              : <><Sparkles className="w-4 h-4" /> Generate Itinerary with AI</>}
          </button>
        </div>
      )}
    </div>
  );
}