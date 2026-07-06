'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { tripService } from '@/lib/trip-service';
import { formatCurrency } from '@/lib/currency';
import { logger } from '@/lib/logger';
import Link from 'next/link';
import { 
  ArrowLeft, Calendar, MapPin, DollarSign, Clock,
  Sparkles, UtensilsCrossed, Bed, Plane, ShoppingBag,
  Activity, MoreHorizontal
} from 'lucide-react';
import { format, differenceInDays, parseISO, isSameDay, addDays } from 'date-fns';

export default function TripTimelinePage() {
  const params = useParams();
  const tripId = params?.id as string;
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');

  useEffect(() => {
    logger.componentMount('TripTimelinePage', { tripId });
    return () => logger.componentUnmount('TripTimelinePage');
  }, [tripId]);

  const { data: timeline, isLoading } = useQuery({
    queryKey: ['timeline', tripId],
    queryFn: () => tripService.getTripTimeline(tripId),
    enabled: !!tripId,
  });

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'food': return <UtensilsCrossed className="w-4 h-4" />;
      case 'accommodation': return <Bed className="w-4 h-4" />;
      case 'transportation': return <Plane className="w-4 h-4" />;
      case 'shopping': return <ShoppingBag className="w-4 h-4" />;
      case 'activities': return <Activity className="w-4 h-4" />;
      default: return <MoreHorizontal className="w-4 h-4" />;
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'food': return 'text-orange-400 bg-orange-400/10 border-orange-400/20';
      case 'accommodation': return 'text-purple-400 bg-purple-400/10 border-purple-400/20';
      case 'transportation': return 'text-blue-400 bg-blue-400/10 border-blue-400/20';
      case 'shopping': return 'text-pink-400 bg-pink-400/10 border-pink-400/20';
      case 'activities': return 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20';
      default: return 'text-neutral-500 bg-neutral-400/10 border-neutral-400/20';
    }
  };

  const getTripDays = () => {
    if (!timeline?.start_date || !timeline?.end_date) return [];
    
    const start = parseISO(timeline.start_date);
    const end = parseISO(timeline.end_date);
    const days = differenceInDays(end, start) + 1;
    
    return Array.from({ length: days }, (_, i) => addDays(start, i));
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-neutral-900 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!timeline) {
    return (
      <div className="min-h-screen bg-neutral-900 text-neutral-900 flex items-center justify-center">
        <div className="text-center">
          <p className="text-neutral-500">Timeline not available</p>
        </div>
      </div>
    );
  }

  const tripDays = getTripDays();
  const today = new Date();
  const startDate = timeline.start_date ? parseISO(timeline.start_date) : null;
  const daysUntilTrip = startDate ? differenceInDays(startDate, today) : null;

  return (
    <div className="min-h-screen bg-neutral-900 text-neutral-900">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">

        {/* ── Header ──────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href={`/trips/${tripId}`}
              className="w-9 h-9 rounded-xl bg-white border border-neutral-100 flex items-center justify-center hover:bg-white transition-colors flex-shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-neutral-500" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-neutral-500" />
                <h1 className="text-xl font-semibold">Trip Timeline</h1>
              </div>
              <p className="text-sm text-neutral-500">{timeline.trip_name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewMode('list')}
              className={`px-4 py-2 rounded-lg transition-colors text-sm font-medium ${
                viewMode === 'list'
                  ? 'bg-white text-neutral-900 border border-neutral-200'
                  : 'bg-white text-neutral-500 hover:bg-white'
              }`}
            >
              List View
            </button>
            <button
              onClick={() => setViewMode('calendar')}
              className={`px-4 py-2 rounded-lg transition-colors text-sm font-medium ${
                viewMode === 'calendar'
                  ? 'bg-white text-neutral-900 border border-neutral-200'
                  : 'bg-white text-neutral-500 hover:bg-white'
              }`}
            >
              Calendar View
            </button>
          </div>
        </div>

        {/* ── Countdown ───────────────────────────────────────────────────── */}
        {daysUntilTrip !== null && daysUntilTrip > 0 && (
          <div className="bg-gradient-to-r from-blue-500/10 to-purple-500/10 border border-blue-500/20 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-neutral-500 mb-1">Trip starts in</p>
                <p className="text-3xl font-bold text-neutral-900">{daysUntilTrip} days</p>
              </div>
              <Clock className="w-12 h-12 text-blue-400" />
            </div>
          </div>
        )}

        {/* ── List View ───────────────────────────────────────────────────── */}
        {viewMode === 'list' && (
          <div className="space-y-4">
            {timeline.timeline.length === 0 ? (
              <div className="bg-white border border-neutral-100 rounded-2xl p-12 text-center">
                <Calendar className="w-12 h-12 text-neutral-600 mx-auto mb-4" />
                <p className="text-neutral-500 mb-2">No activities or expenses yet</p>
                <p className="text-sm text-neutral-600">Start planning your trip to see the timeline</p>
              </div>
            ) : (
              timeline.timeline.map((day: any, index: number) => (
                <div
                  key={day.date}
                  className="bg-white border border-neutral-100 rounded-2xl p-6 space-y-4"
                >
                  {/* Day Header */}
                  <div className="flex items-center justify-between pb-4 border-b border-neutral-100">
                    <div>
                      <div className="flex items-center gap-2">
                        {day.day_number && (
                          <span className="px-2 py-1 bg-white rounded-lg text-xs font-medium">
                            Day {day.day_number}
                          </span>
                        )}
                        <h3 className="text-lg font-semibold">
                          {format(parseISO(day.date), 'EEEE, MMMM d, yyyy')}
                        </h3>
                      </div>
                    </div>
                    {day.total_cost > 0 && (
                      <div className="flex items-center gap-1.5 text-emerald-400">
                        <DollarSign className="w-4 h-4" />
                        <span className="font-semibold">{formatCurrency(day.total_cost, timeline.currency || 'USD')}</span>
                      </div>
                    )}
                  </div>

                  {/* Activities */}
                  {day.activities.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-neutral-500 uppercase tracking-wide">Activities</p>
                      {day.activities.map((activity: any, actIndex: number) => (
                        <div
                          key={actIndex}
                          className="flex items-start gap-3 p-3 bg-white/50 rounded-lg"
                        >
                          <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center flex-shrink-0">
                            <Sparkles className="w-4 h-4 text-blue-400" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-neutral-900">{activity.activity || activity.title}</p>
                            {activity.time && (
                              <p className="text-xs text-neutral-500 mt-0.5">{activity.time}</p>
                            )}
                            {activity.location && (
                              <div className="flex items-center gap-1 mt-1">
                                <MapPin className="w-3 h-3 text-neutral-600" />
                                <p className="text-xs text-neutral-600">{activity.location}</p>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Expenses */}
                  {day.expenses.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-neutral-500 uppercase tracking-wide">Expenses</p>
                      {day.expenses.map((expense: any) => (
                        <div
                          key={expense.id}
                          className="flex items-center justify-between p-3 bg-white/50 rounded-lg"
                        >
                          <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${getCategoryColor(expense.category)}`}>
                              {getCategoryIcon(expense.category)}
                            </div>
                            <div>
                              <p className="text-sm font-medium text-neutral-900">{expense.title}</p>
                              {expense.location && (
                                <p className="text-xs text-neutral-600">{expense.location}</p>
                              )}
                            </div>
                          </div>
                          <p className="text-sm font-semibold text-neutral-900">
                            {formatCurrency(expense.amount, expense.currency)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* ── Calendar View ────────────────────────────────────────────────── */}
        {viewMode === 'calendar' && (
          <div className="bg-white border border-neutral-100 rounded-2xl p-6">
            <div className="grid grid-cols-7 gap-2">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                <div key={day} className="text-center py-2">
                  <p className="text-xs font-medium text-neutral-500 uppercase">{day}</p>
                </div>
              ))}
              
              {/* Fill empty cells before trip start */}
              {tripDays.length > 0 && Array.from({ length: tripDays[0].getDay() }, (_, i) => (
                <div key={`empty-${i}`} className="aspect-square" />
              ))}
              
              {/* Trip days */}
              {tripDays.map((day, index) => {
                const dayData = timeline.timeline.find((d: any) => 
                  isSameDay(parseISO(d.date), day)
                );
                const hasActivities = dayData && dayData.activities.length > 0;
                const hasExpenses = dayData && dayData.expenses.length > 0;
                const isToday = isSameDay(day, today);
                
                return (
                  <div
                    key={index}
                    className={`aspect-square border rounded-lg p-2 transition-colors ${
                      isToday
                        ? 'border-white bg-white/5'
                        : 'border-neutral-100 hover:border-neutral-200'
                    }`}
                  >
                    <div className="text-center mb-1">
                      <p className={`text-sm font-medium ${isToday ? 'text-neutral-900' : 'text-neutral-500'}`}>
                        {format(day, 'd')}
                      </p>
                    </div>
                    <div className="space-y-1">
                      {hasActivities && (
                        <div className="flex items-center gap-1">
                          <div className="w-1.5 h-1.5 rounded-full bg-blue-400" />
                          <p className="text-xs text-neutral-600">{dayData.activities.length}</p>
                        </div>
                      )}
                      {hasExpenses && (
                        <div className="flex items-center gap-1">
                          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          <p className="text-xs text-neutral-600">{formatCurrency(dayData.total_cost, timeline.currency || 'USD')}</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            
            {/* Legend */}
            <div className="flex items-center gap-6 mt-6 pt-6 border-t border-neutral-100">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-blue-400" />
                <p className="text-sm text-neutral-500">Activities</p>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-emerald-400" />
                <p className="text-sm text-neutral-500">Expenses</p>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
