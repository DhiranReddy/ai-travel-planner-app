"""
Weather Service - Integration with OpenWeatherMap API
"""
import httpx
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Dict, List, Optional, Union
from backend.models.weather import DailyForecast
from backend.utils.config import config


class WeatherService:
    """Service for fetching and caching weather data"""
    
    BASE_URL = "https://api.openweathermap.org/data/2.5"
    
    def __init__(self):
        self.api_key = config.OPENWEATHER_API_KEY

    @staticmethod
    def _normalize_date(value: Union[str, datetime, date]) -> date:
        """Accept multiple date formats from Trip model and normalize to date."""
        if isinstance(value, datetime):
            return value.date()
        if isinstance(value, date):
            return value
        # Handles values like "2026-03-15" and ISO datetime strings.
        try:
            return datetime.fromisoformat(value).date()
        except ValueError:
            return datetime.strptime(value, "%Y-%m-%d").date()
    
    async def get_trip_weather(
        self,
        trip_id: str,
        destinations: List[str],
        start_date: Union[str, datetime, date],
        end_date: Union[str, datetime, date],
    ) -> List[DailyForecast]:
        """
        Get weather forecasts for all destinations across trip dates
        Uses cache if available and not expired (24 hours)
        """
        forecasts = []
        
        # Cache: only rows for the trip's current destinations and dates count, so editing the
        # trip doesn't serve the old city's weather.
        start = self._normalize_date(start_date).isoformat()
        end = self._normalize_date(end_date).isoformat()
        cached_forecasts = await DailyForecast.find(
            DailyForecast.trip_id == trip_id,
            DailyForecast.cached_at >= datetime.utcnow() - timedelta(hours=24),
            {"destination": {"$in": list(destinations)}, "date": {"$gte": min(start, end), "$lte": max(start, end)}},
        ).to_list()

        if cached_forecasts and {f.destination for f in cached_forecasts} == set(destinations):
            return cached_forecasts

        if not self.api_key:
            return []
        
        # Fetch fresh data from API
        for destination in destinations:
            destination_forecasts = await self._fetch_destination_weather(
                trip_id, destination, start_date, end_date
            )
            forecasts.extend(destination_forecasts)
        
        return forecasts
    
    async def _fetch_destination_weather(
        self,
        trip_id: str,
        destination: str,
        start_date: Union[str, datetime, date],
        end_date: Union[str, datetime, date],
    ) -> List[DailyForecast]:
        """Fetch weather for a single destination"""
        
        # First, geocode the destination to get coordinates
        coords = await self._geocode_destination(destination)
        if not coords:
            return []
        
        lat, lon = coords
        start = self._normalize_date(start_date)
        end = self._normalize_date(end_date)
        if end < start:
            start, end = end, start

        def _build_daily_forecasts(day_buckets: Dict[str, List[dict]]) -> List[DailyForecast]:
            built: List[DailyForecast] = []
            for day, entries in day_buckets.items():
                if not entries:
                    continue

                temps = [entry.get("main", {}).get("temp", 0.0) for entry in entries]
                temps_min = [entry.get("main", {}).get("temp_min", 0.0) for entry in entries]
                temps_max = [entry.get("main", {}).get("temp_max", 0.0) for entry in entries]
                humidity_vals = [entry.get("main", {}).get("humidity") for entry in entries if entry.get("main", {}).get("humidity") is not None]
                wind_vals = [entry.get("wind", {}).get("speed") for entry in entries if entry.get("wind", {}).get("speed") is not None]
                pop_vals = [entry.get("pop", 0.0) for entry in entries]

                sample = entries[len(entries) // 2]
                weather_meta = (sample.get("weather") or [{}])[0]

                forecast = DailyForecast(
                    trip_id=trip_id,
                    destination=destination,
                    date=day,
                    temp_min=min(temps_min) if temps_min else min(temps) if temps else 0.0,
                    temp_max=max(temps_max) if temps_max else max(temps) if temps else 0.0,
                    temp_avg=(sum(temps) / len(temps)) if temps else 0.0,
                    condition=weather_meta.get("main", "Unknown"),
                    description=weather_meta.get("description", "No data"),
                    icon=weather_meta.get("icon", "01d"),
                    humidity=int(sum(humidity_vals) / len(humidity_vals)) if humidity_vals else None,
                    wind_speed=round(sum(wind_vals) / len(wind_vals), 1) if wind_vals else None,
                    precipitation=round((sum(pop_vals) / len(pop_vals)) * 100, 1) if pop_vals else 0,
                    uv_index=None,
                )
                built.append(forecast)
            return built
        
        # Fetch forecast data
        async with httpx.AsyncClient() as client:
            try:
                # Use 5-day / 3-hour forecast endpoint (free tier compatible).
                response = await client.get(
                    f"{self.BASE_URL}/forecast",
                    params={
                        "lat": lat,
                        "lon": lon,
                        "appid": self.api_key,
                        "units": "metric"
                    },
                    timeout=10.0
                )
                response.raise_for_status()
                data = response.json()

                slots = data.get("list", [])
                if not slots:
                    return []
                # Bucket by the destination's local day, not the server's (UTC on Render).
                tz_offset = int((data.get("city") or {}).get("timezone") or 0)
                
                # Aggregate 3-hour buckets into day-level summaries.
                buckets: Dict[str, List[dict]] = defaultdict(list)
                for slot in slots:
                    try:
                        slot_dt = datetime.fromtimestamp(slot["dt"] + tz_offset, tz=timezone.utc)
                    except (KeyError, TypeError, ValueError, OSError):
                        continue
                    slot_day = slot_dt.date()
                    if start <= slot_day <= end:
                        buckets[slot_day.isoformat()].append(slot)

                if not buckets:
                    # Free OpenWeather forecast endpoint covers only ~5 days.
                    # If the trip window is outside that range, return no rows so UI can show guidance.
                    return []

                forecasts = _build_daily_forecasts(buckets)
                # Replace, don't append: two concurrent misses would otherwise store every day twice.
                await DailyForecast.find({"trip_id": trip_id, "destination": destination}).delete()
                for forecast in forecasts:
                    await forecast.save()
                
                return forecasts
                
            except httpx.HTTPError as e:
                print(f"Weather API error for {destination}: {e}")
                return []
    
    async def _geocode_destination(self, destination: str) -> Optional[tuple[float, float]]:
        """Convert destination name to coordinates"""
        async with httpx.AsyncClient() as client:
            try:
                response = await client.get(
                    "https://api.openweathermap.org/geo/1.0/direct",
                    params={
                        "q": destination,
                        "limit": 1,
                        "appid": self.api_key
                    },
                    timeout=10.0
                )
                response.raise_for_status()
                data = response.json()
                
                if data:
                    return (data[0]["lat"], data[0]["lon"])
                return None
                
            except httpx.HTTPError:
                return None
    
    def analyze_trip_weather(self, forecasts: List[DailyForecast]) -> Dict:
        """Analyze weather patterns and generate warnings"""
        if not forecasts:
            return {
                "overall_condition": "unknown",
                "avg_temp": 0,
                "warning": None
            }
        
        # Calculate averages
        avg_temp = sum(f.temp_avg for f in forecasts) / len(forecasts)
        
        # Count conditions
        conditions = [f.condition for f in forecasts]
        rainy_days = sum(1 for c in conditions if c in ["Rain", "Drizzle", "Thunderstorm"])
        sunny_days = sum(1 for c in conditions if c == "Clear")
        
        # Determine overall condition
        if sunny_days >= len(forecasts) * 0.7:
            overall = "mostly_sunny"
        elif rainy_days >= len(forecasts) * 0.5:
            overall = "mostly_rainy"
        else:
            overall = "mixed"
        
        # Generate warnings
        warning = None
        if rainy_days >= 3:
            warning = f"Heavy rain expected on {rainy_days} days - pack waterproof gear"
        elif avg_temp > 35:
            warning = "Very hot temperatures expected - stay hydrated"
        elif avg_temp < 5:
            warning = "Cold weather expected - pack warm clothing"
        
        high_uv_days = sum(1 for f in forecasts if (f.uv_index or 0) >= 8)
        if high_uv_days >= 2:
            warning = f"High UV index on {high_uv_days} days - bring sunscreen"
        
        return {
            "overall_condition": overall,
            "avg_temp": round(avg_temp, 1),
            "warning": warning
        }


# Singleton instance
weather_service = WeatherService()
