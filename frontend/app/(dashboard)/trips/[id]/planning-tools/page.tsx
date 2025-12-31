'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { 
  MapPin, 
  Navigation, 
  Cloud, 
  CloudRain, 
  DollarSign, 
  Plane, 
  Hotel, 
  Car,
  Search,
  Route,
  Calendar,
  Users,
  ArrowLeft,
  Loader2
} from 'lucide-react';
import { tripService } from '@/lib/trip-service';
import { externalApiService } from '@/lib/external-api-service';
import { logger } from '@/lib/logger';
import { format } from 'date-fns';

export default function PlanningToolsPage() {
  const params = useParams();
  const router = useRouter();
  const tripId = params.id as string;

  // Fetch trip data
  const { data: trip, isLoading: tripLoading } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
  });

  // Active tool state
  const [activeTool, setActiveTool] = useState<string | null>(null);

  // Weather tool state
  const [weatherLocation, setWeatherLocation] = useState('');
  const [weatherData, setWeatherData] = useState<any>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  // Distance calculator state
  const [origins, setOrigins] = useState<string[]>(['']);
  const [destinations, setDestinations] = useState<string[]>(['']);
  const [distanceMode, setDistanceMode] = useState<'driving' | 'walking' | 'transit' | 'bicycling'>('driving');
  const [distanceData, setDistanceData] = useState<any>(null);
  const [distanceLoading, setDistanceLoading] = useState(false);

  // Place search state
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeType, setPlaceType] = useState('');
  const [placesData, setPlacesData] = useState<any>(null);
  const [placesLoading, setPlacesLoading] = useState(false);

  // Pricing state
  const [flightOrigin, setFlightOrigin] = useState('');
  const [flightDestination, setFlightDestination] = useState('');
  const [flightDate, setFlightDate] = useState('');
  const [flightPassengers, setFlightPassengers] = useState(1);
  const [flightEstimate, setFlightEstimate] = useState<any>(null);
  const [flightLoading, setFlightLoading] = useState(false);

  const [hotelLocation, setHotelLocation] = useState('');
  const [hotelCheckIn, setHotelCheckIn] = useState('');
  const [hotelCheckOut, setHotelCheckOut] = useState('');
  const [hotelGuests, setHotelGuests] = useState(1);
  const [hotelEstimate, setHotelEstimate] = useState<any>(null);
  const [hotelLoading, setHotelLoading] = useState(false);

  const [carLocation, setCarLocation] = useState('');
  const [carPickupDate, setCarPickupDate] = useState('');
  const [carDropoffDate, setCarDropoffDate] = useState('');
  const [carEstimate, setCarEstimate] = useState<any>(null);
  const [carLoading, setCarLoading] = useState(false);

  // Weather handlers
  const handleWeatherSearch = async () => {
    if (!weatherLocation.trim()) return;
    
    setWeatherLoading(true);
    try {
      const [current, forecast] = await Promise.all([
        externalApiService.getCurrentWeather({ location: weatherLocation }),
        externalApiService.getWeatherForecast({ location: weatherLocation })
      ]);
      setWeatherData({ current, forecast });
      logger.info('Weather data fetched', { component: 'PlanningTools' });
    } catch (error) {
      logger.error('Failed to fetch weather', { component: 'PlanningTools' }, error);
    } finally {
      setWeatherLoading(false);
    }
  };

  // Distance calculator handlers
  const handleDistanceCalculation = async () => {
    const validOrigins = origins.filter(o => o.trim());
    const validDestinations = destinations.filter(d => d.trim());
    
    if (validOrigins.length === 0 || validDestinations.length === 0) return;

    setDistanceLoading(true);
    try {
      const result = await externalApiService.getDistanceMatrix({
        origins: validOrigins,
        destinations: validDestinations,
        mode: distanceMode
      });
      setDistanceData(result);
      logger.info('Distance calculated', { component: 'PlanningTools' });
    } catch (error) {
      logger.error('Failed to calculate distance', { component: 'PlanningTools' }, error);
    } finally {
      setDistanceLoading(false);
    }
  };

  // Place search handlers
  const handlePlaceSearch = async () => {
    if (!placeQuery.trim()) return;

    setPlacesLoading(true);
    try {
      const result = await externalApiService.searchPlaces({
        query: placeQuery,
        location: trip?.destination,
        radius: 5000
      });
      setPlacesData(result);
      logger.info('Places searched', { component: 'PlanningTools' });
    } catch (error) {
      logger.error('Failed to search places', { component: 'PlanningTools' }, error);
    } finally {
      setPlacesLoading(false);
    }
  };

  // Flight estimate handlers
  const handleFlightEstimate = async () => {
    if (!flightOrigin || !flightDestination || !flightDate) return;

    setFlightLoading(true);
    try {
      const result = await externalApiService.estimateFlight({
        origin: flightOrigin,
        destination: flightDestination,
        departure_date: flightDate,
        passengers: flightPassengers
      });
      setFlightEstimate(result);
      logger.info('Flight estimate received', { component: 'PlanningTools' });
    } catch (error) {
      logger.error('Failed to estimate flight', { component: 'PlanningTools' }, error);
    } finally {
      setFlightLoading(false);
    }
  };

  // Hotel estimate handlers
  const handleHotelEstimate = async () => {
    if (!hotelLocation || !hotelCheckIn || !hotelCheckOut) return;

    setHotelLoading(true);
    try {
      const result = await externalApiService.estimateHotel({
        location: hotelLocation,
        check_in: hotelCheckIn,
        check_out: hotelCheckOut,
        guests: hotelGuests
      });
      setHotelEstimate(result);
      logger.info('Hotel estimate received', { component: 'PlanningTools' });
    } catch (error) {
      logger.error('Failed to estimate hotel', { component: 'PlanningTools' }, error);
    } finally {
      setHotelLoading(false);
    }
  };

  // Car rental estimate handlers
  const handleCarEstimate = async () => {
    if (!carLocation || !carPickupDate || !carDropoffDate) return;

    setCarLoading(true);
    try {
      const result = await externalApiService.estimateCarRental({
        location: carLocation,
        pickup_date: carPickupDate,
        dropoff_date: carDropoffDate
      });
      setCarEstimate(result);
      logger.info('Car rental estimate received', { component: 'PlanningTools' });
    } catch (error) {
      logger.error('Failed to estimate car rental', { component: 'PlanningTools' }, error);
    } finally {
      setCarLoading(false);
    }
  };

  if (tripLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-white to-gray-50">
      <div className="section-padding">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={() => router.push(`/trips/${tripId}`)}
            className="flex items-center gap-2 text-gray-600 hover:text-indigo-600 mb-4 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Trip</span>
          </button>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Planning Tools</h1>
          <p className="text-gray-600">
            {trip?.name} • {trip?.destination}
          </p>
        </div>

        {/* Tool Categories */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {/* Weather Tool */}
          <button
            onClick={() => setActiveTool(activeTool === 'weather' ? null : 'weather')}
            className={`card-hover p-6 text-left transition-all ${
              activeTool === 'weather' 
                ? 'bg-indigo-50 border-indigo-600 border-2' 
                : 'bg-white border border-gray-200'
            }`}
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <Cloud className="w-6 h-6 text-blue-600" />
              </div>
              <h3 className="font-semibold text-gray-900">Weather</h3>
            </div>
            <p className="text-sm text-gray-600">
              Check current weather and forecast
            </p>
          </button>

          {/* Distance Calculator */}
          <button
            onClick={() => setActiveTool(activeTool === 'distance' ? null : 'distance')}
            className={`card-hover p-6 text-left transition-all ${
              activeTool === 'distance' 
                ? 'bg-indigo-50 border-indigo-600 border-2' 
                : 'bg-white border border-gray-200'
            }`}
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-green-100 rounded-lg">
                <Route className="w-6 h-6 text-green-600" />
              </div>
              <h3 className="font-semibold text-gray-900">Distance</h3>
            </div>
            <p className="text-sm text-gray-600">
              Calculate distances between locations
            </p>
          </button>

          {/* Place Search */}
          <button
            onClick={() => setActiveTool(activeTool === 'places' ? null : 'places')}
            className={`card-hover p-6 text-left transition-all ${
              activeTool === 'places' 
                ? 'bg-indigo-50 border-indigo-600 border-2' 
                : 'bg-white border border-gray-200'
            }`}
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-purple-100 rounded-lg">
                <Search className="w-6 h-6 text-purple-600" />
              </div>
              <h3 className="font-semibold text-gray-900">Places</h3>
            </div>
            <p className="text-sm text-gray-600">
              Find restaurants, attractions & more
            </p>
          </button>

          {/* Cost Estimates */}
          <button
            onClick={() => setActiveTool(activeTool === 'pricing' ? null : 'pricing')}
            className={`card-hover p-6 text-left transition-all ${
              activeTool === 'pricing' 
                ? 'bg-indigo-50 border-indigo-600 border-2' 
                : 'bg-white border border-gray-200'
            }`}
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="p-2 bg-orange-100 rounded-lg">
                <DollarSign className="w-6 h-6 text-orange-600" />
              </div>
              <h3 className="font-semibold text-gray-900">Pricing</h3>
            </div>
            <p className="text-sm text-gray-600">
              Estimate travel costs
            </p>
          </button>
        </div>

        {/* Weather Tool Panel */}
        {activeTool === 'weather' && (
          <div className="bg-white rounded-lg shadow-lg border border-gray-100 p-6 mb-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Cloud className="w-5 h-5 text-blue-600" />
              Weather Forecast
            </h2>
            
            <div className="flex gap-3 mb-6">
              <input
                type="text"
                value={weatherLocation}
                onChange={(e) => setWeatherLocation(e.target.value)}
                placeholder="Enter location (e.g., Paris, France)"
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                onClick={handleWeatherSearch}
                disabled={weatherLoading || !weatherLocation.trim()}
                className="btn-primary px-6"
              >
                {weatherLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Search'}
              </button>
            </div>

            {weatherData && (
              <div className="space-y-6">
                {/* Current Weather */}
                <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                  <h3 className="font-semibold text-gray-900 mb-3">Current Weather</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <p className="text-sm text-gray-600">Temperature</p>
                      <p className="text-2xl font-bold text-gray-900">{weatherData.current?.temperature || 'N/A'}°</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Conditions</p>
                      <p className="text-lg font-semibold text-gray-900">{weatherData.current?.conditions || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Humidity</p>
                      <p className="text-lg font-semibold text-gray-900">{weatherData.current?.humidity || 'N/A'}%</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">Wind</p>
                      <p className="text-lg font-semibold text-gray-900">{weatherData.current?.wind_speed || 'N/A'} mph</p>
                    </div>
                  </div>
                </div>

                {/* Forecast */}
                {weatherData.forecast && (
                  <div>
                    <h3 className="font-semibold text-gray-900 mb-3">5-Day Forecast</h3>
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                      {weatherData.forecast.map((day: any, index: number) => (
                        <div key={index} className="p-4 bg-gray-50 rounded-lg text-center">
                          <p className="text-sm font-semibold text-gray-900 mb-2">{day.date}</p>
                          <p className="text-2xl font-bold text-gray-900 mb-1">{day.temperature}°</p>
                          <p className="text-xs text-gray-600">{day.conditions}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Distance Calculator Panel */}
        {activeTool === 'distance' && (
          <div className="bg-white rounded-lg shadow-lg border border-gray-100 p-6 mb-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Route className="w-5 h-5 text-green-600" />
              Distance Calculator
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-4">
              {/* Origins */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Starting Points
                </label>
                {origins.map((origin, index) => (
                  <input
                    key={index}
                    type="text"
                    value={origin}
                    onChange={(e) => {
                      const newOrigins = [...origins];
                      newOrigins[index] = e.target.value;
                      setOrigins(newOrigins);
                    }}
                    placeholder={`Origin ${index + 1}`}
                    className="w-full px-4 py-2 mb-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                ))}
                <button
                  onClick={() => setOrigins([...origins, ''])}
                  className="text-sm text-indigo-600 hover:text-indigo-700"
                >
                  + Add origin
                </button>
              </div>

              {/* Destinations */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Destinations
                </label>
                {destinations.map((dest, index) => (
                  <input
                    key={index}
                    type="text"
                    value={dest}
                    onChange={(e) => {
                      const newDests = [...destinations];
                      newDests[index] = e.target.value;
                      setDestinations(newDests);
                    }}
                    placeholder={`Destination ${index + 1}`}
                    className="w-full px-4 py-2 mb-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                ))}
                <button
                  onClick={() => setDestinations([...destinations, ''])}
                  className="text-sm text-indigo-600 hover:text-indigo-700"
                >
                  + Add destination
                </button>
              </div>
            </div>

            <div className="flex gap-4 mb-4">
              <select
                value={distanceMode}
                onChange={(e) => setDistanceMode(e.target.value as any)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="driving">Driving</option>
                <option value="walking">Walking</option>
                <option value="transit">Transit</option>
                <option value="bicycling">Bicycling</option>
              </select>
              
              <button
                onClick={handleDistanceCalculation}
                disabled={distanceLoading}
                className="btn-primary px-6"
              >
                {distanceLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Calculate'}
              </button>
            </div>

            {distanceData && (
              <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                <h3 className="font-semibold text-gray-900 mb-3">Results</h3>
                <pre className="text-sm text-gray-700 overflow-auto">
                  {JSON.stringify(distanceData, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* Place Search Panel */}
        {activeTool === 'places' && (
          <div className="bg-white rounded-lg shadow-lg border border-gray-100 p-6 mb-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Search className="w-5 h-5 text-purple-600" />
              Find Places
            </h2>

            <div className="flex gap-3 mb-6">
              <input
                type="text"
                value={placeQuery}
                onChange={(e) => setPlaceQuery(e.target.value)}
                placeholder="What are you looking for? (e.g., Italian restaurants)"
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                onClick={handlePlaceSearch}
                disabled={placesLoading || !placeQuery.trim()}
                className="btn-primary px-6"
              >
                {placesLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Search'}
              </button>
            </div>

            {placesData && (
              <div className="space-y-3">
                <h3 className="font-semibold text-gray-900 mb-3">
                  Found {placesData.results?.length || 0} places
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {placesData.results?.map((place: any, index: number) => (
                    <div key={index} className="p-4 bg-purple-50 rounded-lg border border-purple-200">
                      <h4 className="font-semibold text-gray-900 mb-1">{place.name}</h4>
                      <p className="text-sm text-gray-600 mb-2">{place.address}</p>
                      <div className="flex items-center gap-2 text-sm text-gray-700">
                        <MapPin className="w-4 h-4" />
                        {place.rating && <span>⭐ {place.rating}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Pricing Panel */}
        {activeTool === 'pricing' && (
          <div className="bg-white rounded-lg shadow-lg border border-gray-100 p-6 mb-6">
            <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-orange-600" />
              Cost Estimates
            </h2>

            <div className="space-y-6">
              {/* Flight Estimate */}
              <div className="p-5 bg-orange-50 rounded-lg border border-orange-200">
                <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Plane className="w-5 h-5 text-orange-600" />
                  Flight Estimate
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <input
                    type="text"
                    value={flightOrigin}
                    onChange={(e) => setFlightOrigin(e.target.value)}
                    placeholder="From (e.g., New York)"
                    className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <input
                    type="text"
                    value={flightDestination}
                    onChange={(e) => setFlightDestination(e.target.value)}
                    placeholder="To (e.g., Paris)"
                    className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <input
                    type="date"
                    value={flightDate}
                    onChange={(e) => setFlightDate(e.target.value)}
                    className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <input
                    type="number"
                    value={flightPassengers}
                    onChange={(e) => setFlightPassengers(Number(e.target.value))}
                    min="1"
                    placeholder="Passengers"
                    className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <button
                  onClick={handleFlightEstimate}
                  disabled={flightLoading}
                  className="btn-primary"
                >
                  {flightLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Get Estimate'}
                </button>
                {flightEstimate && (
                  <div className="mt-4 p-4 bg-white rounded-lg">
                    <p className="text-2xl font-bold text-gray-900">
                      ${flightEstimate.estimated_cost}
                    </p>
                    <p className="text-sm text-gray-600">Estimated flight cost</p>
                  </div>
                )}
              </div>

              {/* Hotel Estimate */}
              <div className="p-5 bg-blue-50 rounded-lg border border-blue-200">
                <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Hotel className="w-5 h-5 text-blue-600" />
                  Hotel Estimate
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <input
                    type="text"
                    value={hotelLocation}
                    onChange={(e) => setHotelLocation(e.target.value)}
                    placeholder="Location"
                    className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <input
                    type="number"
                    value={hotelGuests}
                    onChange={(e) => setHotelGuests(Number(e.target.value))}
                    min="1"
                    placeholder="Guests"
                    className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <input
                    type="date"
                    value={hotelCheckIn}
                    onChange={(e) => setHotelCheckIn(e.target.value)}
                    placeholder="Check-in"
                    className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <input
                    type="date"
                    value={hotelCheckOut}
                    onChange={(e) => setHotelCheckOut(e.target.value)}
                    placeholder="Check-out"
                    className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <button
                  onClick={handleHotelEstimate}
                  disabled={hotelLoading}
                  className="btn-primary"
                >
                  {hotelLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Get Estimate'}
                </button>
                {hotelEstimate && (
                  <div className="mt-4 p-4 bg-white rounded-lg">
                    <p className="text-2xl font-bold text-gray-900">
                      ${hotelEstimate.estimated_cost}
                    </p>
                    <p className="text-sm text-gray-600">Estimated hotel cost per night</p>
                  </div>
                )}
              </div>

              {/* Car Rental Estimate */}
              <div className="p-5 bg-green-50 rounded-lg border border-green-200">
                <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Car className="w-5 h-5 text-green-600" />
                  Car Rental Estimate
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  <input
                    type="text"
                    value={carLocation}
                    onChange={(e) => setCarLocation(e.target.value)}
                    placeholder="Location"
                    className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <input
                    type="date"
                    value={carPickupDate}
                    onChange={(e) => setCarPickupDate(e.target.value)}
                    placeholder="Pickup date"
                    className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <input
                    type="date"
                    value={carDropoffDate}
                    onChange={(e) => setCarDropoffDate(e.target.value)}
                    placeholder="Dropoff date"
                    className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <button
                  onClick={handleCarEstimate}
                  disabled={carLoading}
                  className="btn-primary"
                >
                  {carLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Get Estimate'}
                </button>
                {carEstimate && (
                  <div className="mt-4 p-4 bg-white rounded-lg">
                    <p className="text-2xl font-bold text-gray-900">
                      ${carEstimate.estimated_cost}
                    </p>
                    <p className="text-sm text-gray-600">Estimated car rental cost per day</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!activeTool && (
          <div className="text-center py-16">
            <div className="inline-block p-4 bg-indigo-100 rounded-full mb-4">
              <MapPin className="w-8 h-8 text-indigo-600" />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">
              Choose a planning tool
            </h3>
            <p className="text-gray-600">
              Select a tool above to start planning your trip
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
