'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { itineraryService, type Itinerary } from '@/lib/itinerary-service';
import { tripService } from '@/lib/trip-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { ArrowLeft, Sparkles, Calendar, Clock, MapPin, Loader2, Trash2 } from 'lucide-react';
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

  const { data: itineraries, isLoading } = useQuery({
    queryKey: ['itineraries', tripId],
    queryFn: () => itineraryService.getTripItineraries(tripId),
    enabled: !!tripId,
  });

  const generateMutation = useMutation({
    mutationFn: (tripId: string) => itineraryService.generateItinerary(tripId),
    onSuccess: (data) => {
      toast.success('AI itinerary generation started! This may take a minute.');
      logger.success('Itinerary generation started', { component: 'TripItineraryPage', taskId: data.task_id });
      // Poll for completion
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] });
      }, 5000);
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to generate itinerary';
      toast.error(errorMessage);
      logger.error('Itinerary generation failed', { component: 'TripItineraryPage' }, error);
    },
  });

  const optimizeMutation = useMutation({
    mutationFn: (itineraryId: string) => itineraryService.optimizeItinerary(itineraryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] });
      toast.success('Itinerary optimized successfully');
      logger.success('Itinerary optimized', { component: 'TripItineraryPage' });
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to optimize itinerary';
      toast.error(errorMessage);
      logger.error('Itinerary optimization failed', { component: 'TripItineraryPage' }, error);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (itineraryId: string) => itineraryService.deleteItinerary(itineraryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] });
      toast.success('Itinerary deleted successfully');
      logger.success('Itinerary deleted', { component: 'TripItineraryPage' });
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to delete itinerary';
      toast.error(errorMessage);
      logger.error('Itinerary deletion failed', { component: 'TripItineraryPage' }, error);
    },
  });

  const handleGenerate = () => {
    logger.userAction('Generate itinerary', 'Generate button', { component: 'TripItineraryPage', tripId });
    generateMutation.mutate(tripId);
  };

  const handleOptimize = (itineraryId: string) => {
    logger.userAction('Optimize itinerary', 'Optimize button', { component: 'TripItineraryPage', itineraryId });
    optimizeMutation.mutate(itineraryId);
  };

  const handleDelete = (itineraryId: string) => {
    if (confirm('Delete this itinerary? This cannot be undone.')) {
      logger.userAction('Delete itinerary', 'Delete button', { component: 'TripItineraryPage', itineraryId });
      deleteMutation.mutate(itineraryId);
    }
  };

  const renderItinerary = (itinerary: Itinerary) => (
    <div key={itinerary.id} className="glass-card rounded-lg overflow-hidden mb-6 backdrop-blur-xl bg-white/5 border border-white/10">
      <div className="px-6 py-4 bg-gradient-to-r from-blue-600 via-purple-600 to-cyan-600 text-white">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xl font-semibold">AI Generated Itinerary</h3>
            <p className="text-white/80 text-sm mt-1">
              Created {format(new Date(itinerary.created_at), 'MMM d, yyyy')}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => handleOptimize(itinerary.id)}
              disabled={optimizeMutation.isPending}
              className="px-3 py-1 bg-white/20 hover:bg-white/30 rounded-lg transition-colors text-sm backdrop-blur"
            >
              Optimize
            </button>
            <button
              onClick={() => handleDelete(itinerary.id)}
              disabled={deleteMutation.isPending}
              className="p-2 bg-white/20 hover:bg-white/30 rounded-lg transition-colors backdrop-blur"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {itinerary.days.map((day, dayIndex) => (
          <div key={dayIndex} className="border-l-4 border-blue-500 pl-4">
            <div className="flex items-center gap-2 mb-3">
              <Calendar className="w-5 h-5 text-blue-400" />
              <h4 className="text-lg font-semibold text-white">
                Day {day.day_number}: {day.title}
              </h4>
            </div>
            {day.description && (
              <p className="text-slate-400 mb-4">{day.description}</p>
            )}

            <div className="space-y-3">
              {day.activities.map((activity, actIndex) => (
                <div
                  key={actIndex}
                  className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 w-16 text-sm text-slate-400 font-medium">
                      <Clock className="w-4 h-4 inline mr-1" />
                      {activity.start_time}
                    </div>
                    <div className="flex-1">
                      <h5 className="font-semibold text-white mb-1">{activity.title}</h5>
                      <p className="text-slate-400 text-sm mb-2">{activity.description}</p>
                      {activity.location && (
                        <div className="flex items-center gap-1 text-sm text-slate-500">
                          <MapPin className="w-3 h-3" />
                          {activity.location}
                        </div>
                      )}
                    </div>
                    {activity.duration_minutes && (
                      <div className="flex-shrink-0 text-sm text-slate-400">
                        {activity.duration_minutes}min
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <Link
          href={`/trips/${tripId}`}
          className="inline-flex items-center text-slate-400 hover:text-white mb-4 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Trip
        </Link>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">Itinerary</h1>
            <p className="text-slate-400 mt-1">{trip?.name}</p>
          </div>
          <button
            onClick={handleGenerate}
            disabled={generateMutation.isPending}
            className="inline-flex items-center relative group"
          >
            <div className="absolute -inset-0.5 bg-gradient-to-r from-blue-600 via-purple-600 to-cyan-600 rounded-lg blur opacity-75 group-hover:opacity-100 transition duration-200"></div>
            <div className="relative px-4 py-2 bg-slate-900 rounded-lg flex items-center">
              {generateMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin text-white" />
                  <span className="text-white font-medium">Generating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2 text-white" />
                  <span className="text-white font-medium">Generate with AI</span>
                </>
              )}
            </div>
          </button>
        </div>
      </div>

      {/* Itineraries */}
      {itineraries && itineraries.length > 0 ? (
        itineraries.map((itinerary) => renderItinerary(itinerary))
      ) : (
        <div className="glass-card rounded-lg p-12 text-center backdrop-blur-xl bg-white/5 border border-white/10">
          <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-500/50">
            <Sparkles className="w-8 h-8 text-white" />
          </div>
          <h3 className="text-xl font-semibold text-white mb-2">No Itinerary Yet</h3>
          <p className="text-slate-400 mb-6">
            Let AI create a personalized day-by-day itinerary for your trip.
          </p>
          <button
            onClick={handleGenerate}
            disabled={generateMutation.isPending}
            className="inline-flex items-center relative group"
          >
            <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 via-purple-600 to-cyan-600 rounded-lg blur opacity-75 group-hover:opacity-100 transition duration-200"></div>
            <div className="relative px-6 py-3 bg-slate-900 rounded-lg flex items-center">
              {generateMutation.isPending ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin text-white" />
                  <span className="text-white font-semibold">Generating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5 mr-2 text-white" />
                  <span className="text-white font-semibold">Generate Itinerary with AI</span>
                </>
              )}
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
