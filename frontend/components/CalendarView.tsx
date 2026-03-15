'use client';

import React, { useState, useMemo } from 'react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isToday, isSameMonth } from 'date-fns';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, MapPin, Clock } from 'lucide-react';
import { ItineraryDay } from '@/lib/itinerary-service';

export interface CalendarViewProps {
  dailySchedule: ItineraryDay[];
  tripStartDate: string;
  tripEndDate: string;
  onDayClick?: (date: Date, dayData?: ItineraryDay) => void;
  onDayDrop?: (date: Date, dayData?: ItineraryDay) => void;
}

export default function CalendarView({
  dailySchedule,
  tripStartDate,
  tripEndDate,
  onDayClick,
  onDayDrop
}: CalendarViewProps) {
  const [currentMonth, setCurrentMonth] = useState(() => {
    try {
      const date = new Date(tripStartDate);
      return isNaN(date.getTime()) ? new Date() : date;
    } catch {
      return new Date();
    }
  });

  // Parse trip dates
  const tripStart = useMemo(() => {
    try {
      const date = new Date(tripStartDate);
      return isNaN(date.getTime()) ? new Date() : date;
    } catch {
      return new Date();
    }
  }, [tripStartDate]);

  const tripEnd = useMemo(() => {
    try {
      const date = new Date(tripEndDate);
      return isNaN(date.getTime()) ? new Date() : date;
    } catch {
      return new Date();
    }
  }, [tripEndDate]);

  // Get all days in current month
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

  // Map itinerary days to dates
  const itineraryMap = useMemo(() => {
    const map = new Map<string, ItineraryDay>();
    dailySchedule.forEach(day => {
      if (!day.date) return;
      try {
        const date = new Date(day.date);
        if (!isNaN(date.getTime())) {
          const dateKey = format(date, 'yyyy-MM-dd');
          map.set(dateKey, day);
        }
      } catch (e) {
        console.warn('Failed to parse date:', day.date, e);
      }
    });
    return map;
  }, [dailySchedule]);

  const handlePreviousMonth = () => {
    setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1));
  };

  const isTripDay = (date: Date) => {
    return date >= tripStart && date <= tripEnd;
  };

  const getDayData = (date: Date): ItineraryDay | undefined => {
    const dateKey = format(date, 'yyyy-MM-dd');
    return itineraryMap.get(dateKey);
  };

  const getDayOfWeekOffset = () => {
    const firstDay = daysInMonth[0];
    return firstDay.getDay();
  };

  return (
    <div className="w-full max-w-3xl mx-auto bg-neutral-900 rounded-2xl border border-neutral-800 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <CalendarIcon className="w-4 h-4 text-white" />
          <h3 className="text-base font-semibold text-white">
            {format(currentMonth, 'MMMM yyyy')}
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={handlePreviousMonth}
            className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white transition-colors"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleNextMonth}
            className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white transition-colors"
            aria-label="Next month"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-1.5">
        {/* Day Headers */}
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
          <div
            key={day}
            className="text-center text-[10px] font-medium text-neutral-500 pb-1.5"
          >
            {day}
          </div>
        ))}

        {/* Empty cells for offset */}
        {Array.from({ length: getDayOfWeekOffset() }).map((_, idx) => (
          <div key={`offset-${idx}`} className="aspect-square" />
        ))}

        {/* Calendar Days */}
        {daysInMonth.map(date => {
          const dayData = getDayData(date);
          const isTrip = isTripDay(date);
          const hasItinerary = !!dayData;
          const isCurrentDay = isToday(date);
          const isCurrentMonth = isSameMonth(date, currentMonth);

          return (
            <button
              key={date.toISOString()}
              onClick={() => onDayClick?.(date, dayData)}
              onDragOver={(event) => {
                if (!isTrip || !onDayDrop) return;
                event.preventDefault();
              }}
              onDrop={() => {
                if (!isTrip || !onDayDrop) return;
                onDayDrop(date, dayData);
              }}
              disabled={!isTrip}
              className={`
                aspect-square p-1.5 rounded-lg border transition-all relative
                ${!isCurrentMonth ? 'opacity-40' : ''}
                ${isTrip 
                  ? 'border-blue-600/40 bg-blue-950/20 hover:bg-blue-950/40 cursor-pointer' 
                  : 'border-neutral-800 bg-neutral-800/20 cursor-not-allowed'
                }
                ${hasItinerary ? 'ring-1 ring-emerald-500/50' : ''}
                ${isCurrentDay ? 'ring-1 ring-white/50' : ''}
              `}
            >
              <div className="flex flex-col h-full">
                <span className={`text-[11px] font-medium ${
                  isCurrentDay 
                    ? 'text-white' 
                    : isTrip 
                      ? 'text-blue-300' 
                      : 'text-neutral-600'
                }`}>
                  {format(date, 'd')}
                </span>
                {hasItinerary && (
                  <div className="flex-1 flex flex-col justify-center gap-0.5 mt-0.5">
                    <div className="w-full h-0.5 rounded-full bg-emerald-500" />
                    {dayData.activities && dayData.activities.length > 0 && (
                      <div className="flex items-center gap-0.5 justify-center">
                        <Clock className="w-2 h-2 text-neutral-400" />
                        <span className="text-[9px] text-neutral-400">
                          {dayData.activities.length}
                        </span>
                      </div>
                    )}
                    {dayData.theme && (
                      <div className="text-[8px] text-neutral-500 truncate">
                        {dayData.theme}
                      </div>
                    )}
                  </div>
                )}
                {isTrip && !hasItinerary && (
                  <div className="flex-1 flex items-center justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-neutral-600" />
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 mt-4 pt-3 border-t border-neutral-800">
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded border-2 border-blue-600 bg-blue-950/20" />
          <span className="text-[10px] text-neutral-400">Trip Days</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded border-2 border-emerald-500 bg-emerald-950/20" />
          <span className="text-[10px] text-neutral-400">Has Itinerary</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded border-2 border-white bg-neutral-800" />
          <span className="text-[10px] text-neutral-400">Today</span>
        </div>
      </div>
    </div>
  );
}
