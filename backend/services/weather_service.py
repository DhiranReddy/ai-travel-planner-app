"""
Weather Service - Integration with OpenWeatherMap API
"""
import httpx
from datetime import datetime, timedelta
from typing import List, Optional, Dict
from models.weather import DailyForecast
from utils.config import settings


class WeatherService:
    """Service for fetching and caching weather data"""
    
    BASE_URL = "https://api.openweathermap.org/data/2.5"
    
    def __init__(self):
        self.api_key = settings.OPENWEATHER_API_KEY
    
    async def get_trip_weather(self, trip_id: str, destinations: List[str], 
                              start_date: str, end_date: str) -> List[DailyForecast]:
        """
        Get weather forecasts for all destinations across trip dates
        Uses cache if available and not expired (24 hours)
        """
        forecasts = []
        
        # Check cache first
        cached_forecasts = await DailyForecast.find(
            DailyForecast.trip_id == trip_id,
            DailyForecast.cached_at >= datetime.utcnow() - timedelta(hours=24)
        ).to_list()
        
        if cached_forecasts:
            return cached_forecasts
        
        # Fetch fresh data from API
        for destination in destinations:
            destination_forecasts = await self._fetch_destination_weather(
                trip_id, destination, start_date, end_date
            )
            forecasts.extend(destination_forecasts)
        
        return forecasts
    
    async def _fetch_destination_weather(self, trip_id: str, destination: str,
                                        start_date: str, end_date: str) -> List[DailyForecast]:
        """Fetch weather for a single destination"""
        
        # First, geocode the destination to get coordinates
        coords = await self._geocode_destination(destination)
        if not coords:
            return []
        
        lat, lon = coords
        
        # Fetch forecast data
        async with httpx.AsyncClient() as client:
            try:
                # Use One Call API 3.0 for daily forecasts
                response = await client.get(
                    f"{self.BASE_URL}/onecall",
                    params={
                        "lat": lat,
                        "lon": lon,
                        "exclude": "current,minutely,hourly,alerts",
                        "appid": self.api_key,
                        "units": "metric"
                    },
                    timeout=10.0
                )
                response.raise_for_status()
                data = response.json()
                
                # Parse daily forecasts
                forecasts = []
                start = datetime.strptime(start_date, "%Y-%m-%d")
                end = datetime.strptime(end_date, "%Y-%m-%d")
                
                for day_data in data.get("daily", [])[:8]:  # API returns 8 days
                    forecast_date = datetime.fromtimestamp(day_data["dt"])
                    
                    # Only include dates within trip range
                    if start <= forecast_date <= end:
                        forecast = DailyForecast(
                            trip_id=trip_id,
                            destination=destination,
                            date=forecast_date.strftime("%Y-%m-%d"),
                            temp_min=day_data["temp"]["min"],
                            temp_max=day_data["temp"]["max"],
                            temp_avg=(day_data["temp"]["day"] + day_data["temp"]["night"]) / 2,
                            condition=day_data["weather"][0]["main"],
                            description=day_data["weather"][0]["description"],
                            icon=day_data["weather"][0]["icon"],
                            humidity=day_data.get("humidity"),
                            wind_speed=day_data.get("wind_speed"),
                            precipitation=day_data.get("pop", 0) * 100,  # Convert to percentage
                            uv_index=round(day_data.get("uvi", 0))
                        )
                        await forecast.save()
                        forecasts.append(forecast)
                
                return forecasts
                
            except httpx.HTTPError as e:
                print(f"Weather API error for {destination}: {e}")
                return []
    
    async def _geocode_destination(self, destination: str) -> Optional[tuple[float, float]]:
        """Convert destination name to coordinates"""
        async with httpx.AsyncClient() as client:
            try:
                response = await client.get(
                    "http://api.openweathermap.org/geo/1.0/direct",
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
