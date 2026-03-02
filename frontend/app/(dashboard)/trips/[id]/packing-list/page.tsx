'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { tripService } from '@/lib/trip-service';
import { itineraryService, PackingList, PackingCategory } from '@/lib/itinerary-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import {
  ArrowLeft,
  Luggage,
  RefreshCw,
  CheckSquare,
  Square,
  Sparkles,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Copy,
  Star,
} from 'lucide-react';

// ─── localStorage helpers ────────────────────────────────────────────────────
const storageKey = (tripId: string) => `packing-checked-${tripId}`;

function loadChecked(tripId: string): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(storageKey(tripId)) || '{}');
  } catch {
    return {};
  }
}

function saveChecked(tripId: string, state: Record<string, boolean>) {
  localStorage.setItem(storageKey(tripId), JSON.stringify(state));
}

function itemKey(categoryName: string, itemName: string) {
  return `${categoryName}::${itemName}`;
}

// ─── Category colours (cycling) ──────────────────────────────────────────────
const CATEGORY_COLORS: Record<string, string> = {
  Clothing: 'text-blue-400 bg-blue-400/10 border-blue-400/20',
  Documents: 'text-amber-400 bg-amber-400/10 border-amber-400/20',
  Toiletries: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20',
  Electronics: 'text-violet-400 bg-violet-400/10 border-violet-400/20',
  Activities: 'text-rose-400 bg-rose-400/10 border-rose-400/20',
};

function categoryColor(name: string) {
  return (
    CATEGORY_COLORS[name] ||
    'text-neutral-400 bg-neutral-400/10 border-neutral-400/20'
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function PackingListPage() {
  const router = useRouter();
  const params = useParams();
  const tripId = params?.id as string;

  const [packingList, setPackingList] = useState<PackingList | null>(null);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  // ── Load trip ────────────────────────────────────────────────────────────
  const { data: trip, isLoading: loadingTrip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  // ── Load latest itinerary (optional, for richer context) ─────────────────
  const { data: itineraries } = useQuery({
    queryKey: ['itineraries', tripId],
    queryFn: () => itineraryService.getTripItineraries(tripId),
    enabled: !!tripId,
  });

  const latestItinerary =
    itineraries && itineraries.length > 0
      ? itineraries.reduce((a, b) => (a.version > b.version ? a : b))
      : undefined;

  // ── Generate packing list mutation ────────────────────────────────────────
  const generateMutation = useMutation({
    mutationFn: () =>
      itineraryService.generatePackingList(tripId, latestItinerary?.id),
    onSuccess: (data) => {
      setPackingList(data);
      // Reset checked state on regeneration
      const emptyChecked: Record<string, boolean> = {};
      saveChecked(tripId, emptyChecked);
      setChecked(emptyChecked);
      toast.success('Packing list generated!');
    },
    onError: () => {
      toast.error('Failed to generate packing list. Please try again.');
    },
  });

  // ── Load checked state from localStorage ─────────────────────────────────
  useEffect(() => {
    if (tripId) {
      setChecked(loadChecked(tripId));
    }
  }, [tripId]);

  // ── Auto-generate on first open if no list yet ────────────────────────────
  useEffect(() => {
    if (trip && !packingList && !generateMutation.isPending) {
      generateMutation.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip]);

  // ── Checkbox toggle ───────────────────────────────────────────────────────
  const toggleItem = useCallback(
    (categoryName: string, itemName: string) => {
      const key = itemKey(categoryName, itemName);
      setChecked((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        saveChecked(tripId, next);
        return next;
      });
    },
    [tripId]
  );

  // ── Collapse toggle ───────────────────────────────────────────────────────
  const toggleCollapse = (name: string) => {
    setCollapsed((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  // ── Progress ──────────────────────────────────────────────────────────────
  const totalItems =
    packingList?.categories.reduce((sum, c) => sum + c.items.length, 0) ?? 0;
  const checkedCount = Object.values(checked).filter(Boolean).length;
  const progress = totalItems > 0 ? Math.round((checkedCount / totalItems) * 100) : 0;

  // ── Copy to clipboard ─────────────────────────────────────────────────────
  const copyToClipboard = () => {
    if (!packingList) return;
    const lines: string[] = [`Packing List — ${trip?.name ?? 'Trip'}`, ''];
    for (const cat of packingList.categories) {
      lines.push(`## ${cat.name}`);
      for (const item of cat.items) {
        const check = checked[itemKey(cat.name, item.item)] ? '☑' : '☐';
        const qty = item.quantity ? ` (${item.quantity})` : '';
        const note = item.note ? ` — ${item.note}` : '';
        lines.push(`${check} ${item.item}${qty}${note}`);
      }
      lines.push('');
    }
    if (packingList.tips?.length) {
      lines.push('## Tips');
      packingList.tips.forEach((t, i) => lines.push(`${i + 1}. ${t}`));
    }
    navigator.clipboard.writeText(lines.join('\n'));
    toast.success('Packing list copied to clipboard!');
  };

  // ─── Loading / Error states ──────────────────────────────────────────────
  if (loadingTrip) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center gap-4 text-neutral-400">
        <AlertCircle className="w-8 h-8" />
        <p>Trip not found</p>
        <Link href="/trips" className="text-white underline text-sm">
          Back to trips
        </Link>
      </div>
    );
  }

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-8">

        {/* ── Header ─────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href={`/trips/${tripId}`}
              className="w-9 h-9 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center hover:bg-neutral-800 transition-colors flex-shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-neutral-400" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <Luggage className="w-5 h-5 text-neutral-400" />
                <h1 className="text-xl font-semibold">Packing List</h1>
              </div>
              <p className="text-xs text-neutral-500 mt-0.5">{trip.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {packingList && (
              <button
                onClick={copyToClipboard}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-600 text-sm transition-colors"
                title="Copy to clipboard"
              >
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Copy</span>
              </button>
            )}
            <button
              onClick={() => generateMutation.mutate()}
              disabled={generateMutation.isPending}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-black text-sm font-medium hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {generateMutation.isPending ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{packingList ? 'Regenerate' : 'Generate'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* ── AI context banner ───────────────────────────────────────────── */}
        {latestItinerary && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-300 text-sm">
            <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
            <span>
              Tailored using your itinerary (v{latestItinerary.version}) activities
            </span>
          </div>
        )}

        {/* ── Generating skeleton ─────────────────────────────────────────── */}
        {generateMutation.isPending && (
          <div className="space-y-4 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5"
              >
                <div className="h-4 w-32 bg-neutral-800 rounded mb-4" />
                <div className="space-y-2">
                  {[1, 2, 3, 4].map((j) => (
                    <div key={j} className="h-3 bg-neutral-800 rounded w-full" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── Packing list content ─────────────────────────────────────────── */}
        {!generateMutation.isPending && packingList && (
          <>
            {/* Progress bar */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-medium text-white">
                  {checkedCount} / {totalItems} items packed
                </p>
                <p
                  className={`text-sm font-semibold ${
                    progress === 100
                      ? 'text-emerald-400'
                      : progress >= 50
                      ? 'text-amber-400'
                      : 'text-neutral-400'
                  }`}
                >
                  {progress}%
                </p>
              </div>
              <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    progress === 100
                      ? 'bg-emerald-500'
                      : progress >= 50
                      ? 'bg-amber-500'
                      : 'bg-white'
                  }`}
                  style={{ width: `${progress}%` }}
                />
              </div>
              {progress === 100 && (
                <p className="text-center text-emerald-400 text-sm mt-3 font-medium">
                  ✓ All packed — have a great trip!
                </p>
              )}
            </div>

            {/* Categories */}
            <div className="space-y-3">
              {packingList.categories.map((category) => {
                const isCollapsed = collapsed[category.name];
                const catChecked = category.items.filter(
                  (item) => checked[itemKey(category.name, item.item)]
                ).length;
                const color = categoryColor(category.name);

                return (
                  <div
                    key={category.name}
                    className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden"
                  >
                    {/* Category header */}
                    <button
                      onClick={() => toggleCollapse(category.name)}
                      className="w-full flex items-center justify-between px-5 py-4 hover:bg-neutral-800/50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${color}`}
                        >
                          {category.name}
                        </span>
                        <span className="text-xs text-neutral-500">
                          {catChecked}/{category.items.length}
                        </span>
                      </div>
                      {isCollapsed ? (
                        <ChevronRight className="w-4 h-4 text-neutral-500" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-neutral-500" />
                      )}
                    </button>

                    {/* Items */}
                    {!isCollapsed && (
                      <ul className="divide-y divide-neutral-800/60 px-5 pb-2">
                        {category.items.map((item) => {
                          const key = itemKey(category.name, item.item);
                          const isChecked = !!checked[key];

                          return (
                            <li
                              key={key}
                              onClick={() => toggleItem(category.name, item.item)}
                              className="flex items-start gap-3 py-3 cursor-pointer group"
                            >
                              <div className="mt-0.5 flex-shrink-0">
                                {isChecked ? (
                                  <CheckSquare className="w-4 h-4 text-emerald-400" />
                                ) : (
                                  <Square className="w-4 h-4 text-neutral-600 group-hover:text-neutral-400 transition-colors" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`text-sm font-medium transition-colors ${
                                      isChecked
                                        ? 'line-through text-neutral-600'
                                        : 'text-white'
                                    }`}
                                  >
                                    {item.item}
                                  </span>
                                  {item.essential && !isChecked && (
                                    <Star className="w-3 h-3 text-amber-400 fill-amber-400 flex-shrink-0" aria-label="Essential" />
                                  )}
                                  {item.quantity && (
                                    <span className="text-xs text-neutral-500 bg-neutral-800 rounded px-1.5 py-0.5">
                                      {item.quantity}
                                    </span>
                                  )}
                                </div>
                                {item.note && (
                                  <p
                                    className={`text-xs mt-0.5 transition-colors ${
                                      isChecked
                                        ? 'text-neutral-700'
                                        : 'text-neutral-500'
                                    }`}
                                  >
                                    {item.note}
                                  </p>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Tips */}
            {packingList.tips && packingList.tips.length > 0 && (
              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
                <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Packing Tips
                </h3>
                <ul className="space-y-2">
                  {packingList.tips.map((tip, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-neutral-400">
                      <span className="text-amber-400 font-medium flex-shrink-0">{i + 1}.</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        {/* ── Empty / error state ──────────────────────────────────────────── */}
        {!generateMutation.isPending && !packingList && (
          <div className="flex flex-col items-center gap-4 py-16 text-neutral-400">
            <div className="w-16 h-16 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center">
              <Luggage className="w-8 h-8 text-neutral-600" />
            </div>
            <div className="text-center">
              <p className="text-white font-medium mb-1">No packing list yet</p>
              <p className="text-sm">Click Generate to create an AI-powered list tailored to your trip.</p>
            </div>
            <button
              onClick={() => generateMutation.mutate()}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-black font-medium text-sm hover:bg-neutral-100 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              Generate Packing List
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
