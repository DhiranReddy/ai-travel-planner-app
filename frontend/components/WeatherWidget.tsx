/**
 * Weather Widget - Displays weather forecast for a trip
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { weatherService, type TripWeatherSummary } from '@/lib/weather-service';
import { 
  Cloud, 
  CloudRain, 
  CloudSnow, 
  Sun, 
  CloudDrizzle, 
  CloudLightning,
  Wind,
  Droplets,
  AlertTriangle,
  RefreshCw,
  Thermometer,
} from 'lucide-react';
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
      <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-7 animate-pulse">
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
      <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-7">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-neutral-900 flex items-center gap-2">
            <Cloud className="w-5 h-5 text-neutral-500" />
            Weather Forecast
          </h3>
        </div>
        <div className="text-center py-6 text-neutral-500 text-sm">
          <AlertTriangle className="w-5 h-5 mx-auto mb-2 text-amber-500" />
          <p>Weather data unavailable</p>
          <p className="text-xs mt-1">Check your API key configuration</p>
        </div>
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
    <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-7">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-neutral-900 flex items-center gap-2">
          <Cloud className="w-5 h-5 text-neutral-500" />
          Weather Forecast
        </h3>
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
        <div className="flex items-start gap-2 mb-4 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
          <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-amber-300">{weather.warning}</p>
        </div>
      )}

      {/* Overall Summary */}
      {!compact && (
        <div className="mb-5 px-4 py-3 rounded-2xl bg-[#FAF6EE] text-center border border-neutral-100">
          <p className="text-xs font-medium text-neutral-500 mb-1">Average Temperature</p>
          <p className="text-3xl font-bold text-neutral-900">
            {weatherService.formatTemperature(weather.avg_temp, tempUnit)}
          </p>
          <p className="text-xs text-neutral-500 mt-1">
            {weather.overall_condition.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
          </p>
        </div>
      )}

      {/* Daily Forecasts */}
      {hasForecasts ? (
        <div className={`grid ${compact ? 'grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'} gap-3`}>
          {displayDates.map((date) => {
            const dayForecasts = forecastsByDate[date];
            const mainForecast = dayForecasts[0]; // Use first destination's forecast
            const Icon = getConditionIcon(mainForecast.condition);
            const color = weatherService.getConditionColor(mainForecast.condition);

            return (
              <div
                key={date}
                className="bg-neutral-50/50 border border-neutral-100 rounded-2xl p-4 hover:border-neutral-200 hover:bg-neutral-50 hover:shadow-sm transition-all"
              >
                <p className="text-xs font-medium text-neutral-500 mb-3 text-center">
                  {format(parseISO(date), 'EEE, MMM d')}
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
                    <p className="text-xs text-neutral-500 text-center mt-2 font-medium">
                      {mainForecast.description}
                    </p>
                    {mainForecast.precipitation && mainForecast.precipitation > 20 && (
                      <div className="flex items-center justify-center gap-1 mt-2 text-xs text-blue-400">
                        <Droplets className="w-3 h-3" />
                        <span>{Math.round(mainForecast.precipitation)}%</span>
                      </div>
                    )}
                    {mainForecast.wind_speed && mainForecast.wind_speed > 10 && (
                      <div className="flex items-center justify-center gap-1 mt-1 text-xs text-neutral-500">
                        <Wind className="w-3 h-3" />
                        <span>{Math.round(mainForecast.wind_speed)} m/s</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-5 text-center">
          <AlertTriangle className="w-5 h-5 mx-auto mb-2 text-amber-500" />
          <p className="text-sm font-medium text-neutral-900">No forecast available for this trip window.</p>
          <p className="text-xs text-neutral-500 mt-1">{weather.warning || 'OpenWeather provides short-range forecasts only. Try refreshing closer to your travel dates.'}</p>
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
