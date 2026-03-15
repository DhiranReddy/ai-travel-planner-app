/**
 * Weather Service - Weather forecasts for trips
 */
import apiClient from './api-client';
import { logger } from './logger';

export interface WeatherForecast {
  id: string;
  trip_id: string;
  destination: string;
  date: string;
  temp_min: number;
  temp_max: number;
  temp_avg: number;
  condition: string;
  description: string;
  icon: string;
  humidity?: number;
  wind_speed?: number;
  precipitation?: number;
  uv_index?: number;
  cached_at: string;
}

export interface TripWeatherSummary {
  trip_id: string;
  destinations: string[];
  forecasts: WeatherForecast[];
  overall_condition: 'mostly_sunny' | 'mixed' | 'mostly_rainy' | 'unknown';
  avg_temp: number;
  warning?: string;
}

class WeatherService {
  /**
   * Get weather forecast for entire trip
   */
  async getTripWeather(tripId: string): Promise<TripWeatherSummary> {
    try {
      logger.info('Fetching trip weather', {
        component: 'WeatherService',
        action: 'FETCH_TRIP_WEATHER',
        tripId,
      });
      const response = await apiClient.get<TripWeatherSummary>(`/weather/trip/${tripId}`);
      logger.info('Trip weather fetched successfully', {
        component: 'WeatherService',
        action: 'FETCH_TRIP_WEATHER_SUCCESS',
        tripId,
        forecastCount: response.data.forecasts.length,
      });
      return response.data;
    } catch (error) {
      logger.error('Failed to fetch trip weather', {
        component: 'WeatherService',
        action: 'FETCH_TRIP_WEATHER_ERROR',
        tripId,
      }, error);
      throw error;
    }
  }

  /**
   * Get weather forecast for a specific destination
   */
  async getDestinationWeather(destination: string, days: number = 7): Promise<WeatherForecast[]> {
    try {
      logger.info('Fetching destination weather', {
        component: 'WeatherService',
        action: 'FETCH_DESTINATION_WEATHER',
        destination,
        days,
      });
      const response = await apiClient.get<WeatherForecast[]>(`/weather/destination/${encodeURIComponent(destination)}`, {
        params: { days }
      });
      logger.info('Destination weather fetched successfully', {
        component: 'WeatherService',
        action: 'FETCH_DESTINATION_WEATHER_SUCCESS',
        destination,
        forecastCount: response.data.length,
      });
      return response.data;
    } catch (error) {
      logger.error('Failed to fetch destination weather', {
        component: 'WeatherService',
        action: 'FETCH_DESTINATION_WEATHER_ERROR',
        destination,
      }, error);
      throw error;
    }
  }

  /**
   * Clear cached weather data for a trip
   */
  async clearWeatherCache(tripId: string): Promise<void> {
    try {
      logger.info('Clearing weather cache', {
        component: 'WeatherService',
        action: 'CLEAR_WEATHER_CACHE',
        tripId,
      });
      await apiClient.delete(`/weather/cache/${tripId}`);
      logger.info('Weather cache cleared', {
        component: 'WeatherService',
        action: 'CLEAR_WEATHER_CACHE_SUCCESS',
        tripId,
      });
    } catch (error) {
      logger.error('Failed to clear weather cache', {
        component: 'WeatherService',
        action: 'CLEAR_WEATHER_CACHE_ERROR',
        tripId,
      }, error);
      throw error;
    }
  }

  /**
   * Get weather icon URL from OpenWeatherMap
   */
  getWeatherIconUrl(iconCode: string, size: '2x' | '4x' = '2x'): string {
    return `https://openweathermap.org/img/wn/${iconCode}@${size}.png`;
  }

  /**
   * Convert Celsius to Fahrenheit
   */
  celsiusToFahrenheit(celsius: number): number {
    return (celsius * 9/5) + 32;
  }

  /**
   * Format temperature with unit
   */
  formatTemperature(temp: number, unit: 'C' | 'F' = 'C'): string {
    if (unit === 'F') {
      return `${Math.round(this.celsiusToFahrenheit(temp))}°F`;
    }
    return `${Math.round(temp)}°C`;
  }

  /**
   * Get condition color for UI
   */
  getConditionColor(condition: string): string {
    const colors: Record<string, string> = {
      Clear: 'text-amber-400',
      Clouds: 'text-neutral-400',
      Rain: 'text-blue-400',
      Drizzle: 'text-blue-300',
      Thunderstorm: 'text-violet-400',
      Snow: 'text-cyan-200',
      Mist: 'text-neutral-300',
      Fog: 'text-neutral-300',
    };
    return colors[condition] || 'text-neutral-400';
  }

  /**
   * Get condition emoji
   */
  getConditionEmoji(condition: string): string {
    const emojis: Record<string, string> = {
      Clear: '☀️',
      Clouds: '☁️',
      Rain: '🌧️',
      Drizzle: '🌦️',
      Thunderstorm: '⛈️',
      Snow: '❄️',
      Mist: '🌫️',
      Fog: '🌫️',
    };
    return emojis[condition] || '🌤️';
  }
}

export const weatherService = new WeatherService();
