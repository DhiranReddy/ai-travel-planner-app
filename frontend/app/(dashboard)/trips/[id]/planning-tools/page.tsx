'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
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
  Loader2,
  ExternalLink,
  MessageCircle,
  Send,
  Sparkles,
  RotateCcw,
  HandCoins,
  CheckCircle2,
  Luggage,
  CheckSquare,
  Square,
  Plus,
  X
} from 'lucide-react';
import { tripService } from '@/lib/trip-service';
import { externalApiService } from '@/lib/external-api-service';
import { mapsService } from '@/lib/maps-service';
import type { TripMapLocation } from '@/lib/maps-service';
import { chatbotService, ChatbotMessage, ChatDecisionSummary } from '@/lib/chatbot-service';
import { expenseService } from '@/lib/expense-service';
import { packingListService, type PackingItem } from '@/lib/packing-list-service';
import { itineraryService, type Itinerary } from '@/lib/itinerary-service';
import { formatCurrency } from '@/lib/currency';
import { logger } from '@/lib/logger';
import { format } from 'date-fns';

const TripLocationsMap = dynamic(() => import('@/components/TripLocationsMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[420px] rounded-2xl border border-neutral-200 bg-white flex items-center justify-center text-neutral-500 text-sm">
      Loading map...
    </div>
  ),
});

export default function PlanningToolsPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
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
  const [distanceSource, setDistanceSource] = useState<'manual' | 'itinerary'>('manual');
  const [selectedItineraryDay, setSelectedItineraryDay] = useState<number>(1);
  const [origins, setOrigins] = useState<string[]>(['']);
  const [destinations, setDestinations] = useState<string[]>(['']);
  const [distanceMode, setDistanceMode] = useState<'driving' | 'walking' | 'transit' | 'bicycling'>('driving');
  const [distanceData, setDistanceData] = useState<any>(null);
  const [distanceLoading, setDistanceLoading] = useState(false);

  // Fetch itineraries for distance calculator
  const { data: itineraries } = useQuery({
    queryKey: ['trip-itineraries', tripId],
    queryFn: () => itineraryService.getTripItineraries(tripId),
    enabled: !!tripId,
  });
  const currentItinerary = itineraries?.[0];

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

  // Maps tool state
  const [mapData, setMapData] = useState<any>(null);
  const [mapLoading, setMapLoading] = useState(false);
  const [selectedMapDay, setSelectedMapDay] = useState<number | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);

  // Settlement tool state
  const [settlementData, setSettlementData] = useState<any>(null);
  const [settlementLoading, setSettlementLoading] = useState(false);

  // Packing tool state
  const [packingItems, setPackingItems] = useState<PackingItem[]>([]);
  const [packingSummary, setPackingSummary] = useState<any>(null);
  const [packingLoading, setPackingLoading] = useState(false);
  const [packingGenerating, setPackingGenerating] = useState(false);
  const [packingFilterCategory, setPackingFilterCategory] = useState<string>('all');
  const [showPackingAddForm, setShowPackingAddForm] = useState(false);
  const [packingCreatingItem, setPackingCreatingItem] = useState(false);
  const [packingNewItem, setPackingNewItem] = useState({
    item_name: '',
    category: 'clothing',
    quantity: 1,
    notes: '',
  });

  // Chatbot tool state
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatBootstrapping, setChatBootstrapping] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatbotMessage[]>([]);
  const [chatSuggestions, setChatSuggestions] = useState<string[]>([]);
  const [decisionSummary, setDecisionSummary] = useState<ChatDecisionSummary | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const safeWeatherForecast = Array.isArray(weatherData?.forecast) ? weatherData.forecast : [];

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

  const runToolAutoload = (id: string) => {
    if (autoRan.current.has(id)) return;
    autoRan.current.add(id);
    setTimeout(() => {
      if (id === 'weather') handleWeatherAutoSearch();
      if (id === 'maps') handleMapsAutoLoad();
      if (id === 'pricing') { handleFlightAutoEstimate(); handleHotelAutoEstimate(); handleCarAutoEstimate(); }
      if (id === 'settlement') handleSettlementLoad();
      if (id === 'packing') handlePackingLoad();
    }, 50);
  };

  // ── Open a tool and auto-run its primary query on first open ──────────────
  const handleToolSelect = (id: string) => {
    const opening = activeTool !== id;
    setActiveTool(opening ? id : null);
    if (!opening) return;
    runToolAutoload(id);
  };

  useEffect(() => {
    const requestedTool = searchParams.get('tool');
    if (!requestedTool) return;

    const allowed = new Set(['maps', 'weather', 'distance', 'places', 'pricing', 'packing', 'settlement', 'chatbot']);
    if (!allowed.has(requestedTool)) return;
    if (activeTool === requestedTool) return;

    setActiveTool(requestedTool);
    runToolAutoload(requestedTool);
  }, [searchParams, activeTool]);

  useEffect(() => {
    if (activeTool !== 'chatbot') return;

    let isCancelled = false;
    setChatBootstrapping(true);

    chatbotService.getHistory(tripId)
      .then((history) => {
        if (isCancelled) return;
        if (history.messages?.length) {
          setChatMessages(history.messages);
        } else {
          setChatMessages([
            {
              role: 'assistant',
              content: `Hey! I can help you plan ${trip?.name || 'this trip'}. Ask me about daily plans, budget ideas, routes, food spots, or what to pack.`
            }
          ]);
        }
        setDecisionSummary(history.decision_summary || null);
      })
      .catch((error) => {
        if (isCancelled) return;
        logger.error('Failed to load trip chatbot history', { component: 'PlanningTools', action: 'CHATBOT_LOAD_HISTORY' }, error);
      })
      .finally(() => {
        if (!isCancelled) setChatBootstrapping(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [activeTool, tripId, trip?.name]);

  useEffect(() => {
    if (!chatEndRef.current) return;
    chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  const handleChatClear = async () => {
    if (chatLoading || chatBootstrapping) return;

    setChatLoading(true);
    try {
      await chatbotService.clearHistory(tripId);
      setChatMessages([
        {
          role: 'assistant',
          content: `Hey! I can help you plan ${trip?.name || 'this trip'}. Ask me about daily plans, budget ideas, routes, food spots, or what to pack.`
        }
      ]);
      setChatSuggestions([]);
      setDecisionSummary(null);
    } catch (error) {
      logger.error('Failed to clear trip chatbot history', { component: 'PlanningTools', action: 'CHATBOT_CLEAR_HISTORY' }, error);
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatSend = async (presetMessage?: string) => {
    const messageToSend = (presetMessage ?? chatInput).trim();
    if (!messageToSend || chatLoading || chatBootstrapping) return;

    const currentHistory = [...chatMessages];
    const userMessage: ChatbotMessage = { role: 'user', content: messageToSend };

    setChatInput('');
    setChatMessages((prev) => [...prev, userMessage]);
    setChatLoading(true);

    try {
      const response = await chatbotService.sendMessage({
        message: messageToSend,
        trip_id: tripId,
        conversation_history: currentHistory.slice(-12),
      });

      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: response.reply || 'I could not generate a response right now.',
        },
      ]);
      setChatSuggestions(response.suggestions || []);
      setDecisionSummary(response.decision_summary || null);
      logger.info('Chatbot response received', { component: 'PlanningTools', action: 'CHATBOT_RESPONSE' });
    } catch (error) {
      logger.error('Failed to fetch chatbot response', { component: 'PlanningTools', action: 'CHATBOT_ERROR' }, error);
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'I ran into an issue while generating a response. Please try again in a moment.',
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleMapsLoad = async () => {
    setMapLoading(true);
    setMapError(null);
    try {
      const result = await mapsService.getTripLocations(tripId);
      setMapData(result);
      setSelectedMapDay(null);
      logger.info('Trip map locations fetched', { component: 'PlanningTools', action: 'MAP_LOCATIONS' });
    } catch (error) {
      logger.error('Failed to fetch map locations', { component: 'PlanningTools' }, error);
      const fallback = await buildClientFallbackMapData();
      if (fallback) {
        setMapData(fallback);
        setSelectedMapDay(null);
        setMapError('Backend map service is unavailable. Showing client-side fallback locations.');
      } else {
        setMapData(null);
        setMapError(extractErrorMessage(error));
      }
    } finally {
      setMapLoading(false);
    }
  };

  const extractErrorMessage = (error: unknown): string => {
    const e = error as any;
    const detail = e?.response?.data?.detail;
    if (typeof detail === 'string' && detail.trim()) return detail;
    if (typeof e?.message === 'string' && e.message.trim()) return e.message;
    return 'Unable to load map data right now.';
  };

  const geocodeLocationClientSide = async (query: string): Promise<{ latitude: number; longitude: number } | null> => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
        }
      );

      if (!response.ok) return null;

      const data = await response.json();
      if (!Array.isArray(data) || !data[0]) return null;

      const lat = Number(data[0].lat);
      const lon = Number(data[0].lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

      return { latitude: lat, longitude: lon };
    } catch {
      return null;
    }
  };

  const extractTripLocationCandidates = (): TripMapLocation[] => {
    if (!trip) return [];

    const candidates: TripMapLocation[] = [];
    const seen = new Set<string>();
    const destinationHint = trip.destination || trip.destinations?.[0] || '';

    const addCandidate = (name: string, kind: string, day?: number | null) => {
      const normalized = (name || '').trim();
      if (!normalized) return;

      const key = `${normalized.toLowerCase()}::${day ?? 'na'}`;
      if (seen.has(key)) return;
      seen.add(key);

      const query = destinationHint && !normalized.toLowerCase().includes(destinationHint.toLowerCase())
        ? `${normalized}, ${destinationHint}`
        : normalized;

      candidates.push({
        name: normalized,
        kind,
        day,
        map_url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
      });
    };

    (trip.destinations || []).forEach((d: string) => addCandidate(d, 'destination', null));

    if (Array.isArray((trip as any).itinerary_data)) {
      ((trip as any).itinerary_data as any[]).forEach((dayBlock: any, index: number) => {
        const day = Number(dayBlock?.day || index + 1);
        const activities = Array.isArray(dayBlock?.activities) ? dayBlock.activities : [];
        activities.forEach((activity: any) => {
          addCandidate(activity?.location || activity?.name || '', 'activity', Number.isFinite(day) ? day : index + 1);
        });
      });
    }

    return candidates.slice(0, 12);
  };

  const buildClientFallbackMapData = async () => {
    const candidates = extractTripLocationCandidates();
    if (!candidates.length) return null;

    const resolved = await Promise.all(
      candidates.map(async (candidate) => {
        const geo = await geocodeLocationClientSide(candidate.name);
        if (!geo) return candidate;
        return {
          ...candidate,
          latitude: geo.latitude,
          longitude: geo.longitude,
        };
      })
    );

    return {
      trip_id: tripId,
      trip_name: trip?.name || 'Current trip',
      has_coordinates: resolved.some((loc) => typeof loc.latitude === 'number' && typeof loc.longitude === 'number'),
      locations: resolved,
    };
  };

  const handleSettlementLoad = async () => {
    setSettlementLoading(true);
    try {
      const result = await expenseService.getTripSettlement(tripId);
      setSettlementData(result);
      logger.info('Trip settlement fetched', { component: 'PlanningTools', action: 'SETTLEMENT_FETCH' });
    } catch (error) {
      logger.error('Failed to fetch settlement data', { component: 'PlanningTools' }, error);
    } finally {
      setSettlementLoading(false);
    }
  };

  const handleSettlementComplete = async (fromParticipant: string, toParticipant: string, amount: number) => {
    try {
      await expenseService.completeSettlementTransfer(tripId, {
        from_participant: fromParticipant,
        to_participant: toParticipant,
        amount,
      });
      await handleSettlementLoad();
    } catch (error) {
      logger.error('Failed to complete settlement transfer', { component: 'PlanningTools' }, error);
    }
  };

  const handlePackingLoad = async () => {
    setPackingLoading(true);
    try {
      const [items, summary] = await Promise.all([
        packingListService.getTripPackingList(tripId),
        packingListService.getPackingListSummary(tripId),
      ]);
      setPackingItems(items);
      setPackingSummary(summary);
      logger.info('Trip packing list fetched', { component: 'PlanningTools', action: 'PACKING_FETCH' });
    } catch (error) {
      logger.error('Failed to fetch packing list', { component: 'PlanningTools' }, error);
    } finally {
      setPackingLoading(false);
    }
  };

  const handlePackingGenerate = async () => {
    setPackingGenerating(true);
    try {
      await packingListService.generatePackingList({ trip_id: tripId });
      await handlePackingLoad();
      logger.info('Trip packing list generated', { component: 'PlanningTools', action: 'PACKING_GENERATE' });
    } catch (error) {
      logger.error('Failed to generate packing list', { component: 'PlanningTools' }, error);
    } finally {
      setPackingGenerating(false);
    }
  };

  const handlePackingToggle = async (item: PackingItem) => {
    try {
      await packingListService.updatePackingItem(item.id, { is_packed: !item.is_packed });
      await handlePackingLoad();
    } catch (error) {
      logger.error('Failed to update packing item', { component: 'PlanningTools' }, error);
    }
  };

  const handlePackingCreateItem = async () => {
    const itemName = packingNewItem.item_name.trim();
    if (!itemName || packingCreatingItem) return;

    setPackingCreatingItem(true);
    try {
      await packingListService.createPackingItem({
        trip_id: tripId,
        category: packingNewItem.category,
        item_name: itemName,
        quantity: Math.max(1, Number(packingNewItem.quantity || 1)),
        notes: packingNewItem.notes.trim() || undefined,
        is_ai_suggested: false,
      });
      setPackingNewItem({ item_name: '', category: 'clothing', quantity: 1, notes: '' });
      setShowPackingAddForm(false);
      await handlePackingLoad();
    } catch (error) {
      logger.error('Failed to create packing item', { component: 'PlanningTools' }, error);
    } finally {
      setPackingCreatingItem(false);
    }
  };

  const visiblePackingItems = packingFilterCategory === 'all'
    ? packingItems
    : packingItems.filter((item) => item.category === packingFilterCategory);

  // Weather handlers
  const handleWeatherSearch = async () => {
    if (!weatherLocation.trim()) return;
    
    setWeatherLoading(true);
    try {
      const [current, forecast] = await Promise.all([
        externalApiService.getCurrentWeather({ location: weatherLocation }),
        externalApiService.getWeatherForecast({ location: weatherLocation })
      ]);

      const normalizedCurrent = {
        temperature: current?.temperature ?? (typeof current?.main?.temp === 'number' ? Math.round(current.main.temp) : undefined),
        conditions: current?.conditions ?? current?.weather?.[0]?.description,
        humidity: current?.humidity ?? current?.main?.humidity,
        wind_speed: current?.wind_speed ?? current?.wind?.speed,
      };

      const rawForecastList = Array.isArray(forecast)
        ? forecast
        : Array.isArray(forecast?.forecast)
          ? forecast.forecast
          : Array.isArray(forecast?.list)
            ? forecast.list
            : [];

      const normalizedForecast = rawForecastList
        .map((item: any) => {
          if (item?.dt_txt || item?.main || item?.weather) {
            return {
              date: item?.dt_txt ? String(item.dt_txt).split(' ')[0] : item?.date,
              temperature: item?.temperature ?? (typeof item?.main?.temp === 'number' ? Math.round(item.main.temp) : undefined),
              conditions: item?.conditions ?? item?.weather?.[0]?.description,
            };
          }

          return {
            date: item?.date,
            temperature: item?.temperature,
            conditions: item?.conditions,
          };
        })
        .filter((item: any) => item?.date)
        .slice(0, 5);

      setWeatherData({ current: normalizedCurrent, forecast: normalizedForecast });
      logger.info('Weather data fetched', { component: 'PlanningTools' });
    } catch (error) {
      logger.error('Failed to fetch weather', { component: 'PlanningTools' }, error);
    } finally {
      setWeatherLoading(false);
    }
  };

  // Distance calculator handlers
  const handleDistanceCalculation = async () => {
    let validOrigins: string[] = [];
    let validDestinations: string[] = [];

    if (distanceSource === 'manual') {
      validOrigins = origins.filter(o => o.trim());
      validDestinations = destinations.filter(d => d.trim());
    } else {
      if (!currentItinerary) {
        logger.warn('No itinerary found for distance calculation');
        return;
      }
      const day = currentItinerary.daily_schedule.find(d => d.day === selectedItineraryDay);
      if (!day || !day.activities || day.activities.length < 2) {
        logger.warn('Not enough activities on this day for distance calculation');
        setDistanceData(null);
        return;
      }
      let locations: string[] = [];
      
      // Get accommodation if available
      const hotel = currentItinerary.accommodations?.[0]?.name || currentItinerary.accommodations?.[0]?.address || 'Hotel';
      
      // Combine activities, attractions, and restaurants
      const activitiesLocations = (day.activities || []).map(a => a.location || a.activity).filter(Boolean);
      const attractionsLocations = (day.attractions || []).map(a => a.address || a.name).filter(Boolean);
      const restaurantsLocations = (day.restaurants || []).map(r => r.address || r.name).filter(Boolean);
      
      // In many cases the AI generated schedule might just have activities. We combine them all.
      const rawLocations = [...activitiesLocations, ...attractionsLocations, ...restaurantsLocations];
      
      // Remove duplicates
      const uniqueLocations = Array.from(new Set(rawLocations));
      
      if (uniqueLocations.length === 0) {
        logger.warn('Not enough places on this day for distance calculation');
        setDistanceData(null);
        return;
      }

      locations = [hotel, ...uniqueLocations, hotel];

      if (locations.length < 2) return;

      validOrigins = locations.slice(0, -1);
      validDestinations = locations.slice(1);
    }
    
    if (validOrigins.length === 0 || validDestinations.length === 0) return;

    setDistanceLoading(true);
    try {
      const result = await externalApiService.getDistanceMatrix({
        origins: validOrigins,
        destinations: validDestinations,
        mode: distanceMode
      });
      setDistanceData({ ...result, _source: distanceSource, _locations: distanceSource === 'itinerary' ? validOrigins.concat(validDestinations.slice(-1)) : undefined });
      logger.info('Distance calculated', { component: 'PlanningTools', source: distanceSource });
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
  const handleMapsAutoLoad = () => { handleMapsLoad(); };
  const handleFlightAutoEstimate = () => { if (flightOrigin && flightDestination && flightDate)         handleFlightEstimate(); };
  const handleHotelAutoEstimate  = () => { if (hotelLocation && hotelCheckIn && hotelCheckOut)          handleHotelEstimate(); };
  const handleCarAutoEstimate    = () => { if (carLocation && carPickupDate && carDropoffDate)           handleCarEstimate(); };

  // shared input / button classes
  const inp = 'w-full bg-white border border-neutral-200 text-neutral-900 text-sm placeholder-neutral-600 rounded-xl px-4 py-2.5 focus:outline-none focus:border-neutral-500 transition-colors';
  const btn = 'inline-flex items-center gap-2 bg-white text-neutral-900 border border-neutral-200 px-5 py-2.5 rounded-full text-sm font-semibold hover:bg-neutral-200 transition-colors disabled:opacity-40';
  const ghostBtn = 'text-xs text-neutral-500 hover:text-neutral-900 transition-colors';

  if (tripLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-neutral-100 border-t-white" />
      </div>
    );
  }

  const tools = [
    { id: 'maps',     label: 'Map View', sub: 'See trip locations and routes',          icon: Navigation, dot: 'bg-cyan-500/15 text-cyan-400'      },
    { id: 'weather',  label: 'Weather',  sub: 'Check current weather and forecast',    icon: Cloud,      dot: 'bg-sky-500/15 text-sky-400'      },
    { id: 'distance', label: 'Distance', sub: 'Calculate distances between locations',  icon: Route,      dot: 'bg-emerald-500/15 text-emerald-400' },
    { id: 'places',   label: 'Places',   sub: 'Find restaurants, attractions & more',   icon: Search,     dot: 'bg-violet-500/15 text-violet-400'  },
    { id: 'pricing',  label: 'Pricing',  sub: 'Estimate travel costs',                  icon: DollarSign, dot: 'bg-amber-500/15 text-amber-400'    },
    { id: 'packing',  label: 'Packing',  sub: 'Build and track your packing checklist', icon: Luggage,    dot: 'bg-indigo-500/15 text-indigo-400'   },
    { id: 'settlement', label: 'Settlement', sub: 'See who owes whom and next actions', icon: HandCoins, dot: 'bg-emerald-500/15 text-emerald-400' },
    { id: 'chatbot',  label: 'AI Chat',  sub: 'Ask trip questions and get smart advice', icon: MessageCircle, dot: 'bg-[#C05C38]/10 text-[#C05C38]' },
  ];

  return (
    <div className="space-y-6 animate-fade-in">

      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-4">
          <button onClick={() => router.push(`/trips/${tripId}`)}
            className="p-2 hover:bg-white rounded-xl transition-colors">
            <ArrowLeft className="w-5 h-5 text-neutral-500" />
          </button>
          <div>
            <h1 className="text-2xl font-semibold text-neutral-900">Planning Tools</h1>
            {trip && <p className="text-sm text-neutral-500 mt-0.5">{trip.name}</p>}
          </div>
        </div>
      </div>

      {/* Tool selector */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-8 gap-3">
        {tools.map(({ id, label, sub, icon: Icon, dot }) => (
          <button
            key={id}
            onClick={() => handleToolSelect(id)}
            className={`text-left p-5 rounded-2xl border transition-all ${
              activeTool === id
                ? 'border-neutral-600 bg-white'
                : 'border-neutral-100 bg-white hover:border-neutral-200 hover:bg-white/60'
            }`}
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-4 ${dot}`}>
              <Icon className="w-4 h-4" />
            </div>
            <p className="text-sm font-medium text-neutral-900 mb-1">{label}</p>
            <p className="text-xs text-neutral-500 leading-snug">{sub}</p>
          </button>
        ))}
      </div>

      {/* ── Maps ─────────────────────────────────────────────────────────── */}
      {activeTool === 'maps' && (
        <div className="bg-white border border-neutral-100 rounded-2xl p-6 md:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                <Navigation className="w-4 h-4 text-cyan-400" /> Trip Map View
              </h2>
              <p className="text-xs text-neutral-500 mt-1.5">Browse saved destinations and jump directly into map navigation.</p>
            </div>
            <button onClick={handleMapsLoad} className={btn}>
              {mapLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Refresh'}
            </button>
          </div>

          {mapLoading && (
            <div className="flex items-center gap-2 text-sm text-neutral-500 bg-white/70 border border-neutral-200 rounded-xl px-4 py-3">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading map locations...
            </div>
          )}

          {!mapLoading && mapData && (
            <>
              {mapError && (
                <div className="bg-amber-500/10 border border-amber-400/30 rounded-xl px-4 py-3 text-xs text-amber-200">
                  {mapError}
                </div>
              )}

              {(() => {
                const allLocations: TripMapLocation[] = mapData.locations || [];
                const uniqueDays = Array.from(
                  new Set(
                    allLocations
                      .map((loc) => loc.day)
                      .filter((day): day is number => typeof day === 'number')
                  )
                ).sort((a, b) => a - b);

                const filteredLocations =
                  selectedMapDay === null
                    ? allLocations
                    : allLocations.filter((loc) => loc.day === selectedMapDay);

                const mappableLocations = filteredLocations.filter(
                  (loc) => typeof loc.latitude === 'number' && typeof loc.longitude === 'number'
                );

                return (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => setSelectedMapDay(null)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                          selectedMapDay === null
                            ? 'bg-white text-neutral-900 border border-neutral-200 border-white'
                            : 'border-neutral-200 text-neutral-500 hover:border-neutral-500 hover:text-neutral-900'
                        }`}
                      >
                        All Days
                      </button>
                      {uniqueDays.map((day) => (
                        <button
                          key={`map-day-${day}`}
                          onClick={() => setSelectedMapDay(day)}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                            selectedMapDay === day
                              ? 'bg-white text-neutral-900 border border-neutral-200 border-white'
                              : 'border-neutral-200 text-neutral-500 hover:border-neutral-500 hover:text-neutral-900'
                          }`}
                        >
                          Day {day}
                        </button>
                      ))}
                    </div>

                    {mappableLocations.length > 0 ? (
                      <TripLocationsMap locations={mappableLocations} />
                    ) : (
                      <div className="w-full h-[220px] rounded-2xl border border-dashed border-neutral-200 bg-white/60 flex items-center justify-center text-center px-6">
                        <p className="text-xs text-neutral-500">No geocoded coordinates available for the selected day. Try another day or refresh map data.</p>
                      </div>
                    )}

                    <p className="text-xs text-neutral-500">
                      Showing {filteredLocations.length} location{filteredLocations.length !== 1 ? 's' : ''}
                      {selectedMapDay !== null ? ` for Day ${selectedMapDay}` : ' across all days'}.
                    </p>

                    {(filteredLocations || []).length > 0 ? (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                        {filteredLocations.map((loc: any, idx: number) => {
                          const hasCoordinates = typeof loc.latitude === 'number' && typeof loc.longitude === 'number';

                          return (
                            <div
                              key={`${loc.name}-${idx}`}
                              className="bg-white/80 border border-neutral-200 rounded-xl p-4 flex flex-col gap-3"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-neutral-900 truncate">{loc.name}</p>
                                  <p className="text-xs text-neutral-500 mt-1">
                                    {loc.kind}
                                    {loc.day ? ` • Day ${loc.day}` : ''}
                                  </p>
                                </div>
                                <span className={`shrink-0 text-[11px] px-2.5 py-1 rounded-full border ${hasCoordinates ? 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10' : 'text-amber-300 border-amber-400/30 bg-amber-500/10'}`}>
                                  {hasCoordinates ? 'Coordinates ready' : 'Approximate location'}
                                </span>
                              </div>

                              <div className="text-xs text-neutral-500 flex items-center gap-2">
                                <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                                <span className="truncate">
                                  {hasCoordinates
                                    ? `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}`
                                    : 'Coordinates unavailable'}
                                </span>
                              </div>

                              <a
                                href={loc.map_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center justify-center gap-2 bg-white text-neutral-900 border border-neutral-200 px-4 py-2.5 rounded-full text-xs font-semibold hover:bg-neutral-200 transition-colors self-start"
                              >
                                Open in Maps <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="bg-white/70 border border-dashed border-neutral-200 rounded-xl p-8 text-center space-y-2">
                        <p className="text-sm font-semibold text-neutral-900">No map locations found for this selection</p>
                        <p className="text-xs text-neutral-500">Try another day filter or refresh map data.</p>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="bg-gradient-to-b from-cyan-500/10 to-neutral-800 border border-cyan-400/20 rounded-xl p-4">
                  <p className="text-xs text-cyan-200/80 mb-1">Locations</p>
                  <p className="text-2xl font-semibold text-neutral-900">{mapData.locations?.length ?? 0}</p>
                </div>
                <div className="bg-gradient-to-b from-emerald-500/10 to-neutral-800 border border-emerald-400/20 rounded-xl p-4">
                  <p className="text-xs text-emerald-200/80 mb-1">Coordinates</p>
                  <p className="text-2xl font-semibold text-neutral-900">{mapData.has_coordinates ? 'Available' : 'Limited'}</p>
                </div>
                <div className="bg-gradient-to-b from-violet-500/10 to-neutral-800 border border-violet-400/20 rounded-xl p-4">
                  <p className="text-xs text-violet-200/80 mb-1">Trip</p>
                  <p className="text-sm font-semibold text-neutral-900 truncate">{mapData.trip_name || 'Current trip'}</p>
                </div>
              </div>
            </>
          )}

          {!mapLoading && !mapData && (
            <div className="bg-white/70 border border-dashed border-neutral-200 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-neutral-900">Map data is not loaded</p>
              <p className="text-xs text-neutral-500">
                {mapError ? `Reason: ${mapError}` : 'Press refresh to fetch location details for this trip.'}
              </p>
              <button onClick={handleMapsLoad} className={btn}>Load Map Data</button>
            </div>
          )}
        </div>
      )}

      {/* ── Weather ─────────────────────────────────────────────────────── */}
      {activeTool === 'weather' && (
        <div className="bg-white border border-neutral-100 rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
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
                  <div key={label} className="bg-white rounded-xl p-4">
                    <p className="text-xs text-neutral-500 mb-1">{label}</p>
                    <p className="text-lg font-semibold text-neutral-900">{value}</p>
                  </div>
                ))}
              </div>

              {safeWeatherForecast.length > 0 && (
                <>
                  <p className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">5-Day Forecast</p>
                  <div className="grid grid-cols-5 gap-2">
                    {safeWeatherForecast.map((day: any, i: number) => (
                      <div key={i} className="bg-white rounded-xl p-3 text-center">
                        <p className="text-xs text-neutral-500 mb-2">{day.date}</p>
                        <p className="text-xl font-bold text-neutral-900 mb-1">{day.temperature}°</p>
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
        <div className="bg-white border border-neutral-100 rounded-2xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
            <Route className="w-4 h-4 text-emerald-400" /> Distance Calculator
          </h2>

          <div className="flex border border-neutral-200 rounded-lg overflow-hidden w-fit">
            <button
              onClick={() => setDistanceSource('manual')}
              className={`px-4 py-2 text-sm font-medium transition-colors ${distanceSource === 'manual' ? 'bg-emerald-50 text-emerald-700' : 'bg-white text-neutral-600 hover:bg-neutral-50'}`}
            >
              Manual Entry
            </button>
            <button
              onClick={() => setDistanceSource('itinerary')}
              className={`px-4 py-2 text-sm font-medium border-l border-neutral-200 transition-colors ${distanceSource === 'itinerary' ? 'bg-emerald-50 text-emerald-700' : 'bg-white text-neutral-600 hover:bg-neutral-50'}`}
            >
              From Itinerary
            </button>
          </div>

          {distanceSource === 'manual' ? (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <p className="text-xs font-medium text-neutral-500">Starting Points</p>
                {origins.map((o, i) => (
                  <input key={i} type="text" value={o} placeholder={`Origin ${i + 1}`}
                    onChange={(e) => { const n = [...origins]; n[i] = e.target.value; setOrigins(n); }}
                    className={inp} />
                ))}
                <button onClick={() => setOrigins([...origins, ''])} className={ghostBtn}>+ Add origin</button>
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-neutral-500">Destinations</p>
                {destinations.map((d, i) => (
                  <input key={i} type="text" value={d} placeholder={`Destination ${i + 1}`}
                    onChange={(e) => { const n = [...destinations]; n[i] = e.target.value; setDestinations(n); }}
                    className={inp} />
                ))}
                <button onClick={() => setDestinations([...destinations, ''])} className={ghostBtn}>+ Add destination</button>
              </div>
            </div>
          ) : (
            <div className="bg-neutral-50 rounded-xl p-4 border border-neutral-200 space-y-4">
              {!currentItinerary ? (
                <p className="text-sm text-neutral-500 text-center py-4">No itinerary generated for this trip yet.</p>
              ) : (
                <>
                  <div>
                    <p className="text-xs font-medium text-neutral-500 mb-2">Select Day</p>
                    <div className="flex flex-wrap gap-2">
                      {currentItinerary.daily_schedule.map((day) => (
                        <button
                          key={day.day}
                          onClick={() => setSelectedItineraryDay(day.day)}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                            selectedItineraryDay === day.day
                              ? 'bg-neutral-900 text-white border-neutral-900'
                              : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-400'
                          }`}
                        >
                          Day {day.day}
                        </button>
                      ))}
                    </div>
                  </div>
                  {(() => {
                    const day = currentItinerary.daily_schedule.find(d => d.day === selectedItineraryDay);
                    if (!day) return null;
                    
                    const hotel = currentItinerary.accommodations?.[0]?.name || currentItinerary.accommodations?.[0]?.address || 'Hotel';
                    const activitiesLocs = (day.activities || []).map(a => a.location || a.activity).filter(Boolean);
                    const attractionsLocs = (day.attractions || []).map(a => a.address || a.name).filter(Boolean);
                    const restaurantsLocs = (day.restaurants || []).map(r => r.address || r.name).filter(Boolean);
                    const uniqueLocs = Array.from(new Set([...activitiesLocs, ...attractionsLocs, ...restaurantsLocs]));
                    const locations = [hotel, ...uniqueLocs, hotel];

                    return (
                      <div className="text-xs text-neutral-500">
                        {locations.length > 2 
                          ? `Will calculate travel times for ${locations.length} stops: ${locations.join(' → ')}`
                          : 'Not enough locations on this day.'}
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          )}

          <div className="flex items-center gap-3">
            <select value={distanceMode} onChange={(e) => setDistanceMode(e.target.value as any)}
              className="bg-white border border-neutral-200 text-neutral-900 text-sm rounded-xl px-4 py-2.5 focus:outline-none focus:border-neutral-500 transition-colors">
              <option value="driving">Driving</option>
              <option value="walking">Walking</option>
              <option value="transit">Transit</option>
              <option value="bicycling">Bicycling</option>
            </select>
            <button 
              onClick={handleDistanceCalculation} 
              disabled={distanceLoading || (distanceSource === 'itinerary' && !currentItinerary)} 
              className={btn}
            >
              {distanceLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Calculate'}
            </button>
          </div>

          {distanceData && (
            <div className="bg-white rounded-xl p-4 border border-neutral-100 shadow-sm">
              <p className="text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-4">Results</p>
              
              {distanceData.status && distanceData.status !== 'OK' ? (
                <div className="bg-red-50 text-red-600 p-4 rounded-xl text-sm border border-red-100">
                  <p className="font-semibold mb-1">API Error: {distanceData.status}</p>
                  <p>{distanceData.error_message || 'Could not calculate distances due to an API error. Check your API key.'}</p>
                </div>
              ) : distanceData._source === 'itinerary' && distanceData._locations ? (
                <div className="space-y-6">
                  {distanceData._locations.slice(0, -1).map((loc: string, i: number) => {
                    const dest = distanceData._locations[i + 1];
                    const element = distanceData.rows?.[i]?.elements?.[i]; 
                    const status = element?.status;
                    const distance = element?.distance?.text;
                    const duration = element?.duration?.text;

                    return (
                      <div key={i} className="relative">
                        <div className="flex items-start gap-4 relative z-10">
                          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold text-xs mt-1 border-2 border-white shadow-sm">
                            {i + 1}
                          </div>
                          <div className="flex-1 bg-neutral-50 rounded-xl p-3 border border-neutral-100">
                            <div className="flex justify-between items-start mb-2">
                              <p className="text-sm font-semibold text-neutral-900">{loc}</p>
                            </div>
                            <div className="flex items-center gap-3 text-xs text-neutral-500 font-medium bg-white rounded-lg p-2 border border-neutral-200/60 shadow-sm w-fit">
                              <span className="flex items-center gap-1.5">
                                {distanceMode === 'driving' && <Car className="w-3.5 h-3.5 text-neutral-400" />}
                                {distanceMode === 'walking' && <MapPin className="w-3.5 h-3.5 text-neutral-400" />}
                                {distanceMode === 'transit' && <MapPin className="w-3.5 h-3.5 text-neutral-400" />}
                                {distanceMode === 'bicycling' && <MapPin className="w-3.5 h-3.5 text-neutral-400" />}
                                {status === 'OK' ? distance : 'N/A'}
                              </span>
                              <span className="text-neutral-300">|</span>
                              <span className="text-neutral-700">{status === 'OK' ? duration : 'Route not found'}</span>
                            </div>
                          </div>
                        </div>
                        {/* Connecting line */}
                        <div className="absolute left-4 top-8 bottom-[-24px] w-0.5 bg-neutral-200 z-0"></div>
                      </div>
                    );
                  })}
                  
                  {/* Final Destination */}
                  <div className="flex items-start gap-4 relative z-10 pt-2">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-neutral-800 text-white flex items-center justify-center font-bold text-xs border-2 border-white shadow-sm">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="flex-1 bg-white rounded-xl p-3 border border-neutral-100">
                      <p className="text-sm font-semibold text-neutral-900">{distanceData._locations[distanceData._locations.length - 1]}</p>
                      <p className="text-xs text-neutral-500">End of day route</p>
                    </div>
                  </div>
                </div>
              ) : (
                <pre className="text-xs text-neutral-600 overflow-auto">{JSON.stringify(distanceData, null, 2)}</pre>
              )}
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
          <div className="bg-white border border-neutral-100 rounded-2xl p-6 space-y-5">
            <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
              <Search className="w-4 h-4 text-violet-400" /> Find Places
            </h2>

            {/* Preset chips seeded from destination */}
            {presets.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {presets.map((p) => (
                  <button key={p} onClick={() => runSearch(p)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      placeQuery === p
                        ? 'bg-white text-neutral-900 border border-neutral-200 border-white'
                        : 'border-neutral-200 text-neutral-500 hover:border-neutral-500 hover:text-neutral-900'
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
                    <div key={i} className="bg-white border border-neutral-200 rounded-xl p-4">
                      <p className="text-sm font-semibold text-neutral-900 mb-1">{place.name}</p>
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
        <div className="bg-white border border-neutral-100 rounded-2xl p-6 space-y-6">
          <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-amber-400" /> Cost Estimates
          </h2>

          {/* Flight */}
          <div className="bg-white/50 border border-neutral-100 rounded-2xl p-5 space-y-4">
            <p className="text-sm font-semibold text-neutral-900 flex items-center gap-2"><Plane className="w-4 h-4 text-amber-400" /> Flight Estimate</p>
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
              <div className="bg-white rounded-xl p-4">
                <p className="text-2xl font-bold text-neutral-900">${flightEstimate.estimated_cost}</p>
                <p className="text-xs text-neutral-500 mt-1">Estimated flight cost</p>
              </div>
            )}
          </div>

          {/* Hotel */}
          <div className="bg-white/50 border border-neutral-100 rounded-2xl p-5 space-y-4">
            <p className="text-sm font-semibold text-neutral-900 flex items-center gap-2"><Hotel className="w-4 h-4 text-sky-400" /> Hotel Estimate</p>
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
              <div className="bg-white rounded-xl p-4">
                <p className="text-2xl font-bold text-neutral-900">${hotelEstimate.estimated_cost}</p>
                <p className="text-xs text-neutral-500 mt-1">Estimated hotel cost per night</p>
              </div>
            )}
          </div>

          {/* Car */}
          <div className="bg-white/50 border border-neutral-100 rounded-2xl p-5 space-y-4">
            <p className="text-sm font-semibold text-neutral-900 flex items-center gap-2"><Car className="w-4 h-4 text-emerald-400" /> Car Rental Estimate</p>
            <div className="grid md:grid-cols-3 gap-3">
              <input type="text" value={carLocation}   onChange={(e) => setCarLocation(e.target.value)}   placeholder="Location"    className={inp} />
              <input type="date" value={carPickupDate} onChange={(e) => setCarPickupDate(e.target.value)} className={inp} />
              <input type="date" value={carDropoffDate}onChange={(e) => setCarDropoffDate(e.target.value)}className={inp} />
            </div>
            <button onClick={handleCarEstimate} disabled={carLoading} className={btn}>
              {carLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Get Estimate'}
            </button>
            {carEstimate && (
              <div className="bg-white rounded-xl p-4">
                <p className="text-2xl font-bold text-neutral-900">${carEstimate.estimated_cost}</p>
                <p className="text-xs text-neutral-500 mt-1">Estimated car rental cost per day</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── AI Chatbot ───────────────────────────────────────────────────── */}
      {activeTool === 'chatbot' && (
        <div className="bg-white border border-neutral-100 rounded-3xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-[#C05C38]" /> AI Travel Assistant
              </h2>
              <p className="text-xs text-neutral-500 mt-1">Ask for itinerary ideas, budget tuning, local food picks, and packing suggestions.</p>
            </div>
            <div className="flex items-center gap-3 self-start sm:self-auto">
              <div className="text-[11px] px-2.5 py-1 rounded-full border border-[#C05C38]/20 bg-[#FAF6EE] text-[#C05C38] font-medium">
                Trip-aware
              </div>
              <button
                onClick={handleChatClear}
                disabled={chatLoading || chatBootstrapping}
                className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500 hover:text-neutral-900 transition-colors disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Clear memory
              </button>
            </div>
          </div>

          {(chatSuggestions.length > 0 || chatMessages.length <= 1) && (
            <div className="flex flex-wrap gap-2">
              {(chatSuggestions.length > 0
                ? chatSuggestions
                : [
                    'Build a 3-day plan for our first destination',
                    'How can we reduce costs by 15 percent?',
                    'What are the best local foods to try?',
                    'Create a weather-ready packing checklist',
                  ]
              ).map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => handleChatSend(suggestion)}
                  disabled={chatLoading || chatBootstrapping}
                  className="px-3 py-1.5 rounded-full text-xs font-medium border border-neutral-200 text-neutral-600 hover:border-neutral-500 hover:text-neutral-900 transition-colors disabled:opacity-40"
                >
                  <span className="inline-flex items-center gap-1.5"><Sparkles className="w-3 h-3 text-[#C05C38]" /> {suggestion}</span>
                </button>
              ))}
            </div>
          )}

          {decisionSummary && (
            <div className="flex flex-wrap gap-2">
              {decisionSummary.budget_notes && (
                <span className="text-[11px] px-2 py-1 rounded-full bg-amber-500/10 border border-amber-400/30 text-amber-600 font-medium">
                  Budget noted
                </span>
              )}
              {(decisionSummary.must_visit || []).slice(0, 3).map((item) => (
                <span key={`must-${item}`} className="text-[11px] px-2 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/30 text-emerald-600 font-medium">
                  Must visit: {item}
                </span>
              ))}
              {(decisionSummary.avoid || []).slice(0, 2).map((item) => (
                <span key={`avoid-${item}`} className="text-[11px] px-2 py-1 rounded-full bg-rose-500/10 border border-rose-400/30 text-rose-600 font-medium">
                  Avoid: {item}
                </span>
              ))}
            </div>
          )}

          <div className="bg-[#FAF6EE]/60 border border-neutral-100 rounded-3xl h-[420px] overflow-y-auto p-4 space-y-3">
            {chatBootstrapping && (
              <div className="flex justify-start">
                <div className="bg-white border border-neutral-200 rounded-2xl px-4 py-3 text-sm text-neutral-600 inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#C05C38]" /> Loading memory...
                </div>
              </div>
            )}

            {chatMessages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center px-4">
                <div>
                  <p className="text-sm font-medium text-neutral-900 mb-1">No messages yet</p>
                  <p className="text-xs text-neutral-500">Start a conversation with your travel assistant.</p>
                </div>
              </div>
            ) : (
              chatMessages.map((msg, index) => (
                <div
                  key={`${msg.role}-${index}`}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#C05C38] text-white rounded-tr-none shadow-sm'
                        : 'bg-white border border-neutral-200/80 text-neutral-800 rounded-tl-none shadow-[0_2px_8px_rgba(0,0,0,0.01)]'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))
            )}

            {chatLoading && (
              <div className="flex justify-start">
                <div className="bg-white border border-neutral-200 rounded-2xl px-4 py-3 text-sm text-neutral-600 inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#C05C38]" /> Thinking...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="flex gap-3">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleChatSend()}
              placeholder="Ask anything about this trip..."
              className={inp}
              disabled={chatLoading || chatBootstrapping}
            />
            <button
              onClick={() => handleChatSend()}
              disabled={chatLoading || chatBootstrapping || !chatInput.trim()}
              className="inline-flex items-center justify-center w-11 h-11 bg-[#C05C38] text-white rounded-xl hover:bg-[#A84A28] transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
            >
              {chatLoading ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Send className="w-4 h-4 text-white" />}
            </button>
          </div>
        </div>
      )}

      {/* ── Packing List ─────────────────────────────────────────────────── */}
      {activeTool === 'packing' && (
        <div className="bg-white border border-neutral-100 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                <Luggage className="w-4 h-4 text-indigo-400" /> Packing Checklist
              </h2>
              <p className="text-xs text-neutral-500 mt-1.5">Generate an AI starter list, then check off items as you pack.</p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={handlePackingGenerate} disabled={packingGenerating} className={btn}>
                {packingGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {packingItems.length > 0 ? 'Regenerate' : 'Generate'}
              </button>
              <button onClick={handlePackingLoad} disabled={packingLoading} className="inline-flex items-center gap-2 border border-neutral-200 text-neutral-600 hover:text-neutral-900 hover:bg-white px-4 py-2.5 rounded-full text-sm font-medium transition-colors disabled:opacity-40">
                {packingLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Refresh'}
              </button>
            </div>
          </div>

          {(packingSummary?.total_items ?? 0) > 0 && (
            <div className="bg-white border border-neutral-200 rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm text-neutral-600">Packed {packingSummary.packed_items} / {packingSummary.total_items}</p>
                <p className="text-sm font-semibold text-neutral-900">{Math.round(packingSummary.completion_percent ?? 0)}%</p>
              </div>
              <div className="h-2 bg-neutral-100 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${Math.round(packingSummary.completion_percent ?? 0)}%` }} />
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <label className="text-xs text-neutral-500">Category</label>
              <select
                value={packingFilterCategory}
                onChange={(e) => setPackingFilterCategory(e.target.value)}
                className="bg-white border border-neutral-200 text-neutral-900 text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-neutral-500"
              >
                <option value="all">All</option>
                <option value="clothing">Clothing</option>
                <option value="toiletries">Toiletries</option>
                <option value="electronics">Electronics</option>
                <option value="documents">Documents</option>
                <option value="accessories">Accessories</option>
                <option value="medications">Medications</option>
              </select>
            </div>
            <button
              onClick={() => setShowPackingAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs border border-neutral-200 text-neutral-600 hover:text-neutral-900 hover:bg-white px-3 py-1.5 rounded-lg transition-colors"
            >
              {showPackingAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {showPackingAddForm ? 'Close' : 'Add item'}
            </button>
          </div>

          {showPackingAddForm && (
            <div className="bg-white/70 border border-neutral-200 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={packingNewItem.item_name}
                  onChange={(e) => setPackingNewItem((prev) => ({ ...prev, item_name: e.target.value }))}
                  placeholder="Item name"
                  className={inp}
                />
                <select
                  value={packingNewItem.category}
                  onChange={(e) => setPackingNewItem((prev) => ({ ...prev, category: e.target.value }))}
                  className={inp}
                >
                  <option value="clothing">Clothing</option>
                  <option value="toiletries">Toiletries</option>
                  <option value="electronics">Electronics</option>
                  <option value="documents">Documents</option>
                  <option value="accessories">Accessories</option>
                  <option value="medications">Medications</option>
                </select>
                <input
                  type="number"
                  min="1"
                  value={packingNewItem.quantity}
                  onChange={(e) => setPackingNewItem((prev) => ({ ...prev, quantity: Number(e.target.value) || 1 }))}
                  placeholder="Quantity"
                  className={inp}
                />
                <input
                  type="text"
                  value={packingNewItem.notes}
                  onChange={(e) => setPackingNewItem((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Notes (optional)"
                  className={inp}
                />
              </div>
              <div className="flex justify-end">
                <button
                  onClick={handlePackingCreateItem}
                  disabled={packingCreatingItem || !packingNewItem.item_name.trim()}
                  className="inline-flex items-center gap-2 bg-white text-neutral-900 border border-neutral-200 px-4 py-2 rounded-full text-xs font-semibold hover:bg-neutral-200 transition-colors disabled:opacity-40"
                >
                  {packingCreatingItem ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Add to list
                </button>
              </div>
            </div>
          )}

          {packingLoading ? (
            <div className="flex items-center gap-2 text-sm text-neutral-500 bg-white/70 border border-neutral-200 rounded-xl px-4 py-3">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading packing list...
            </div>
          ) : visiblePackingItems.length > 0 ? (
            <div className="space-y-2">
              {visiblePackingItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => handlePackingToggle(item)}
                  className="w-full text-left bg-white border border-neutral-200 rounded-xl p-3 flex items-start gap-3 hover:bg-white/70 transition-colors"
                >
                  <div className="pt-0.5">
                    {item.is_packed ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Square className="w-4 h-4 text-neutral-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-medium ${item.is_packed ? 'text-neutral-500 line-through' : 'text-neutral-900'}`}>
                      {item.item_name}
                      {item.quantity > 1 ? ` x${item.quantity}` : ''}
                    </p>
                    <p className="text-xs text-neutral-500 mt-0.5 capitalize">{item.category}</p>
                    {item.notes && <p className="text-xs text-neutral-500 mt-0.5">{item.notes}</p>}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="bg-white/70 border border-dashed border-neutral-200 rounded-xl p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-neutral-900">No packing items found</p>
              <p className="text-xs text-neutral-500">
                {packingItems.length > 0
                  ? 'Try a different category filter or add a custom item.'
                  : 'Generate an AI packing list to start your checklist.'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── Settlement Assistant ─────────────────────────────────────────── */}
      {activeTool === 'settlement' && (
        <div className="bg-white border border-neutral-100 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                <HandCoins className="w-4 h-4 text-emerald-400" /> Settlement Assistant
              </h2>
              <p className="text-xs text-neutral-500 mt-1.5">Review balances and settle shared costs with the fewest payments.</p>
            </div>
            <button onClick={handleSettlementLoad} className={btn}>
              {settlementLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Refresh'}
            </button>
          </div>

          {settlementLoading && (
            <div className="flex items-center gap-2 text-sm text-neutral-500 bg-white/70 border border-neutral-200 rounded-xl px-4 py-3">
              <Loader2 className="w-4 h-4 animate-spin" /> Calculating settlement...
            </div>
          )}

          {!settlementLoading && settlementData && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs text-neutral-500 mb-1">Total Expenses</p>
                  <p className="text-lg font-semibold text-neutral-900">{formatCurrency(settlementData.total_expenses || 0, settlementData.currency || 'USD')}</p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs text-neutral-500 mb-1">Required Payments</p>
                  <p className="text-lg font-semibold text-neutral-900">{settlementData.settlements?.length ?? 0}</p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs text-neutral-500 mb-1">Status</p>
                  <p className="text-sm font-semibold text-neutral-900 inline-flex items-center gap-1.5">
                    {settlementData.is_settled ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <HandCoins className="w-4 h-4 text-amber-400" />}
                    {settlementData.is_settled ? 'Settled' : 'Pending transfers'}
                  </p>
                </div>
              </div>

              {settlementData.summary_text && (
                <div className="bg-white/60 border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs text-neutral-600">{settlementData.summary_text}</p>
                </div>
              )}

              {(settlementData.recommendations ?? []).length > 0 && (
                <div className="bg-emerald-950/20 border border-emerald-800/40 rounded-xl p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-200 uppercase tracking-wider">Recommended actions</p>
                  {(settlementData.recommendations ?? []).map((rec: string, idx: number) => (
                    <p key={`${rec}-${idx}`} className="text-xs text-emerald-100/90">• {rec}</p>
                  ))}
                </div>
              )}

              {(settlementData.settlements ?? []).length > 0 ? (
                <div className="space-y-2">
                  {(settlementData.settlements ?? []).map((entry: any, index: number) => (
                    <div key={`${entry.from_participant}-${entry.to_participant}-${index}`} className="bg-white border border-neutral-200 rounded-xl p-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm text-neutral-900 font-medium">{entry.from_name || entry.from_participant}{' -> '}{entry.to_name || entry.to_participant}</p>
                        {entry.note && <p className="text-xs text-neutral-500 mt-1">{entry.note}</p>}
                      </div>
                      <div className="text-right space-y-2">
                        <p className="text-sm font-semibold text-neutral-900">{formatCurrency(entry.amount || 0, entry.currency || settlementData.currency || 'USD')}</p>
                        <button
                          onClick={() => handleSettlementComplete(entry.from_participant, entry.to_participant, entry.amount)}
                          className="text-[11px] border border-neutral-200 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100/60 px-2.5 py-1 rounded-md transition-colors"
                        >
                          Mark settled
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white/70 border border-dashed border-neutral-200 rounded-xl p-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-neutral-900">No pending settlement transfers</p>
                  <p className="text-xs text-neutral-500">Everyone is currently balanced.</p>
                </div>
              )}
            </>
          )}

          {!settlementLoading && !settlementData && (
            <div className="bg-white/70 border border-dashed border-neutral-200 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-neutral-900">Settlement data is not loaded</p>
              <p className="text-xs text-neutral-500">Press refresh to calculate who owes whom for this trip.</p>
              <button onClick={handleSettlementLoad} className={btn}>Load Settlement</button>
            </div>
          )}
        </div>
      )}

      {/* Empty state */}
      {!activeTool && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center mb-4">
            <MapPin className="w-6 h-6 text-neutral-500" />
          </div>
          <p className="text-base font-medium text-neutral-900 mb-1">Choose a planning tool</p>
          <p className="text-sm text-neutral-500">Select one of the tools above to get started</p>
        </div>
      )}
    </div>
  );
}
