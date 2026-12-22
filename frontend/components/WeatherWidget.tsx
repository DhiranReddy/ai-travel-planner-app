/**
 * Weather Widget - Displays weather forecast for a trip
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { weatherService } from '@/lib/weather-service';
import { Cloud, CloudRain, CloudSnow, Sun, CloudDrizzle, CloudLightning, Wind, Droplets, AlertTriangle, RefreshCw } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { useState } from 'react';

interface WeatherWidgetProps {
  tripId: string;
  compact?: boolean;
}

export default function WeatherWidget({ tripId, compact = false }: WeatherWidgetProps) {
  const [tempUnit, setTempUnit] = useState<'C' | 'F'>('C');

  const { data: weather, isLoading, error, refetch } = useQuery({
    queryKey: ['trip-weather', tripId],
    queryFn: () => weatherService.getTripWeather(tripId),
    staleTime: 1000 * 60 * 60, // 1 hour
    retry: 1,
  });

  const getConditionIcon = (condition: string) => {
    const icons: Record<string, any> = {
      Clear: Sun,
      Clouds: Cloud,
      Rain: CloudRain,
      Drizzle: CloudDrizzle,
      Thunderstorm: CloudLightning,
      Snow: CloudSnow,
    };
    return icons[condition] || Cloud;
  };

  if (isLoading) {
    return (
      <div className="rounded-3xl border border-line bg-white p-7 animate-pulse">
        <div className="h-5 bg-neutral-200 rounded w-32 mb-4" />
        <div className="grid grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-neutral-100 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !weather) {
    return (
      <div className="rounded-3xl border border-line bg-white p-7">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-medium text-neutral-950">Weather</h3>
        </div>
        <p className="text-sm leading-6 text-neutral-500">The forecast could not be loaded. Try again in a few minutes.</p>
      </div>
    );
  }

  // Group forecasts by date
  const forecastsByDate = weather.forecasts.reduce((acc, forecast) => {
    if (!acc[forecast.date]) {
      acc[forecast.date] = [];
    }
    acc[forecast.date].push(forecast);
    return acc;
  }, {} as Record<string, typeof weather.forecasts>);

  const sortedDates = Object.keys(forecastsByDate).sort();
  const displayDates = compact ? sortedDates.slice(0, 4) : sortedDates;
  const hasForecasts = displayDates.length > 0;

  return (
    <div className="rounded-3xl border border-line bg-white p-7">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-medium text-neutral-950">Weather</h3>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTempUnit(tempUnit === 'C' ? 'F' : 'C')}
            className="text-xs px-2.5 py-1.5 rounded-lg bg-neutral-50 border border-neutral-200 text-neutral-600 hover:text-neutral-900 hover:border-neutral-300 transition-colors font-medium"
          >
            °{tempUnit}
          </button>
          <button
            onClick={() => refetch()}
            className="text-neutral-400 hover:text-neutral-600 transition-colors p-1"
            title="Refresh weather"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Warning Banner */}
      {weather.warning && hasForecasts && (
        <div className="flex items-start gap-2 mb-4 px-3 py-2 rounded-lg bg-brass-soft border border-brass/30">
          <AlertTriangle className="w-4 h-4 text-brass-deep flex-shrink-0 mt-0.5" />
          <p className="text-xs text-brass-deep">{weather.warning}</p>
        </div>
      )}

      {/* Overall Summary */}
      {!compact && hasForecasts && (
        <div className="mb-5 px-4 py-3 rounded-2xl bg-fog text-center border border-neutral-100">
          <p className="text-xs font-medium text-neutral-500 mb-1">Average temperature</p>
          <p className="text-3xl font-bold text-neutral-900">
            {weatherService.formatTemperature(weather.avg_temp, tempUnit)}
          </p>
          <p className="text-xs text-neutral-500 mt-1">
            {weather.overall_condition.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
          </p>
        </div>
      )}

      {/* Daily forecasts: as many days per row as the column allows (the trip page puts this in a narrow side column). */}
      {hasForecasts ? (
        <div className={`grid gap-3 ${compact ? 'grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))]' : 'grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))]'}`}>
          {displayDates.map((date) => {
            const dayForecasts = forecastsByDate[date];
            const mainForecast = dayForecasts[0]; // Use first destination's forecast
            const Icon = getConditionIcon(mainForecast.condition);
            const color = weatherService.getConditionColor(mainForecast.condition);

            return (
              <div
                key={date}
                className={`min-w-0 rounded-3xl border border-line bg-neutral-50/50 ${compact ? 'px-2 py-3' : 'px-3 py-4'}`}
              >
                <p className="mb-3 text-center text-xs font-medium leading-4 text-neutral-500">
                  <span className="block">{format(parseISO(date), 'EEE')}</span>
                  <span className="block whitespace-nowrap">{format(parseISO(date), 'd MMM')}</span>
                </p>
                <Icon className={`w-8 h-8 ${color} mb-3 mx-auto drop-shadow-sm`} />
                <div className="text-center">
                  <p className="text-sm font-bold text-neutral-900">
                    {weatherService.formatTemperature(mainForecast.temp_max, tempUnit)}
                  </p>
                  <p className="text-xs font-medium text-neutral-500">
                    {weatherService.formatTemperature(mainForecast.temp_min, tempUnit)}
                  </p>
                </div>
                {!compact && (
                  <>
                    <p className="mt-2 break-words text-center text-xs font-medium capitalize text-neutral-500">
                      {mainForecast.description}
                    </p>
                    {(mainForecast.precipitation ?? 0) > 20 && (
                      <div className="flex items-center justify-center gap-1 mt-2 text-xs text-signal">
                        <Droplets className="w-3 h-3" />
                        <span>{Math.round(mainForecast.precipitation ?? 0)}%</span>
                      </div>
                    )}
                    {(mainForecast.wind_speed ?? 0) > 10 && (
                      <div className="flex items-center justify-center gap-1 mt-1 text-xs text-neutral-500">
                        <Wind className="w-3 h-3" />
                        <span>{Math.round(mainForecast.wind_speed ?? 0)} m/s</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl bg-fog p-4">
          <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-neutral-400" />
          <p className="text-sm leading-6 text-neutral-600">Forecasts appear about five days before you leave. Check back closer to your trip.</p>
        </div>
      )}

      {/* Destinations */}
      {weather.destinations.length > 1 && !compact && (
        <div className="mt-5 pt-4 border-t border-neutral-100">
          <p className="text-xs font-medium text-neutral-500 mb-3">Destinations:</p>
          <div className="flex flex-wrap gap-2">
            {weather.destinations.map((dest) => (
              <span
                key={dest}
                className="text-xs px-2.5 py-1 rounded-lg bg-neutral-100 text-neutral-600 font-medium border border-neutral-200/50"
              >
                {dest}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
