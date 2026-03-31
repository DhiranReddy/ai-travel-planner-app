'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  itineraryService,
  type Itinerary,
  type ItineraryDay,
  type ItineraryRestaurant,
  type ItineraryAttraction,
  type ItineraryActivity,
} from '@/lib/itinerary-service';
import { tripService } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { questionnaireService } from '@/lib/questionnaire-service';
import { participantService } from '@/lib/participant-service';
import { formatCurrency } from '@/lib/currency';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import {
  ArrowLeft, Sparkles, Calendar, Clock, MapPin, Loader2, Trash2,
  Landmark, Star, ChevronDown, ChevronUp, Lightbulb, ExternalLink,
  DollarSign, Utensils, UtensilsCrossed, Coffee,
  CheckCircle2, AlertTriangle, Users, ClipboardList, Download, List, GripVertical, Save,
} from 'lucide-react';
import { format } from 'date-fns';
import { exportItineraryPDF } from '@/lib/export-pdf';
import CalendarView from '@/components/CalendarView';

// ── Timeline helpers ───────────────────────────────────────────────────────────
type TLItem =
  | {
      uid: string;
      kind: 'activity';
      section: 'activities';
      time: string;
      startMinutes: number;
      durationMinutes: number;
      itemIndex: number;
      dayNumber: number;
      data: ItineraryActivity;
    }
  | {
      uid: string;
      kind: 'restaurant';
      section: 'restaurants';
      time: string;
      startMinutes: number;
      durationMinutes: number;
      itemIndex: number;
      dayNumber: number;
      data: ItineraryRestaurant;
    }
  | {
      uid: string;
      kind: 'attraction';
      section: 'attractions';
      time: string;
      startMinutes: number;
      durationMinutes: number;
      itemIndex: number;
      dayNumber: number;
      data: ItineraryAttraction;
    };

const MEAL_TIMES: Record<string, string> = {
  Breakfast: '08:00',
  Lunch:     '12:30',
  Dinner:    '19:00',
};
const BEST_TIME_MAP: Record<string, string> = {
  Morning:   '09:30',
  Afternoon: '14:00',
  Evening:   '18:00',
};

function timeToMinutes(timeText: string): number {
  const [h, m] = timeText.split(':').map((v) => Number(v));
  if (Number.isNaN(h) || Number.isNaN(m)) return 600;
  return Math.max(0, Math.min(23, h)) * 60 + Math.max(0, Math.min(59, m));
}

function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1439, totalMinutes));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function parseDurationMinutes(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const lower = raw.toLowerCase();
  const hour = lower.match(/(\d+(?:\.\d+)?)\s*(h|hr|hour)/);
  const minute = lower.match(/(\d+)\s*(m|min|minute)/);
  const hoursPart = hour ? Math.round(Number(hour[1]) * 60) : 0;
  const minutesPart = minute ? Number(minute[1]) : 0;
  return hoursPart + minutesPart > 0 ? hoursPart + minutesPart : fallback;
}

function itemDisplayLabel(item: TLItem): string {
  if (item.kind === 'activity') return item.data.activity;
  return item.data.name;
}

function autoResolveScheduleOverlaps(schedule: ItineraryDay[]): ItineraryDay[] {
  const cloned = structuredClone(schedule) as ItineraryDay[];

  for (const day of cloned) {
    const timeline = buildTimeline(day).sort((a, b) => a.startMinutes - b.startMinutes);
    let runningEnd = -1;

    for (const item of timeline) {
      const currentEnd = item.startMinutes + item.durationMinutes;
      if (item.startMinutes < runningEnd && item.section === 'activities') {
        const nextStart = Math.min(runningEnd, 23 * 60 + 45);
        if (day.activities?.[item.itemIndex]) {
          day.activities[item.itemIndex].time = minutesToTime(nextStart);
          item.startMinutes = nextStart;
        }
      }
      runningEnd = Math.max(runningEnd, item.startMinutes + item.durationMinutes, currentEnd);
    }
  }

  return cloned;
}

function buildTimeline(day: ItineraryDay): TLItem[] {
  const items: TLItem[] = [];
  (day.activities ?? []).forEach((a, idx) => {
    const time = a.time || '10:00';
    items.push({
      uid: `d${day.day}-activities-${idx}`,
      kind: 'activity',
      section: 'activities',
      time,
      startMinutes: timeToMinutes(time),
      durationMinutes: parseDurationMinutes((a as any).duration, 90),
      itemIndex: idx,
      dayNumber: day.day,
      data: a,
    });
  });
  (day.restaurants ?? []).forEach((r, idx) => {
    const time = MEAL_TIMES[r.meal] ?? '12:00';
    items.push({
      uid: `d${day.day}-restaurants-${idx}`,
      kind: 'restaurant',
      section: 'restaurants',
      time,
      startMinutes: timeToMinutes(time),
      durationMinutes: parseDurationMinutes((r as any).duration, 75),
      itemIndex: idx,
      dayNumber: day.day,
      data: r,
    });
  });
  (day.attractions ?? []).forEach((a, idx) => {
    const time = BEST_TIME_MAP[a.best_time ?? ''] ?? '10:00';
    items.push({
      uid: `d${day.day}-attractions-${idx}`,
      kind: 'attraction',
      section: 'attractions',
      time,
      startMinutes: timeToMinutes(time),
      durationMinutes: parseDurationMinutes(a.duration, 120),
      itemIndex: idx,
      dayNumber: day.day,
      data: a,
    });
  });
  return items.sort((a, b) => a.startMinutes - b.startMinutes);
}

function mapsUrl(q: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

function MealIcon({ meal }: { meal: string }) {
  if (meal === 'Breakfast') return <Coffee  className="w-3.5 h-3.5 text-amber-400" />;
  if (meal === 'Dinner')    return <UtensilsCrossed className="w-3.5 h-3.5 text-amber-400" />;
  return <Utensils className="w-3.5 h-3.5 text-amber-400" />;
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function TripItineraryPage() {
  const params       = useParams();
  const queryClient  = useQueryClient();
  const tripId       = params?.id as string;

  useEffect(() => {
    logger.componentMount('TripItineraryPage', { tripId });
    // Force complete cache clear for questionnaire-related queries
    queryClient.invalidateQueries({ queryKey: ['questionnaires'] });
    queryClient.invalidateQueries({ queryKey: ['questionnaire-responses'] });
    return () => logger.componentUnmount('TripItineraryPage');
  }, [tripId, queryClient]);

  const { data: trip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn:  () => tripService.getTrip(tripId),
    enabled:  !!tripId,
  });
  const displayCurrency = authService.getStoredUser()?.currency_preference || 'USD';

  const { data: itineraries = [], isLoading } = useQuery({
    queryKey: ['itineraries', tripId],
    queryFn:  () => itineraryService.getTripItineraries(tripId),
    enabled:  !!tripId,
  });

  const sorted = useMemo(() => [...itineraries].sort((a, b) => b.version - a.version), [itineraries]);
  const [selectedId,   setSelectedId]   = useState<string | null>(null);
  const [expandedDays, setExpandedDays] = useState<Record<number, boolean>>({ 1: true });
  const [isSolo, setIsSolo] = useState(false);
  const [showFeedback, setShowFeedback]   = useState(false);
  const [feedbackText, setFeedbackText]   = useState('');
  const [optType, setOptType]             = useState('general');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [editableSchedule, setEditableSchedule] = useState<ItineraryDay[]>([]);
  const [initialScheduleJson, setInitialScheduleJson] = useState('[]');
  const [draggingItem, setDraggingItem] = useState<TLItem | null>(null);
  const [persistedWarnings, setPersistedWarnings] = useState<string[]>([]);

  useEffect(() => {
    if (tripId) setIsSolo(!!localStorage.getItem(`solo_${tripId}`));
  }, [tripId]);

  const toggleSolo = (val: boolean) => {
    setIsSolo(val);
    if (val) localStorage.setItem(`solo_${tripId}`, '1');
    else localStorage.removeItem(`solo_${tripId}`);
  };

  // Pre-flight: questionnaire + participants
  const { data: questionnaires = [] } = useQuery({
    queryKey: ['questionnaires', tripId],
    queryFn:  () => questionnaireService.getTripQuestionnaires(tripId),
    enabled:  !!tripId,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });
  
  logger.debug('Loaded questionnaires', {
    component: 'TripItineraryPage',
    action: 'QUESTIONNAIRES_LOADED',
    tripId,
    count: questionnaires.length,
  });
  
  const firstQ = questionnaires[0] ?? null;
  
  logger.debug('Selected questionnaire', {
    component: 'TripItineraryPage',
    action: 'QUESTIONNAIRE_SELECTED',
    questionnaireId: firstQ?.id,
    embeddedResponses: firstQ?.responses?.length || 0,
  });
  
  // Use embedded responses from the questionnaire instead of a separate query
  const qResponses = firstQ?.responses || [];
  
  logger.debug('Using embedded responses', {
    component: 'TripItineraryPage',
    action: 'EMBEDDED_RESPONSES',
    questionnaireId: firstQ?.id,
    responseCount: qResponses.length,
  });
  const { data: participants = [] } = useQuery({
    queryKey: ['participants', tripId],
    queryFn:  () => participantService.getTripParticipants(tripId),
    enabled:  !!tripId,
  });

  const questionnaireCompleted = qResponses.length > 0;
  const membersReady = isSolo || participants.length > 0;

  console.log('🔍 [DEBUG] Questionnaire Status:', {
    hasQuestionnaire: !!firstQ,
    questionnaireId: firstQ?.id,
    responseCount: qResponses.length,
    isCompleted: questionnaireCompleted,
    responses: qResponses
  });

  const activeItinerary = sorted.find((it) => it.id === selectedId) ?? sorted[0] ?? null;
  useEffect(() => {
    const schedule = activeItinerary?.daily_schedule ?? [];
    setEditableSchedule(schedule);
    setInitialScheduleJson(JSON.stringify(schedule));
    setPersistedWarnings([]);
  }, [activeItinerary?.id]);

  const toggleDay = (n: number) => setExpandedDays((prev) => ({ ...prev, [n]: !prev[n] }));
  const scheduleDirty = useMemo(
    () => JSON.stringify(editableSchedule) !== initialScheduleJson,
    [editableSchedule, initialScheduleJson]
  );

  const liveOverlapWarnings = useMemo(() => {
    const warnings: string[] = [];
    for (const day of editableSchedule) {
      // Only check activity→activity conflicts.
      // Restaurants and attractions don't carry explicit scheduled times —
      // they use fixed meal slots or "Morning/Afternoon/Evening" hints, so
      // mixing them in produces mostly false positive warnings.
      const timeline = buildTimeline(day).filter((item) => item.kind === 'activity');
      for (let i = 1; i < timeline.length; i += 1) {
        const prev = timeline[i - 1];
        const curr = timeline[i];
        if (curr.startMinutes < prev.startMinutes + prev.durationMinutes) {
          warnings.push(`Day ${day.day}: ${itemDisplayLabel(curr)} overlaps with ${itemDisplayLabel(prev)}`);
        }
      }
    }
    return warnings;
  }, [editableSchedule]);

  const moveItemToDay = (item: TLItem, targetDayNumber: number) => {
    if (item.dayNumber === targetDayNumber) return;

    setEditableSchedule((previous) => {
      const cloned = structuredClone(previous) as ItineraryDay[];
      const sourceIdx = cloned.findIndex((d) => d.day === item.dayNumber);
      const targetIdx = cloned.findIndex((d) => d.day === targetDayNumber);
      if (sourceIdx < 0 || targetIdx < 0) return previous;

      const sourceDay: any = cloned[sourceIdx];
      const targetDay: any = cloned[targetIdx];
      const sourceList: any[] = Array.isArray(sourceDay[item.section]) ? sourceDay[item.section] : [];
      if (item.itemIndex >= sourceList.length) return previous;

      const [moved] = sourceList.splice(item.itemIndex, 1);
      sourceDay[item.section] = sourceList;

      if (item.section === 'activities') {
        moved.time = minutesToTime(item.startMinutes);
      }

      const targetList: any[] = Array.isArray(targetDay[item.section]) ? targetDay[item.section] : [];
      targetList.push(moved);
      targetDay[item.section] = targetList;

      return cloned;
    });
  };

  const calendarDraggableItems = useMemo(() => {
    const allItems = editableSchedule.flatMap((day) => buildTimeline(day));
    return allItems.sort((a, b) => {
      if (a.dayNumber !== b.dayNumber) return a.dayNumber - b.dayNumber;
      return a.startMinutes - b.startMinutes;
    });
  }, [editableSchedule]);

  // Handle calendar day click - expand that day and scroll to it
  const handleCalendarDayClick = (date: Date, dayData?: ItineraryDay) => {
    if (dayData) {
      // Switch to list view
      setViewMode('list');
      // Expand the day
      setExpandedDays((prev) => ({ ...prev, [dayData.day]: true }));
      // Scroll to the day after a brief delay to allow render
      setTimeout(() => {
        const element = document.getElementById(`day-${dayData.day}`);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 100);
    }
  };

  const generateMutation = useMutation({
    mutationFn: () => itineraryService.generateItinerary(tripId),
    onSuccess: () => {
      toast.success('Generating itinerary… this may take up to a minute.');
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] }), 8000);
    },
    onError: (error: any) => toast.error(error.response?.data?.detail || error.message || 'Failed to generate itinerary'),
  });

  const refineMutation = useMutation({
    mutationFn: () => itineraryService.optimizeItinerary(activeItinerary!.id, feedbackText, optType),
    onSuccess: () => {
      toast.success('Refining itinerary… this may take up to a minute.');
      setShowFeedback(false);
      setFeedbackText('');
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] }), 8000);
    },
    onError: (error: any) => toast.error(error.response?.data?.detail || error.message || 'Failed to refine itinerary'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => itineraryService.deleteItinerary(id),
    onSuccess: () => {
      setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] });
      toast.success('Itinerary deleted');
    },
    onError: (error: any) => toast.error(error.response?.data?.detail || 'Failed to delete itinerary'),
  });

  const saveScheduleMutation = useMutation({
    mutationFn: async () => {
      if (!activeItinerary) throw new Error('No active itinerary');
      return itineraryService.updateItinerarySchedule(activeItinerary.id, editableSchedule);
    },
    onSuccess: (result) => {
      const savedSchedule = result.itinerary.daily_schedule ?? [];
      setEditableSchedule(savedSchedule);
      setInitialScheduleJson(JSON.stringify(savedSchedule));
      setPersistedWarnings(result.overlap_warnings ?? []);
      queryClient.setQueryData<Itinerary[]>(['itineraries', tripId], (previous) => {
        if (!previous) return previous;
        return previous.map((it) => (it.id === result.itinerary.id ? result.itinerary : it));
      });

      if ((result.overlap_warnings ?? []).length > 0) {
        toast.warning('Saved with overlap warnings. Review the timeline banner.');
      } else {
        toast.success('Timeline saved');
      }
    },
    onError: (error: any) => toast.error(error.response?.data?.detail || error.message || 'Failed to save timeline'),
  });

  // ── Timeline item renderer ─────────────────────────────────────────────────
  const renderItem = (item: TLItem, idx: number, total: number) => {
    const isLast   = idx === total - 1;
    const dotColor =
      item.kind === 'restaurant' ? 'bg-amber-500' :
      item.kind === 'attraction' ? 'bg-blue-500'  : 'bg-neutral-600';

    return (
      <div
        key={item.uid}
        className="flex gap-3"
        draggable
        onDragStart={() => setDraggingItem(item)}
        onDragEnd={() => setDraggingItem(null)}
      >
        {/* Spine */}
        <div className="flex flex-col items-center flex-shrink-0 w-5 pt-1">
          <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${dotColor}`} />
          {!isLast && <div className="w-px flex-1 bg-neutral-800 mt-1" />}
        </div>

        {/* Card */}
        <div className={`flex-1 min-w-0 ${isLast ? 'pb-2' : 'pb-5'}`}>
          <div className="flex items-center gap-1 text-[10px] text-neutral-600 mb-1">
            <GripVertical className="w-3 h-3" />
            Drag to another day
          </div>

          {/* ── Activity ── */}
          {item.kind === 'activity' && (
            <div className="rounded-xl p-4 border border-neutral-800 bg-neutral-800/40 hover:bg-neutral-800/70 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-neutral-500 mb-1 flex items-center gap-1.5">
                    <Clock className="w-3 h-3" />{item.time}
                  </p>
                  <p className="text-sm font-semibold text-white leading-snug">{item.data.activity}</p>
                  {item.data.notes && (
                    <p className="text-xs text-neutral-400 mt-1 leading-relaxed">{item.data.notes}</p>
                  )}
                  {item.data.location && (
                    <a href={mapsUrl(item.data.location)} target="_blank" rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-300 mt-1.5 transition-colors group">
                      <MapPin className="w-3 h-3 flex-shrink-0" />
                      {item.data.location}
                      <ExternalLink className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </a>
                  )}
                </div>
                {item.data.cost && (
                  <span className="text-xs font-medium text-neutral-400 flex-shrink-0 bg-neutral-700/60 px-2 py-0.5 rounded-lg whitespace-nowrap">
                    {item.data.cost}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* ── Restaurant ── */}
          {item.kind === 'restaurant' && (
            <div className="rounded-xl p-4 border border-amber-900/40 bg-amber-950/20 hover:bg-amber-950/30 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1.5">
                    <MealIcon meal={item.data.meal} />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                      {item.data.meal}
                    </span>
                    {item.data.cuisine && (
                      <span className="text-[10px] text-neutral-500">· {item.data.cuisine}</span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-white leading-snug">{item.data.name}</p>
                  {item.data.specialty && (
                    <p className="text-xs text-amber-400/80 mt-1 flex items-center gap-1">
                      <Star className="w-3 h-3 flex-shrink-0" />
                      {item.data.specialty}
                    </p>
                  )}
                  {item.data.address && (
                    <a href={mapsUrl(`${item.data.name} ${item.data.address}`)} target="_blank" rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-300 mt-1.5 transition-colors group">
                      <MapPin className="w-3 h-3 flex-shrink-0" />
                      {item.data.address}
                      <ExternalLink className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </a>
                  )}
                  {item.data.tip && (
                    <p className="text-xs text-neutral-500 mt-1.5 italic leading-relaxed">{item.data.tip}</p>
                  )}
                </div>
                {item.data.cost && (
                  <span className="text-xs font-semibold text-amber-400 flex-shrink-0 bg-amber-900/30 px-2 py-0.5 rounded-lg whitespace-nowrap">
                    {item.data.cost}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* ── Attraction ── */}
          {item.kind === 'attraction' && (
            <div className="rounded-xl p-4 border border-blue-900/40 bg-blue-950/20 hover:bg-blue-950/30 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1.5">
                    <Landmark className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
                    <span className="text-xs font-semibold text-blue-400">Attraction</span>
                    {item.data.best_time && (
                      <span className="text-[10px] text-neutral-500">· Best in {item.data.best_time}</span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-white leading-snug">{item.data.name}</p>
                  {item.data.duration && (
                    <p className="text-xs text-neutral-400 mt-1 flex items-center gap-1">
                      <Clock className="w-3 h-3 flex-shrink-0" />{item.data.duration}
                    </p>
                  )}
                  {item.data.address && (
                    <a href={mapsUrl(`${item.data.name} ${item.data.address}`)} target="_blank" rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-300 mt-1.5 transition-colors group">
                      <MapPin className="w-3 h-3 flex-shrink-0" />
                      {item.data.address}
                      <ExternalLink className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </a>
                  )}
                  {item.data.tip && (
                    <p className="text-xs text-neutral-500 mt-1.5 italic leading-relaxed">{item.data.tip}</p>
                  )}
                </div>
                {item.data.cost && (
                  <span className="text-xs font-semibold text-blue-400 flex-shrink-0 bg-blue-900/30 px-2 py-0.5 rounded-lg whitespace-nowrap">
                    {item.data.cost}
                  </span>
                )}
              </div>
            </div>
          )}

        </div>
      </div>
    );
  };

  // ── Itinerary renderer ─────────────────────────────────────────────────────
  const renderItinerary = (itinerary: Itinerary) => {
    const days = editableSchedule ?? itinerary.daily_schedule ?? [];
    const cost = itinerary.estimated_cost;
    const tips = itinerary.travelTips ?? [];

    // Calendar view
    if (viewMode === 'calendar' && trip) {
      return (
        <div className="space-y-4">
          <CalendarView
            dailySchedule={days}
            tripStartDate={trip.start_date}
            tripEndDate={trip.end_date}
            onDayClick={handleCalendarDayClick}
            onDayDrop={(date, dayData) => {
              if (!draggingItem) return;

              const targetDayNumber = dayData?.day ?? days.find((day) => {
                if (!day.date) return false;
                return format(new Date(day.date), 'yyyy-MM-dd') === format(date, 'yyyy-MM-dd');
              })?.day;

              if (!targetDayNumber) {
                toast.warning('No itinerary day matches this calendar date.');
                return;
              }

              moveItemToDay(draggingItem, targetDayNumber);
              setDraggingItem(null);
              toast.success(`Moved to Day ${targetDayNumber}`);
            }}
          />

          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <p className="text-sm font-semibold text-white">Drag to Calendar</p>
              <p className="text-[11px] text-neutral-500">Drag any item and drop on a trip date above</p>
            </div>
            {calendarDraggableItems.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {calendarDraggableItems.map((item) => (
                  <div
                    key={`calendar-drag-${item.uid}`}
                    draggable
                    onDragStart={() => setDraggingItem(item)}
                    onDragEnd={() => setDraggingItem(null)}
                    className="flex items-center justify-between gap-2 rounded-xl border border-neutral-800 bg-neutral-800/40 px-3 py-2 cursor-grab active:cursor-grabbing"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-neutral-400">Day {item.dayNumber} · {item.time}</p>
                      <p className="text-sm text-white truncate">{itemDisplayLabel(item)}</p>
                    </div>
                    <GripVertical className="w-4 h-4 text-neutral-600 flex-shrink-0" />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-neutral-600">No scheduled items available to move yet.</p>
            )}
          </div>
          
          {/* Budget summary below calendar */}
          {cost && Object.keys(cost).length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(['accommodation', 'food', 'activities', 'transportation'] as const).map((key) =>
                cost[key] != null ? (
                  <div key={key} className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4">
                    <p className="text-xs text-neutral-500 capitalize mb-1 flex items-center gap-1.5">
                      <DollarSign className="w-3 h-3" />{key}
                    </p>
                    <p className="text-base font-semibold text-white">{formatCurrency(Number(cost[key]), displayCurrency)}</p>
                  </div>
                ) : null
              )}
            </div>
          )}

          {/* Travel tips below calendar */}
          {tips.length > 0 && (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <Lightbulb className="w-4 h-4 text-yellow-500" />
                <p className="text-sm font-semibold text-white">Travel Tips</p>
              </div>
              <ul className="space-y-3">
                {tips.map((tip, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-neutral-800 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-[10px] font-bold text-neutral-400">{i + 1}</span>
                    </span>
                    <p className="text-xs text-neutral-400 leading-relaxed">{tip}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      );
    }

    // List view (default)
    return (
      <div className="space-y-4">

        {(liveOverlapWarnings.length > 0 || persistedWarnings.length > 0) && (
          <div className="bg-amber-950/25 border border-amber-800/40 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <p className="text-sm font-semibold text-amber-300">Timeline overlap warnings</p>
              </div>
              {liveOverlapWarnings.length > 0 && (
                <button
                  onClick={() => {
                    setEditableSchedule((prev) => autoResolveScheduleOverlaps(prev));
                    toast.success('Adjusted activity times to reduce overlaps');
                  }}
                  className="text-xs border border-amber-700/60 text-amber-200 hover:bg-amber-900/30 px-2.5 py-1 rounded-lg transition-colors"
                >
                  Auto resolve
                </button>
              )}
            </div>
            {(liveOverlapWarnings.length > 0 ? liveOverlapWarnings : persistedWarnings).map((warning, index) => (
              <p key={`${warning}-${index}`} className="text-xs text-amber-200/90">• {warning}</p>
            ))}
          </div>
        )}

        {/* Budget summary */}
        {cost && Object.keys(cost).length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(['accommodation', 'food', 'activities', 'transportation'] as const).map((key) =>
              cost[key] != null ? (
                <div key={key} className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4">
                  <p className="text-xs text-neutral-500 capitalize mb-1 flex items-center gap-1.5">
                    <DollarSign className="w-3 h-3" />{key}
                  </p>
                  <p className="text-base font-semibold text-white">{formatCurrency(Number(cost[key]), displayCurrency)}</p>
                </div>
              ) : null
            )}
          </div>
        )}

        {/* Day cards */}
        {days.map((day) => {
          const timeline  = buildTimeline(day);
          const isOpen    = expandedDays[day.day] ?? false;
          const mealCount = (day.restaurants ?? []).length;
          const attrCount = (day.attractions ?? []).length;
          const actCount  = (day.activities  ?? []).length;

          return (
            <div key={day.day} id={`day-${day.day}`} className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">

              {/* Clickable day header */}
              <button onClick={() => toggleDay(day.day)}
                className="w-full flex items-center gap-4 px-5 py-4 hover:bg-neutral-800/50 transition-colors text-left">
                <div className="w-9 h-9 rounded-xl bg-neutral-800 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-bold text-white">{day.day}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-white">
                      {day.date ? format(new Date(day.date), 'EEE, MMM d') : `Day ${day.day}`}
                    </p>
                    {day.theme && (
                      <span className="text-xs text-neutral-500 truncate">— {day.theme}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                    {actCount  > 0 && <span className="text-[10px] text-neutral-600">{actCount} activit{actCount !== 1 ? 'ies' : 'y'}</span>}
                    {mealCount > 0 && <span className="text-[10px] text-amber-700">{mealCount} meal{mealCount !== 1 ? 's' : ''}</span>}
                    {attrCount > 0 && <span className="text-[10px] text-blue-700">{attrCount} attraction{attrCount !== 1 ? 's' : ''}</span>}
                    {day.estimatedBudget != null && <span className="text-[10px] text-neutral-600">~${day.estimatedBudget}</span>}
                  </div>
                </div>
                {isOpen
                  ? <ChevronUp   className="w-4 h-4 text-neutral-600 flex-shrink-0" />
                  : <ChevronDown className="w-4 h-4 text-neutral-600 flex-shrink-0" />}
              </button>

              {/* Timeline body */}
              {isOpen && (
                <div
                  className={`px-5 pt-4 border-t border-neutral-800 ${draggingItem ? 'bg-neutral-800/20' : ''}`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (draggingItem) {
                      moveItemToDay(draggingItem, day.day);
                    }
                    setDraggingItem(null);
                  }}
                >
                  {draggingItem && draggingItem.dayNumber !== day.day && (
                    <p className="text-[11px] text-neutral-500 mb-3">Drop here to move this item to Day {day.day}</p>
                  )}
                  {timeline.length > 0
                    ? timeline.map((item, idx) => renderItem(item, idx, timeline.length))
                    : <p className="text-xs text-neutral-600 pb-4">No details for this day yet.</p>
                  }
                </div>
              )}
            </div>
          );
        })}

        {/* Travel tips */}
        {tips.length > 0 && (
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <Lightbulb className="w-4 h-4 text-yellow-500" />
              <p className="text-sm font-semibold text-white">Travel Tips</p>
            </div>
            <ul className="space-y-3">
              {tips.map((tip, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full bg-neutral-800 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <span className="text-[10px] font-bold text-neutral-400">{i + 1}</span>
                  </span>
                  <p className="text-xs text-neutral-400 leading-relaxed">{tip}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  };

  // ── Loading ────────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-neutral-800 border-t-white" />
      </div>
    );
  }

  // ── Page ───────────────────────────────────────────────────────────────────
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
        <div className="flex items-center gap-2">
          {activeItinerary && trip && (
            <>
              {viewMode === 'list' && (
                <button
                  onClick={() => saveScheduleMutation.mutate()}
                  disabled={!scheduleDirty || saveScheduleMutation.isPending}
                  className="inline-flex items-center gap-2 border border-emerald-700 text-emerald-300 hover:text-emerald-200 hover:bg-emerald-950/30 px-4 py-2.5 rounded-full text-sm font-medium transition-colors disabled:opacity-40"
                  title="Save timeline changes"
                >
                  {saveScheduleMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      Save Timeline
                    </>
                  )}
                </button>
              )}
              <button
                onClick={() => setViewMode(viewMode === 'list' ? 'calendar' : 'list')}
                className="inline-flex items-center gap-2 border border-neutral-700 text-neutral-300 hover:text-white hover:bg-neutral-800 px-4 py-2.5 rounded-full text-sm font-medium transition-colors"
                title={viewMode === 'list' ? 'Switch to calendar view' : 'Switch to list view'}
              >
                {viewMode === 'list' ? (
                  <>
                    <Calendar className="w-4 h-4" />
                    Calendar
                  </>
                ) : (
                  <>
                    <List className="w-4 h-4" />
                    List
                  </>
                )}
              </button>
              <button
                onClick={() => exportItineraryPDF(activeItinerary, trip)}
                className="inline-flex items-center gap-2 border border-neutral-700 text-neutral-300 hover:text-white hover:bg-neutral-800 px-4 py-2.5 rounded-full text-sm font-medium transition-colors"
                title="Export as PDF"
              >
                <Download className="w-4 h-4" />
                PDF
              </button>
            </>
          )}
          <button onClick={() => generateMutation.mutate()} disabled={generateMutation.isPending}
            className="inline-flex items-center gap-2 bg-white text-black px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors disabled:opacity-50">
            {generateMutation.isPending
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating…</>
              : <><Sparkles className="w-4 h-4" /> Generate with AI</>}
          </button>
        </div>
      </div>

      {/* Version picker + Refine button */}
      {sorted.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="relative">
              <select
                value={selectedId ?? sorted[0]?.id ?? ''}
                onChange={(e) => { setSelectedId(e.target.value); setExpandedDays({ 1: true }); }}
                className="appearance-none bg-neutral-900 border border-neutral-800 text-white text-sm rounded-xl pl-4 pr-9 py-2.5 cursor-pointer hover:border-neutral-700 focus:outline-none focus:border-neutral-600 transition-colors">
                {sorted.map((it) => (
                  <option key={it.id} value={it.id}>
                    Version {it.version} — {format(new Date(it.created_at), 'MMM d, yyyy')}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 pointer-events-none" />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowFeedback((v) => !v)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                  showFeedback
                    ? 'bg-neutral-800 border-neutral-600 text-white'
                    : 'border-neutral-700 text-neutral-400 hover:text-white hover:bg-neutral-800'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                Refine with AI
              </button>
              {activeItinerary && (
                <button onClick={() => deleteMutation.mutate(activeItinerary.id)} disabled={deleteMutation.isPending}
                  className="p-2.5 text-neutral-600 hover:text-red-400 hover:bg-neutral-800 rounded-xl transition-colors" title="Delete this version">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Feedback panel */}
          {showFeedback && (
            <div className="bg-neutral-900 border border-neutral-700 rounded-2xl p-5 space-y-4">
              <div>
                <p className="text-sm font-semibold text-white mb-1">What would you like to change?</p>
                <p className="text-xs text-neutral-500">Describe what you want adjusted — the AI will revise only those parts.</p>
              </div>

              {/* Preset chips */}
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'More budget-friendly', type: 'budget' },
                  { label: 'Slower pace', type: 'pace' },
                  { label: 'More active / outdoors', type: 'active' },
                  { label: 'Better restaurants', type: 'food' },
                  { label: 'Family friendly', type: 'family' },
                  { label: 'Avoid crowds', type: 'offbeat' },
                ].map(({ label, type }) => (
                  <button
                    key={type}
                    onClick={() => { setOptType(type); setFeedbackText((t) => t ? t : label); }}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      optType === type
                        ? 'bg-white text-black border-white'
                        : 'border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Free-text input */}
              <textarea
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="e.g. Day 2 is too packed, swap the evening restaurant for something by the water, and add a morning yoga class..."
                rows={3}
                className="w-full bg-neutral-800 border border-neutral-700 rounded-xl px-4 py-3 text-sm text-white placeholder-neutral-600 resize-none focus:outline-none focus:border-neutral-500 transition-colors"
              />

              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-neutral-600">A new version will be saved — original is kept.</p>
                <button
                  onClick={() => refineMutation.mutate()}
                  disabled={!feedbackText.trim() || refineMutation.isPending}
                  className="inline-flex items-center gap-2 bg-white text-black px-5 py-2.5 rounded-full text-sm font-semibold hover:bg-neutral-200 transition-colors disabled:opacity-40"
                >
                  {refineMutation.isPending
                    ? <><Loader2 className="w-4 h-4 animate-spin" /> Refining…</>
                    : <><Sparkles className="w-4 h-4" /> Apply feedback</>}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Content */}
      {activeItinerary ? renderItinerary(activeItinerary) : (
        <div className="space-y-4">

          {/* Pre-flight checklist */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6">
            <h3 className="text-base font-semibold text-white mb-1">Before you generate</h3>
            <p className="text-xs text-neutral-500 mb-5">Complete these steps for the best AI-personalised itinerary</p>

            <div className="space-y-3">

              {/* Step 1 — Questionnaire */}
              <div className={`flex items-center gap-4 p-4 rounded-xl border transition-colors ${
                questionnaireCompleted ? 'border-emerald-800/40 bg-emerald-950/20' : 'border-neutral-800 bg-neutral-800/30'
              }`}>
                <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center ${
                  questionnaireCompleted ? 'bg-emerald-500' : 'bg-neutral-700'
                }`}>
                  {questionnaireCompleted
                    ? <CheckCircle2 className="w-4 h-4 text-white" />
                    : <ClipboardList className="w-4 h-4 text-neutral-400" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white">Complete the questionnaire</p>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {questionnaireCompleted ? 'Preferences saved — AI will use them' : 'Tell the AI your travel preferences'}
                  </p>
                </div>
                {!questionnaireCompleted && (
                  <Link href={`/trips/${tripId}/questionnaires`}
                    className="flex-shrink-0 text-xs font-medium text-white bg-neutral-700 hover:bg-neutral-600 px-3 py-1.5 rounded-lg transition-colors">
                    Answer →
                  </Link>
                )}
              </div>

              {/* Step 2 — Members or Solo */}
              <div className={`flex items-center gap-4 p-4 rounded-xl border transition-colors ${
                membersReady ? 'border-emerald-800/40 bg-emerald-950/20' : 'border-neutral-800 bg-neutral-800/30'
              }`}>
                <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center ${
                  membersReady ? 'bg-emerald-500' : 'bg-neutral-700'
                }`}>
                  {membersReady
                    ? <CheckCircle2 className="w-4 h-4 text-white" />
                    : <Users className="w-4 h-4 text-neutral-400" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white">Add trip members or go solo</p>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {isSolo
                      ? 'Solo trip — itinerary tailored for one'
                      : participants.length > 0
                      ? `${participants.length} member${participants.length !== 1 ? 's' : ''} on this trip`
                      : 'Invite people or mark as a solo trip'}
                  </p>
                </div>
                {membersReady ? (
                  isSolo && (
                    <button onClick={() => toggleSolo(false)}
                      className="flex-shrink-0 text-xs text-neutral-500 hover:text-white transition-colors">
                      undo
                    </button>
                  )
                ) : (
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button onClick={() => toggleSolo(true)}
                      className="text-xs font-medium text-white bg-neutral-700 hover:bg-neutral-600 px-3 py-1.5 rounded-lg transition-colors">
                      Solo
                    </button>
                    <Link href={`/trips/${tripId}/participants`}
                      className="text-xs font-medium text-white bg-neutral-700 hover:bg-neutral-600 px-3 py-1.5 rounded-lg transition-colors">
                      Invite →
                    </Link>
                  </div>
                )}
              </div>
            </div>

            {/* Warning banner if steps incomplete */}
            {(!questionnaireCompleted || !membersReady) && (
              <div className="mt-4 p-3 rounded-xl bg-amber-950/30 border border-amber-800/30 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-amber-400/80 leading-relaxed">
                  {!questionnaireCompleted && !membersReady
                    ? 'Complete both steps above so the AI can personalise your itinerary. You can still generate without them.'
                    : !questionnaireCompleted
                    ? 'Answer the questionnaire so the AI knows your food, pace, and activity preferences.'
                    : 'Add members or mark as solo so the AI can tailor the group experience.'}
                </p>
              </div>
            )}

            {/* Generate button */}
            <button onClick={() => generateMutation.mutate()} disabled={generateMutation.isPending}
              className="w-full mt-5 inline-flex items-center justify-center gap-2 bg-white text-black px-6 py-3 rounded-full text-sm font-semibold hover:bg-neutral-200 transition-colors disabled:opacity-50">
              {generateMutation.isPending
                ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating…</>
                : <><Sparkles className="w-4 h-4" />
                    {(!questionnaireCompleted || !membersReady) ? 'Generate anyway' : 'Generate Itinerary with AI'}
                  </>}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
