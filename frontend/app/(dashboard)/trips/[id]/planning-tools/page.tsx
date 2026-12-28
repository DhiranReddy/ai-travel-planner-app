'use client';

import { ChatMarkdown } from '@/components/ChatMarkdown';
import { useState, useEffect, useEffectEvent, useRef } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Navigation, Cloud, Car, Search, Route, Loader2, ExternalLink, MessageCircle, Send, Sparkles, RotateCcw, HandCoins, CheckCircle2, Luggage, CheckSquare, Square, Plus, X, Trash2, ChevronRight, ChevronLeft } from 'lucide-react';
import { tripService } from '@/lib/trip-service';
import { externalApiService } from '@/lib/external-api-service';
import { mapsService } from '@/lib/maps-service';
import { TripMapLocation } from '@/lib/maps-service';
import { chatbotService, ChatbotMessage, ChatDecisionSummary } from '@/lib/chatbot-service';
import { expenseService } from '@/lib/expense-service';
import { packingListService, type PackingItem } from '@/lib/packing-list-service';
import { itineraryService } from '@/lib/itinerary-service';
import { formatCurrency } from '@/lib/currency';
import { timeRank } from '@/lib/stop-time';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';

const apiErrorMessage = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail?.toString() || fallback;

const TripLocationsMap = dynamic(() => import('@/components/TripLocationsMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[420px] rounded-2xl border border-neutral-200 bg-white flex items-center justify-center text-neutral-500 text-sm">
      Loading map...
    </div>
  ),
});

/**
 * A day's stops in time order, each with a label to show and a query to route by.
 * Starts and ends at the stay when the plan names one.
 */
function dayRoute(itinerary: any, dayNumber: number): Array<{ label: string; query: string }> {
  const day = itinerary?.daily_schedule?.find((d: any) => d.day === dayNumber);
  if (!day) return [];
  const stops = [
    ...(day.activities || []).map((a: any) => ({ when: a.time, label: a.activity || a.location, query: a.location || a.activity })),
    ...(day.attractions || []).map((a: any) => ({ when: a.best_time, label: a.name || a.address, query: a.address || a.name })),
    ...(day.restaurants || []).map((r: any) => ({ when: r.meal, label: r.name || r.address, query: r.address || r.name })),
  ]
    .filter((stop) => stop.query)
    .sort((a, b) => timeRank(a.when || '') - timeRank(b.when || ''));
  const seen = new Set<string>();
  const unique = stops.filter((stop) => !seen.has(stop.query) && seen.add(stop.query)).map(({ label, query }) => ({ label, query }));
  const stay = itinerary.accommodations?.[0];
  const home = stay?.name || stay?.address ? [{ label: stay.name || stay.address, query: stay.address || stay.name }] : [];
  return [...home, ...unique, ...home];
}

const LINKABLE_TOOLS = new Set(['maps', 'weather', 'distance', 'places', 'packing', 'settlement', 'chatbot']);

export default function PlanningToolsPage() {
  const params = useParams();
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
  const [weatherError, setWeatherError] = useState<string | null>(null);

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
  const [chatMessages, setChatMessages] = useState<ChatbotMessage[]>([]);
  const [chatSuggestions, setChatSuggestions] = useState<string[]>([]);
  const [decisionSummary, setDecisionSummary] = useState<ChatDecisionSummary | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const safeWeatherForecast = Array.isArray(weatherData?.forecast) ? weatherData.forecast : [];

  // ── Pre-fill all fields from trip data as soon as it loads ────────────────
  const [prefilledFrom, setPrefilledFrom] = useState<typeof trip>(undefined);
  if (trip && trip !== prefilledFrom) {
    setPrefilledFrom(trip);
    const dest = trip.destinations?.[0] || trip.destination || '';
    const origin = trip.origin || '';

    setWeatherLocation(dest);
    if (origin) setOrigins([origin]);
    if (dest)   setDestinations([dest]);
  }

  const chatHistory = useQuery({
    queryKey: ['chat-history', tripId],
    queryFn: () => chatbotService.getHistory(tripId).catch((error) => {
      logger.error('Failed to load trip chatbot history', { component: 'PlanningTools', action: 'CHATBOT_LOAD_HISTORY' }, error);
      throw error;
    }),
    enabled: activeTool === 'chatbot' && !!tripId,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const chatBootstrapping = chatHistory.isLoading;

  // Seed the conversation once history arrives (adjusting state during render).
  const [chatSeededFrom, setChatSeededFrom] = useState<typeof chatHistory.data>(undefined);
  if (chatHistory.data && chatHistory.data !== chatSeededFrom) {
    setChatSeededFrom(chatHistory.data);
    setChatMessages(chatHistory.data.messages?.length ? chatHistory.data.messages : [
      {
        role: 'assistant',
        content: `Hey! I can help you plan ${trip?.name || 'this trip'}. Ask me about daily plans, budget ideas, routes, food spots, or what to pack.`
      }
    ]);
    setDecisionSummary(chatHistory.data.decision_summary || null);
  }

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
      toast.error(apiErrorMessage(error, 'Couldn’t clear the chat. Try again.'));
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
      // Put the question back in the box so nothing typed is lost.
      setChatMessages(currentHistory);
      setChatInput(messageToSend);
      toast.error('The assistant didn’t answer. Your question is still in the box; send it again.');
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
      toast.error(apiErrorMessage(error, 'Couldn’t mark that payment. Try again.'));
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
      const res = await packingListService.generatePackingList({ trip_id: tripId });
      await handlePackingLoad();
      toast.success(res.items.length ? `Added ${res.items.length} ${res.items.length === 1 ? 'item' : 'items'}` : 'Your list already has everything we’d suggest');
      logger.info('Trip packing list generated', { component: 'PlanningTools', action: 'PACKING_GENERATE' });
    } catch (error) {
      logger.error('Failed to generate packing list', { component: 'PlanningTools' }, error);
      toast.error(apiErrorMessage(error, 'Couldn’t generate a packing list. Try again in a minute.'));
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
      toast.error(apiErrorMessage(error, 'Couldn’t update that item.'));
    }
  };

  const handlePackingDelete = async (item: PackingItem) => {
    setPackingItems((items) => items.filter((i) => i.id !== item.id));
    try {
      await packingListService.deletePackingItem(item.id);
      await handlePackingLoad();
    } catch (error) {
      logger.error('Failed to delete packing item', { component: 'PlanningTools' }, error);
      toast.error(apiErrorMessage(error, 'Couldn’t remove that item.'));
      await handlePackingLoad();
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
      toast.error(apiErrorMessage(error, 'Couldn’t add that item.'));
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
    setWeatherError(null);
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
      toast.error(apiErrorMessage(error, 'Weather is unavailable right now.'));
      setWeatherData(null);
      setWeatherError(extractErrorMessage(error));
    } finally {
      setWeatherLoading(false);
    }
  };

  // Distance calculator handlers
  const handleDistanceCalculation = async () => {
    let routeLabels: string[] = [];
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
      const route = dayRoute(currentItinerary, selectedItineraryDay);
      if (route.length < 2) {
        logger.warn('Not enough places on this day for distance calculation');
        setDistanceData(null);
        return;
      }
      routeLabels = route.map((stop) => stop.label);
      const locations = route.map((stop) => stop.query);

      validOrigins = locations.slice(0, -1);
      validDestinations = locations.slice(1);
    }
    
    if (validOrigins.length === 0 || validDestinations.length === 0) return;

    setDistanceLoading(true);
    try {
      const result = await externalApiService.getDistanceMatrix({
        origins: validOrigins,
        destinations: validDestinations,
        mode: distanceMode,
        context: trip?.destinations?.[0] || trip?.destination,
      });
      setDistanceData({ ...result, _source: distanceSource, _locations: distanceSource === 'itinerary' ? routeLabels : undefined });
      logger.info('Distance calculated', { component: 'PlanningTools', source: distanceSource });
    } catch (error) {
      logger.error('Failed to calculate distance', { component: 'PlanningTools' }, error);
      toast.error(apiErrorMessage(error, 'Couldn’t calculate distances right now.'));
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
        location: trip?.destinations?.[0] || trip?.destination,
        radius: 5000
      });
      setPlacesData(result);
      logger.info('Places searched', { component: 'PlanningTools' });
    } catch (error) {
      logger.error('Failed to search places', { component: 'PlanningTools' }, error);
      toast.error(apiErrorMessage(error, 'Place search is unavailable right now.'));
    } finally {
      setPlacesLoading(false);
    }
  };

  // ── Auto-search helpers (called on first tool open) ─────────────────────
  const handleWeatherAutoSearch  = () => { if (weatherLocation)                                        handleWeatherSearch(); };
  const handleMapsAutoLoad = () => { handleMapsLoad(); };

  const runToolAutoload = (id: string) => {
    if (autoRan.current.has(id)) return;
    autoRan.current.add(id);
    setTimeout(() => {
      if (id === 'weather') handleWeatherAutoSearch();
      if (id === 'maps') handleMapsAutoLoad();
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

  // Open the tool named in ?tool= once per URL value (the user can still close it).
  const toolParam = searchParams.get('tool');
  const requestedTool = toolParam && LINKABLE_TOOLS.has(toolParam) ? toolParam : null;
  const [appliedToolParam, setAppliedToolParam] = useState<string | null>(null);
  if (requestedTool !== appliedToolParam) {
    setAppliedToolParam(requestedTool);
    if (requestedTool) setActiveTool(requestedTool);
  }
  const autoloadRequestedTool = useEffectEvent((tool: string) => runToolAutoload(tool));
  useEffect(() => {
    if (requestedTool) autoloadRequestedTool(requestedTool);
  }, [requestedTool]);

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

  // Map, weather, settlement and chat live on the Itinerary, Overview, Expenses and
  // Assistant pages; Tools keeps only what has no other home.
  const tools = [
    { id: 'packing',  label: 'Packing',  sub: 'Build and tick off a packing list',      icon: Luggage },
    { id: 'places',   label: 'Places',   sub: 'Find restaurants, sights and more',      icon: Search  },
    { id: 'distance', label: 'Distance', sub: 'Travel time between two places',         icon: Route   },
  ];

  return (
    <div className="space-y-6 animate-fade-in">

      {/* Header */}
      <div className={`flex items-start justify-between ${activeTool ? 'max-md:hidden' : ''}`}>
        <h2 className="text-[22px] font-semibold leading-tight text-neutral-950 md:text-2xl md:font-medium">Tools</h2>
      </div>

      {/* Phones: a list that opens each tool as its own screen, with a way back. */}
      {activeTool ? (
        <button type="button" onClick={() => setActiveTool(null)} className="-ml-1 flex h-10 items-center gap-1 text-[15px] font-medium text-signal md:hidden">
          <ChevronLeft className="h-5 w-5" aria-hidden /> All tools
        </button>
      ) : (
        <ul className="surface divide-y divide-line overflow-hidden md:hidden">
          {tools.map(({ id, label, sub, icon: Icon }) => (
            <li key={id}>
              <button type="button" onClick={() => handleToolSelect(id)} className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left active:bg-fog">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-mint-soft text-ink"><Icon className="h-[18px] w-[18px]" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium text-neutral-950">{label}</span>
                  <span className="block truncate text-[13px] text-neutral-500">{sub}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Tool selector */}
      <div className="hidden grid-cols-1 gap-3 sm:grid-cols-3 md:grid">
        {tools.map(({ id, label, sub, icon: Icon }) => (
          <button
            key={id}
            onClick={() => handleToolSelect(id)}
            className={`text-left p-5 rounded-2xl border transition-all ${
              activeTool === id
                ? 'border-neutral-600 bg-white'
                : 'border-neutral-100 bg-white hover:border-neutral-200 hover:bg-fog/60'
            }`}
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-4 bg-mint-soft text-ink`}>
              <Icon className="w-4 h-4" />
            </div>
            <p className="text-sm font-medium text-neutral-900 mb-1">{label}</p>
            <p className="text-xs text-neutral-500 leading-snug">{sub}</p>
          </button>
        ))}
      </div>

      {/* ── Maps ─────────────────────────────────────────────────────────── */}
      {activeTool === 'maps' && (
        <div className="surface p-6 md:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                <Navigation className="w-4 h-4 text-signal" /> Trip map view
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
                <div className="bg-brass-soft border border-brass/30 rounded-xl px-4 py-3 text-xs text-brass-deep">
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
                        All days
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
                                <span className={`shrink-0 text-[11px] px-2.5 py-1 rounded-full border ${hasCoordinates ? 'text-signal border-mint/30 bg-mint-soft' : 'text-brass-deep border-brass/30 bg-brass-soft'}`}>
                                  {hasCoordinates ? 'Coordinates ready' : 'Approximate location'}
                                </span>
                              </div>

                              <div className="text-xs text-neutral-500 flex items-center gap-2">
                                <MapPin className="w-3.5 h-3.5 text-signal" />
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
                                Open in maps <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="bg-white/70 border border-dashed border-line rounded-3xl p-8 text-center space-y-2">
                        <p className="text-sm font-semibold text-neutral-900">No map locations found for this selection</p>
                        <p className="text-xs text-neutral-500">Try another day filter or refresh map data.</p>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="bg-gradient-to-b from-mint-soft to-white border border-line rounded-xl p-4">
                  <p className="text-xs text-signal mb-1">Locations</p>
                  <p className="text-2xl font-semibold text-neutral-900">{mapData.locations?.length ?? 0}</p>
                </div>
                <div className="bg-gradient-to-b from-mint-soft to-white border border-mint/30 rounded-xl p-4">
                  <p className="text-xs text-signal mb-1">Coordinates</p>
                  <p className="text-2xl font-semibold text-neutral-900">{mapData.has_coordinates ? 'Available' : 'Limited'}</p>
                </div>
                <div className="bg-gradient-to-b from-mint-soft to-white border border-line rounded-xl p-4">
                  <p className="text-xs text-signal mb-1">Trip</p>
                  <p className="text-sm font-semibold text-neutral-900 truncate">{mapData.trip_name || 'Current trip'}</p>
                </div>
              </div>
            </>
          )}

          {!mapLoading && !mapData && (
            <div className="bg-white/70 border border-dashed border-line rounded-3xl p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-neutral-900">Map data is not loaded</p>
              <p className="text-xs text-neutral-500">
                {mapError ? `Reason: ${mapError}` : 'Press refresh to fetch location details for this trip.'}
              </p>
              <button onClick={handleMapsLoad} className={btn}>Load map data</button>
            </div>
          )}
        </div>
      )}

      {/* ── Weather ─────────────────────────────────────────────────────── */}
      {activeTool === 'weather' && (
        <div className="surface p-6 space-y-5">
          <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
            <Cloud className="w-4 h-4 text-signal" /> Weather forecast
          </h2>

          <div className="flex gap-3">
            <input type="text" value={weatherLocation} onChange={(e) => setWeatherLocation(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleWeatherSearch()}
              placeholder="e.g. Paris, France" className={inp} />
            <button onClick={handleWeatherSearch} disabled={weatherLoading || !weatherLocation.trim()} className={btn}>
              {weatherLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
            </button>
          </div>

          {weatherError && (
            <div className="bg-brass-soft border border-brass/30 rounded-xl px-4 py-3 text-xs text-brass-deep">
              {weatherError}
            </div>
          )}

          {weatherData && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: 'Temperature', value: `${weatherData.current?.temperature ?? 'N/A'}°C` },
                  { label: 'Conditions',  value: weatherData.current?.conditions  ?? 'N/A' },
                  { label: 'Humidity',    value: `${weatherData.current?.humidity ?? 'N/A'}%` },
                  { label: 'Wind',        value: `${weatherData.current?.wind_speed ?? 'N/A'} m/s` },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-white rounded-xl p-4">
                    <p className="text-xs text-neutral-500 mb-1">{label}</p>
                    <p className="text-lg font-semibold text-neutral-900">{value}</p>
                  </div>
                ))}
              </div>

              {safeWeatherForecast.length > 0 && (
                <>
                  <p className="text-xs font-semibold text-neutral-500">5-day forecast</p>
                  <div className="grid grid-cols-5 gap-2">
                    {safeWeatherForecast.map((day: any, i: number) => (
                      <div key={i} className="bg-white rounded-xl p-3 text-center">
                        <p className="text-xs text-neutral-500 mb-2">{day.date}</p>
                        <p className="text-xl font-bold text-neutral-900 mb-1">{day.temperature}°C</p>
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
        <div className="surface p-6 space-y-5">
          <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
            <Route className="w-4 h-4 text-signal" /> Distance calculator
          </h2>

          <div className="flex border border-neutral-200 rounded-lg overflow-hidden w-fit">
            <button
              onClick={() => { setDistanceSource('manual'); setDistanceData(null); }}
              className={`px-4 py-2 text-sm font-medium transition-colors ${distanceSource === 'manual' ? 'bg-mint-soft text-signal' : 'bg-white text-neutral-600 hover:bg-neutral-50'}`}
            >
              Manual entry
            </button>
            <button
              onClick={() => { setDistanceSource('itinerary'); setDistanceData(null); }}
              className={`px-4 py-2 text-sm font-medium border-l border-neutral-200 transition-colors ${distanceSource === 'itinerary' ? 'bg-mint-soft text-signal' : 'bg-white text-neutral-600 hover:bg-neutral-50'}`}
            >
              From itinerary
            </button>
          </div>

          {distanceSource === 'manual' ? (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <p className="text-xs font-medium text-neutral-500">Starting points</p>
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
                    <p className="text-xs font-medium text-neutral-500 mb-2">Select day</p>
                    <div className="flex flex-wrap gap-2">
                      {currentItinerary.daily_schedule.map((day) => (
                        <button
                          key={day.day}
                          onClick={() => { setSelectedItineraryDay(day.day); setDistanceData(null); }}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                            selectedItineraryDay === day.day
                              ? 'bg-forest text-white border-forest'
                              : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-400'
                          }`}
                        >
                          Day {day.day}
                        </button>
                      ))}
                    </div>
                  </div>
                  {(() => {
                    const locations = dayRoute(currentItinerary, selectedItineraryDay).map((stop) => stop.label);
                    return (
                      <div className="text-xs text-neutral-500">
                        {locations.length >= 2 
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
              className="corporate-input !w-auto">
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
              <p className="text-xs font-semibold text-neutral-500 mb-4">Results</p>
              {distanceData.note && <p className="mb-4 rounded-xl bg-brass-soft px-3 py-2 text-xs text-brass-deep">{distanceData.note}</p>}
              
              {distanceData.status && distanceData.status !== 'OK' ? (
                <div className="bg-red-50 text-red-600 p-4 rounded-xl text-sm border border-red-100">
                  <p className="font-semibold mb-1">Couldn&apos;t work out those distances</p>
                  <p>Check the place names and try again.</p>
                </div>
              ) : distanceData._source === 'itinerary' && distanceData._locations ? (
                <div className="space-y-6">
                  {distanceData._locations.slice(0, -1).map((loc: string, i: number) => {
                    const element = distanceData.rows?.[i]?.elements?.[i];
                    const status = element?.status;
                    const distance = element?.distance?.text;
                    const duration = element?.duration?.text;
                    // A stop is on the map if any leg touching it worked; name the ones that aren't.
                    const legOk = (k: number) => distanceData.rows?.[k]?.elements?.[k]?.status === 'OK';
                    const onMap = (k: number) => legOk(k - 1) || legOk(k);
                    const missing = [i, i + 1].filter((k) => !onMap(k)).map((k) => distanceData._locations[k]);
                    const failure = status === 'NOT_FOUND' && missing.length
                      ? `Couldn't find ${missing.join(' or ')} on the map`
                      : 'No road route between these stops';

                    return (
                      <div key={i} className="relative">
                        <div className="flex items-start gap-4 relative z-10">
                          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-mint-soft text-signal flex items-center justify-center font-bold text-xs mt-1 border-2 border-white shadow-sm">
                            {i + 1}
                          </div>
                          <div className="flex-1 bg-neutral-50 rounded-xl p-3 border border-neutral-100">
                            <div className="flex justify-between items-start mb-2">
                              <p className="text-sm font-semibold text-neutral-900">{loc}</p>
                            </div>
                            {status === 'OK' ? (
                              <div className="flex items-center gap-3 text-xs text-neutral-500 font-medium bg-white rounded-lg p-2 border border-neutral-200/60 shadow-sm w-fit">
                                <span className="flex items-center gap-1.5">
                                  {distanceMode === 'driving' ? <Car className="w-3.5 h-3.5 text-neutral-400" /> : <MapPin className="w-3.5 h-3.5 text-neutral-400" />}
                                  {distance}
                                </span>
                                <span className="text-neutral-300">|</span>
                                <span className="text-neutral-700">{duration}</span>
                              </div>
                            ) : (
                              <p className="text-xs text-neutral-500">{failure}</p>
                            )}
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
                <ul className="divide-y divide-line">
                  {(distanceData.origin_addresses || []).flatMap((from: string, i: number) =>
                    (distanceData.destination_addresses || []).map((to: string, j: number) => {
                      const element = distanceData.rows?.[i]?.elements?.[j];
                      const ok = element?.status === 'OK';
                      return (
                        <li key={`${i}-${j}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0">
                          <span className="min-w-0 text-sm font-medium text-neutral-900">{from} <span className="text-neutral-400">→</span> {to}</span>
                          <span className="figures text-sm text-neutral-700">
                            {ok ? `${element.distance?.text} · ${element.duration?.text}` : element?.status === 'NOT_FOUND' ? 'Place not found on the map' : 'No road route'}
                          </span>
                        </li>
                      );
                    }),
                  )}
                </ul>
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
            .catch((e) => { logger.error('Places search failed', { component: 'PlanningTools' }, e); toast.error(apiErrorMessage(e, 'Place search is unavailable right now.')); })
            .finally(() => setPlacesLoading(false));
        };
        return (
          <div className="surface p-6 space-y-5">
            <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
              <Search className="w-4 h-4 text-signal" /> Find places
            </h2>

            {/* Preset chips seeded from destination */}
            {presets.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {presets.map((p) => (
                  <button key={p} type="button" onClick={() => runSearch(p)} aria-pressed={placeQuery === p} className={`pill ${placeQuery === p ? 'is-on' : ''}`}>
                    {/* The trip's place is implied; "Restaurants" reads better than "Restaurants in Kochi, Kerala". */}
                    {p.replace(` in ${dest}`, '')}
                  </button>
                ))}
              </div>
            )}

            <div className="flex gap-3">
              <input type="text" value={placeQuery} onChange={(e) => setPlaceQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handlePlaceSearch()}
                placeholder="Search places" className={inp} />
              <button onClick={handlePlaceSearch} disabled={placesLoading || !placeQuery.trim()} className={btn}>
                {placesLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
              </button>
            </div>

            {placesData && (
              <>
                <p className="text-xs text-neutral-500">{placesData.results?.length ? `Found ${placesData.results.length} ${placesData.results.length === 1 ? 'place' : 'places'}` : 'Nothing found. Try a simpler search, like "cafes" or "museums".'}{placesData.source === 'OpenStreetMap' && placesData.results?.length ? ' from OpenStreetMap' : ''}</p>
                <div className="grid md:grid-cols-2 gap-3">
                  {placesData.results?.map((place: any, i: number) => (
                    <div key={i} className="bg-white border border-neutral-200 rounded-xl p-4">
                      <p className="text-sm font-semibold text-neutral-900 mb-1">{place.name}</p>
                      {place.kind && <p className="mb-1 text-xs capitalize text-neutral-500">{place.kind}</p>}
                      {(place.address || place.formatted_address) && <p className="text-xs text-neutral-500 mb-2 flex items-start gap-1"><MapPin className="mt-0.5 w-3 h-3 shrink-0" />{place.address || place.formatted_address}</p>}
                      {place.opening_hours && <p className="mb-2 text-xs text-neutral-500">Open {place.opening_hours}</p>}
                      {place.rating  && <span className="text-xs text-brass-deep">★ {place.rating}</span>}
                      {place.map_url && <a href={place.map_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-signal hover:underline"><MapPin className="h-3 w-3" /> View on map</a>}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        );
      })()}

      {/* ── AI Chatbot ───────────────────────────────────────────────────── */}
      {activeTool === 'chatbot' && (
        <div className="surface p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-ink" /> AI Travel Assistant
              </h2>
              <p className="text-xs text-neutral-500 mt-1">Ask for itinerary ideas, budget tuning, local food picks, and packing suggestions.</p>
            </div>
            <div className="flex items-center gap-3 self-start sm:self-auto">
              <div className="text-[11px] px-2.5 py-1 rounded-full border border-ink/20 bg-fog text-ink font-medium">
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
                  <span className="inline-flex items-center gap-1.5"><Sparkles className="w-3 h-3 text-ink" /> {suggestion}</span>
                </button>
              ))}
            </div>
          )}

          {decisionSummary && (
            <div className="flex flex-wrap gap-2">
              {decisionSummary.budget_notes && (
                <span className="text-[11px] px-2 py-1 rounded-full bg-brass-soft border border-brass/30 text-brass-deep font-medium">
                  Budget noted
                </span>
              )}
              {(decisionSummary.must_visit || []).slice(0, 3).map((item) => (
                <span key={`must-${item}`} className="text-[11px] px-2 py-1 rounded-full bg-mint-soft border border-mint/30 text-signal font-medium">
                  Must visit: {item}
                </span>
              ))}
              {(decisionSummary.avoid || []).slice(0, 2).map((item) => (
                <span key={`avoid-${item}`} className="text-[11px] px-2 py-1 rounded-full bg-red-50 border border-red-200 text-red-700 font-medium">
                  Avoid: {item}
                </span>
              ))}
            </div>
          )}

          <div className="bg-fog/60 border border-line rounded-3xl h-[420px] overflow-y-auto p-4 space-y-3">
            {chatBootstrapping && (
              <div className="flex justify-start">
                <div className="bg-white border border-neutral-200 rounded-2xl px-4 py-3 text-sm text-neutral-600 inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-ink" /> Loading memory...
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
                        ? 'bg-signal text-white rounded-tr-none shadow-sm'
                        : 'bg-white border border-neutral-200/80 text-neutral-800 rounded-tl-none shadow-[0_2px_8px_rgba(0,0,0,0.01)]'
                    }`}
                  >
                    {msg.role === 'user' ? msg.content : <ChatMarkdown text={msg.content} />}
                  </div>
                </div>
              ))
            )}

            {chatLoading && (
              <div className="flex justify-start">
                <div className="bg-white border border-neutral-200 rounded-2xl px-4 py-3 text-sm text-neutral-600 inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-ink" /> Thinking...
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
              className="inline-flex items-center justify-center w-11 h-11 bg-signal text-white rounded-xl hover:bg-signal-hover transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
            >
              {chatLoading ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Send className="w-4 h-4 text-white" />}
            </button>
          </div>
        </div>
      )}

      {/* ── Packing List ─────────────────────────────────────────────────── */}
      {activeTool === 'packing' && (
        <div className="surface p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                <Luggage className="w-4 h-4 text-signal" /> Packing checklist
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
                <div className="h-full bg-signal rounded-full transition-all" style={{ width: `${Math.round(packingSummary.completion_percent ?? 0)}%` }} />
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <label className="text-sm text-neutral-500">Category</label>
              <select
                value={packingFilterCategory}
                onChange={(e) => setPackingFilterCategory(e.target.value)}
                className="corporate-input !w-auto !min-h-10 !py-2"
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
              className="pill self-start"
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
            <div className="divide-y divide-line overflow-hidden rounded-xl border border-neutral-200 bg-white">
              {visiblePackingItems.map((item) => (
                <div key={item.id} className="flex items-center gap-1 transition-colors hover:bg-fog">
                  <button
                    type="button"
                    onClick={() => handlePackingToggle(item)}
                    aria-pressed={item.is_packed}
                    className="flex min-w-0 flex-1 items-start gap-3 px-3 py-2.5 text-left"
                  >
                    <div className="pt-0.5">
                      {item.is_packed ? (
                        <CheckSquare className="w-4 h-4 text-signal" />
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
                  <button
                    type="button"
                    onClick={() => handlePackingDelete(item)}
                    aria-label={`Remove ${item.item_name}`}
                    className="mr-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-neutral-400 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white/70 border border-dashed border-line rounded-3xl p-8 text-center space-y-2">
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
        <div className="surface p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
                <HandCoins className="w-4 h-4 text-signal" /> Settlement assistant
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
                  <p className="text-xs text-neutral-500 mb-1">Expenses</p>
                  <p className="text-lg font-semibold text-neutral-900">{formatCurrency(settlementData.total_expenses || 0, settlementData.currency || 'USD')}</p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs text-neutral-500 mb-1">Required payments</p>
                  <p className="text-lg font-semibold text-neutral-900">{settlementData.settlements?.length ?? 0}</p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs text-neutral-500 mb-1">Status</p>
                  <p className="text-sm font-semibold text-neutral-900 inline-flex items-center gap-1.5">
                    {settlementData.is_settled ? <CheckCircle2 className="w-4 h-4 text-signal" /> : <HandCoins className="w-4 h-4 text-brass-deep" />}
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
                <div className="bg-mint-soft border border-mint/30 rounded-xl p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-signal">Recommended actions</p>
                  {(settlementData.recommendations ?? []).map((rec: string, idx: number) => (
                    <p key={`${rec}-${idx}`} className="text-xs text-mint-soft/90">• {rec}</p>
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
                <div className="bg-white/70 border border-dashed border-line rounded-3xl p-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-neutral-900">No pending settlement transfers</p>
                  <p className="text-xs text-neutral-500">Everyone is currently balanced.</p>
                </div>
              )}
            </>
          )}

          {!settlementLoading && !settlementData && (
            <div className="bg-white/70 border border-dashed border-line rounded-3xl p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-neutral-900">Settlement data is not loaded</p>
              <p className="text-xs text-neutral-500">Press refresh to calculate who owes whom for this trip.</p>
              <button onClick={handleSettlementLoad} className={btn}>Load settlement</button>
            </div>
          )}
        </div>
      )}

      {/* Empty state */}
      {!activeTool && (
        <div className="hidden flex-col items-center justify-center py-20 text-center md:flex">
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
