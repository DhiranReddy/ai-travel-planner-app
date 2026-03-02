'use client';

import { useState, useEffect, useRef } from 'react';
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
  // track which tools have already been auto-searched to avoid re-triggering
  const autoRan = useRef<Set<string>>(new Set());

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

  // ── Pre-fill all fields from trip data as soon as it loads ────────────────
  useEffect(() => {
    if (!trip) return;
    const dest = trip.destinations?.[0] || trip.destination || '';
    const origin = trip.origin || '';
    const startStr = trip.start_date ? format(new Date(trip.start_date), 'yyyy-MM-dd') : '';
    const endStr   = trip.end_date   ? format(new Date(trip.end_date),   'yyyy-MM-dd') : '';

    setWeatherLocation(dest);
    if (origin) setOrigins([origin]);
    if (dest)   setDestinations([dest]);
    if (origin) setFlightOrigin(origin);
    if (dest)   setFlightDestination(dest);
    if (startStr) setFlightDate(startStr);
    if (dest)   setHotelLocation(dest);
    if (startStr) setHotelCheckIn(startStr);
    if (endStr)   setHotelCheckOut(endStr);
    if (dest)   setCarLocation(dest);
    if (startStr) setCarPickupDate(startStr);
    if (endStr)   setCarDropoffDate(endStr);
  }, [trip]);

  // ── Open a tool and auto-run its primary query on first open ──────────────
  const handleToolSelect = (id: string) => {
    const opening = activeTool !== id;
    setActiveTool(opening ? id : null);
    if (!opening || autoRan.current.has(id)) return;
    autoRan.current.add(id);

    // Run immediately after state flush
    setTimeout(() => {
      if (id === 'weather') handleWeatherAutoSearch();
      if (id === 'pricing') { handleFlightAutoEstimate(); handleHotelAutoEstimate(); handleCarAutoEstimate(); }
    }, 50);
  };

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

  // ── Auto-search helpers (called on first tool open) ─────────────────────
  const handleWeatherAutoSearch  = () => { if (weatherLocation)                                        handleWeatherSearch(); };
  const handleFlightAutoEstimate = () => { if (flightOrigin && flightDestination && flightDate)         handleFlightEstimate(); };
  const handleHotelAutoEstimate  = () => { if (hotelLocation && hotelCheckIn && hotelCheckOut)          handleHotelEstimate(); };
  const handleCarAutoEstimate    = () => { if (carLocation && carPickupDate && carDropoffDate)           handleCarEstimate(); };

  // shared input / button classes
  const inp = 'w-full bg-neutral-800 border border-neutral-700 text-white text-sm placeholder-neutral-600 rounded-xl px-4 py-2.5 focus:outline-none focus:border-neutral-500 transition-colors';
  const btn = 'inline-flex items-center gap-2 bg-white text-black px-5 py-2.5 rounded-full text-sm font-semibold hover:bg-neutral-200 transition-colors disabled:opacity-40';
  const ghostBtn = 'text-xs text-neutral-500 hover:text-white transition-colors';

  if (tripLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-neutral-800 border-t-white" />
      </div>
    );
  }

  const tools = [
    { id: 'weather',  label: 'Weather',  sub: 'Check current weather and forecast',    icon: Cloud,      dot: 'bg-sky-500/15 text-sky-400'      },
    { id: 'distance', label: 'Distance', sub: 'Calculate distances between locations',  icon: Route,      dot: 'bg-emerald-500/15 text-emerald-400' },
    { id: 'places',   label: 'Places',   sub: 'Find restaurants, attractions & more',   icon: Search,     dot: 'bg-violet-500/15 text-violet-400'  },
    { id: 'pricing',  label: 'Pricing',  sub: 'Estimate travel costs',                  icon: DollarSign, dot: 'bg-amber-500/15 text-amber-400'    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">

      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-4">
          <button onClick={() => router.push(`/trips/${tripId}`)}
            className="p-2 hover:bg-neutral-800 rounded-xl transition-colors">
            <ArrowLeft className="w-5 h-5 text-neutral-400" />
          </button>
          <div>
            <h1 className="text-2xl font-semibold text-white">Planning Tools</h1>
            {trip && <p className="text-sm text-neutral-500 mt-0.5">{trip.name}</p>}
          </div>
        </div>
      </div>

      {/* Tool selector */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tools.map(({ id, label, sub, icon: Icon, dot }) => (
          <button
            key={id}
            onClick={() => handleToolSelect(id)}
            className={`text-left p-5 rounded-2xl border transition-all ${
              activeTool === id
                ? 'border-neutral-600 bg-neutral-800'
                : 'border-neutral-800 bg-neutral-900 hover:border-neutral-700 hover:bg-neutral-800/60'
            }`}
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-4 ${dot}`}>
              <Icon className="w-4 h-4" />
            </div>
            <p className="text-sm font-medium text-white mb-1">{label}</p>
            <p className="text-xs text-neutral-500 leading-snug">{sub}</p>
          </button>
        ))}
      </div>

      {/* ── Weather ─────────────────────────────────────────────────────── */}
      {activeTool === 'weather' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Cloud className="w-4 h-4 text-sky-400" /> Weather Forecast
          </h2>

          <div className="flex gap-3">
            <input type="text" value={weatherLocation} onChange={(e) => setWeatherLocation(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleWeatherSearch()}
              placeholder="e.g. Paris, France" className={inp} />
            <button onClick={handleWeatherSearch} disabled={weatherLoading || !weatherLocation.trim()} className={btn}>
              {weatherLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
            </button>
          </div>

          {weatherData && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: 'Temperature', value: `${weatherData.current?.temperature ?? 'N/A'}°` },
                  { label: 'Conditions',  value: weatherData.current?.conditions  ?? 'N/A' },
                  { label: 'Humidity',    value: `${weatherData.current?.humidity ?? 'N/A'}%` },
                  { label: 'Wind',        value: `${weatherData.current?.wind_speed ?? 'N/A'} mph` },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-neutral-800 rounded-xl p-4">
                    <p className="text-xs text-neutral-500 mb-1">{label}</p>
                    <p className="text-lg font-semibold text-white">{value}</p>
                  </div>
                ))}
              </div>

              {weatherData.forecast && (
                <>
                  <p className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">5-Day Forecast</p>
                  <div className="grid grid-cols-5 gap-2">
                    {weatherData.forecast.map((day: any, i: number) => (
                      <div key={i} className="bg-neutral-800 rounded-xl p-3 text-center">
                        <p className="text-xs text-neutral-500 mb-2">{day.date}</p>
                        <p className="text-xl font-bold text-white mb-1">{day.temperature}°</p>
                        <p className="text-[10px] text-neutral-500">{day.conditions}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Distance ────────────────────────────────────────────────────── */}
      {activeTool === 'distance' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <Route className="w-4 h-4 text-emerald-400" /> Distance Calculator
          </h2>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <p className="text-xs font-medium text-neutral-400">Starting Points</p>
              {origins.map((o, i) => (
                <input key={i} type="text" value={o} placeholder={`Origin ${i + 1}`}
                  onChange={(e) => { const n = [...origins]; n[i] = e.target.value; setOrigins(n); }}
                  className={inp} />
              ))}
              <button onClick={() => setOrigins([...origins, ''])} className={ghostBtn}>+ Add origin</button>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-neutral-400">Destinations</p>
              {destinations.map((d, i) => (
                <input key={i} type="text" value={d} placeholder={`Destination ${i + 1}`}
                  onChange={(e) => { const n = [...destinations]; n[i] = e.target.value; setDestinations(n); }}
                  className={inp} />
              ))}
              <button onClick={() => setDestinations([...destinations, ''])} className={ghostBtn}>+ Add destination</button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <select value={distanceMode} onChange={(e) => setDistanceMode(e.target.value as any)}
              className="bg-neutral-800 border border-neutral-700 text-white text-sm rounded-xl px-4 py-2.5 focus:outline-none focus:border-neutral-500 transition-colors">
              <option value="driving">Driving</option>
              <option value="walking">Walking</option>
              <option value="transit">Transit</option>
              <option value="bicycling">Bicycling</option>
            </select>
            <button onClick={handleDistanceCalculation} disabled={distanceLoading} className={btn}>
              {distanceLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Calculate'}
            </button>
          </div>

          {distanceData && (
            <div className="bg-neutral-800 rounded-xl p-4">
              <p className="text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-3">Results</p>
              <pre className="text-xs text-neutral-300 overflow-auto">{JSON.stringify(distanceData, null, 2)}</pre>
            </div>
          )}
        </div>
      )}

      {/* ── Places ──────────────────────────────────────────────────────── */}
      {activeTool === 'places' && (() => {
        const dest = trip?.destinations?.[0] || trip?.destination || '';
        const presets = dest ? [
          `Restaurants in ${dest}`,
          `Top attractions in ${dest}`,
          `Museums in ${dest}`,
          `Cafes in ${dest}`,
          `Parks in ${dest}`,
          `Nightlife in ${dest}`,
        ] : [];
        const runSearch = (q: string) => {
          setPlaceQuery(q);
          setPlacesLoading(true);
          externalApiService.searchPlaces({ query: q, location: dest, radius: 5000 })
            .then((r) => setPlacesData(r))
            .catch((e) => logger.error('Places search failed', { component: 'PlanningTools' }, e))
            .finally(() => setPlacesLoading(false));
        };
        return (
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-5">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Search className="w-4 h-4 text-violet-400" /> Find Places
            </h2>

            {/* Preset chips seeded from destination */}
            {presets.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {presets.map((p) => (
                  <button key={p} onClick={() => runSearch(p)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      placeQuery === p
                        ? 'bg-white text-black border-white'
                        : 'border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-white'
                    }`}>
                    {p}
                  </button>
                ))}
              </div>
            )}

            <div className="flex gap-3">
              <input type="text" value={placeQuery} onChange={(e) => setPlaceQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handlePlaceSearch()}
                placeholder="e.g. Italian restaurants in central Tokyo" className={inp} />
              <button onClick={handlePlaceSearch} disabled={placesLoading || !placeQuery.trim()} className={btn}>
                {placesLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
              </button>
            </div>

            {placesData && (
              <>
                <p className="text-xs text-neutral-500">Found {placesData.results?.length ?? 0} places</p>
                <div className="grid md:grid-cols-2 gap-3">
                  {placesData.results?.map((place: any, i: number) => (
                    <div key={i} className="bg-neutral-800 border border-neutral-700 rounded-xl p-4">
                      <p className="text-sm font-semibold text-white mb-1">{place.name}</p>
                      {place.address && <p className="text-xs text-neutral-500 mb-2 flex items-center gap-1"><MapPin className="w-3 h-3" />{place.address}</p>}
                      {place.rating  && <span className="text-xs text-amber-400">★ {place.rating}</span>}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        );
      })()}

      {/* ── Pricing ─────────────────────────────────────────────────────── */}
      {activeTool === 'pricing' && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-6">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-amber-400" /> Cost Estimates
          </h2>

          {/* Flight */}
          <div className="bg-neutral-800/50 border border-neutral-800 rounded-2xl p-5 space-y-4">
            <p className="text-sm font-semibold text-white flex items-center gap-2"><Plane className="w-4 h-4 text-amber-400" /> Flight Estimate</p>
            <div className="grid md:grid-cols-2 gap-3">
              <input type="text"   value={flightOrigin}      onChange={(e) => setFlightOrigin(e.target.value)}      placeholder="From (e.g. New York)"  className={inp} />
              <input type="text"   value={flightDestination} onChange={(e) => setFlightDestination(e.target.value)} placeholder="To (e.g. Paris)"       className={inp} />
              <input type="date"   value={flightDate}        onChange={(e) => setFlightDate(e.target.value)}        className={inp} />
              <input type="number" value={flightPassengers}  onChange={(e) => setFlightPassengers(Number(e.target.value))} min="1" placeholder="Passengers" className={inp} />
            </div>
            <button onClick={handleFlightEstimate} disabled={flightLoading} className={btn}>
              {flightLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Get Estimate'}
            </button>
            {flightEstimate && (
              <div className="bg-neutral-800 rounded-xl p-4">
                <p className="text-2xl font-bold text-white">${flightEstimate.estimated_cost}</p>
                <p className="text-xs text-neutral-500 mt-1">Estimated flight cost</p>
              </div>
            )}
          </div>

          {/* Hotel */}
          <div className="bg-neutral-800/50 border border-neutral-800 rounded-2xl p-5 space-y-4">
            <p className="text-sm font-semibold text-white flex items-center gap-2"><Hotel className="w-4 h-4 text-sky-400" /> Hotel Estimate</p>
            <div className="grid md:grid-cols-2 gap-3">
              <input type="text"   value={hotelLocation}  onChange={(e) => setHotelLocation(e.target.value)}  placeholder="Location"  className={inp} />
              <input type="number" value={hotelGuests}    onChange={(e) => setHotelGuests(Number(e.target.value))} min="1" placeholder="Guests" className={inp} />
              <input type="date"   value={hotelCheckIn}   onChange={(e) => setHotelCheckIn(e.target.value)}   className={inp} />
              <input type="date"   value={hotelCheckOut}  onChange={(e) => setHotelCheckOut(e.target.value)}  className={inp} />
            </div>
            <button onClick={handleHotelEstimate} disabled={hotelLoading} className={btn}>
              {hotelLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Get Estimate'}
            </button>
            {hotelEstimate && (
              <div className="bg-neutral-800 rounded-xl p-4">
                <p className="text-2xl font-bold text-white">${hotelEstimate.estimated_cost}</p>
                <p className="text-xs text-neutral-500 mt-1">Estimated hotel cost per night</p>
              </div>
            )}
          </div>

          {/* Car */}
          <div className="bg-neutral-800/50 border border-neutral-800 rounded-2xl p-5 space-y-4">
            <p className="text-sm font-semibold text-white flex items-center gap-2"><Car className="w-4 h-4 text-emerald-400" /> Car Rental Estimate</p>
            <div className="grid md:grid-cols-3 gap-3">
              <input type="text" value={carLocation}   onChange={(e) => setCarLocation(e.target.value)}   placeholder="Location"    className={inp} />
              <input type="date" value={carPickupDate} onChange={(e) => setCarPickupDate(e.target.value)} className={inp} />
              <input type="date" value={carDropoffDate}onChange={(e) => setCarDropoffDate(e.target.value)}className={inp} />
            </div>
            <button onClick={handleCarEstimate} disabled={carLoading} className={btn}>
              {carLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Get Estimate'}
            </button>
            {carEstimate && (
              <div className="bg-neutral-800 rounded-xl p-4">
                <p className="text-2xl font-bold text-white">${carEstimate.estimated_cost}</p>
                <p className="text-xs text-neutral-500 mt-1">Estimated car rental cost per day</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Empty state */}
      {!activeTool && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-14 h-14 rounded-2xl bg-neutral-800 flex items-center justify-center mb-4">
            <MapPin className="w-6 h-6 text-neutral-500" />
          </div>
          <p className="text-base font-medium text-white mb-1">Choose a planning tool</p>
          <p className="text-sm text-neutral-500">Select one of the tools above to get started</p>
        </div>
      )}
    </div>
  );
}
