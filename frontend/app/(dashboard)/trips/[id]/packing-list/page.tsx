'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tripService } from '@/lib/trip-service';
import { packingListService, type PackingItem } from '@/lib/packing-list-service';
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
  Plus,
  Trash2,
  Filter,
  X,
} from 'lucide-react';

// ─── Category colours ──────────────────────────────────────────────────────
const CATEGORY_COLORS: Record<string, string> = {
  clothing: 'text-blue-400 bg-blue-400/10 border-blue-400/20',
  documents: 'text-amber-400 bg-amber-400/10 border-amber-400/20',
  toiletries: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/20',
  electronics: 'text-violet-400 bg-violet-400/10 border-violet-400/20',
  accessories: 'text-rose-400 bg-rose-400/10 border-rose-400/20',
  medications: 'text-red-400 bg-red-400/10 border-red-400/20',
};

function categoryColor(name: string) {
  return (
    CATEGORY_COLORS[name.toLowerCase()] ||
    'text-neutral-400 bg-neutral-400/10 border-neutral-400/20'
  );
}

const CATEGORIES = ['clothing', 'toiletries', 'electronics', 'documents', 'accessories', 'medications'];

// ─── Main Component ───────────────────────────────────────────────────────────
export default function PackingListPage() {
  const params = useParams();
  const tripId = params?.id as string;
  const queryClient = useQueryClient();

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [showAddModal, setShowAddModal] = useState(false);
  const [filterCategory, setFilterCategory] = useState<string>('');
  const [filterPacked, setFilterPacked] = useState<string>('all');
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  // ── Load trip ────────────────────────────────────────────────────────────
  const { data: trip, isLoading: loadingTrip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  // ── Load packing items ────────────────────────────────────────────────────
  const { data: items = [], isLoading: loadingItems } = useQuery({
    queryKey: ['packing-list', tripId, filterCategory, filterPacked],
    queryFn: () => {
      const category = filterCategory || undefined;
      const isPacked = filterPacked === 'all' ? undefined : filterPacked === 'packed';
      return packingListService.getTripPackingList(tripId, category, isPacked);
    },
    enabled: !!tripId,
  });

  // ── Load summary ──────────────────────────────────────────────────────────
  const { data: summary } = useQuery({
    queryKey: ['packing-summary', tripId],
    queryFn: () => packingListService.getPackingListSummary(tripId),
    enabled: !!tripId,
  });

  // ── Generate packing list mutation ────────────────────────────────────────
  const generateMutation = useMutation({
    mutationFn: () => packingListService.generatePackingList({ trip_id: tripId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['packing-list', tripId] });
      queryClient.invalidateQueries({ queryKey: ['packing-summary', tripId] });
      toast.success('AI packing list generated!');
    },
    onError: () => {
      toast.error('Failed to generate packing list. Please try again.');
    },
  });

  // ── Toggle packed status ──────────────────────────────────────────────────
  const togglePackedMutation = useMutation({
    mutationFn: ({ itemId, isPacked }: { itemId: string; isPacked: boolean }) =>
      packingListService.updatePackingItem(itemId, { is_packed: !isPacked }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['packing-list', tripId] });
      queryClient.invalidateQueries({ queryKey: ['packing-summary', tripId] });
    },
    onError: () => {
      toast.error('Failed to update item');
    },
  });

  // ── Delete item mutation ──────────────────────────────────────────────────
  const deleteMutation = useMutation({
    mutationFn: (itemId: string) => packingListService.deletePackingItem(itemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['packing-list', tripId] });
      queryClient.invalidateQueries({ queryKey: ['packing-summary', tripId] });
      setDeleteConfirm(null);
      toast.success('Item removed');
    },
    onError: () => {
      toast.error('Failed to delete item');
    },
  });

  // ── Create item mutation ──────────────────────────────────────────────────
  const createMutation = useMutation({
    mutationFn: (data: {
      category: string;
      item_name: string;
      quantity: number;
      notes?: string;
    }) =>
      packingListService.createPackingItem({
        trip_id: tripId,
        ...data,
        is_ai_suggested: false,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['packing-list', tripId] });
      queryClient.invalidateQueries({ queryKey: ['packing-summary', tripId] });
      setShowAddModal(false);
      toast.success('Item added');
    },
    onError: () => {
      toast.error('Failed to add item');
    },
  });

  // ── Collapse toggle ───────────────────────────────────────────────────────
  const toggleCollapse = (category: string) => {
    setCollapsed((prev) => ({ ...prev, [category]: !prev[category] }));
  };

  // ── Group items by category ───────────────────────────────────────────────
  const groupedItems = items.reduce((acc, item) => {
    if (!acc[item.category]) {
      acc[item.category] = [];
    }
    acc[item.category].push(item);
    return acc;
  }, {} as Record<string, PackingItem[]>);

  // ── Progress ──────────────────────────────────────────────────────────────
  const progress = summary?.completion_percent ?? 0;
  const totalItems = summary?.total_items ?? 0;
  const packedItems = summary?.packed_items ?? 0;

  // ─── Loading / Error states ──────────────────────────────────────────────
  if (loadingTrip || loadingItems) {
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
        <Link href="/dashboard/trips" className="text-white underline text-sm">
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
              href={`/dashboard/trips/${tripId}`}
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
            <button
              onClick={() => generateMutation.mutate()}
              disabled={generateMutation.isPending}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 text-white text-sm font-medium hover:from-purple-700 hover:to-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {generateMutation.isPending ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {items.length > 0 ? 'Regenerate AI' : 'Generate AI'}
                  </span>
                  <span className="sm:hidden">Generate</span>
                </>
              )}
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white text-black text-sm font-medium hover:bg-neutral-100 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Item</span>
            </button>
          </div>
        </div>

        {/* ── Filters ────────────────────────────────────────────────────── */}
        {items.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-neutral-500" />
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-sm text-white focus:outline-none focus:border-neutral-600"
              >
                <option value="">All Categories</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            <select
              value={filterPacked}
              onChange={(e) => setFilterPacked(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-sm text-white focus:outline-none focus:border-neutral-600"
            >
              <option value="all">All Items</option>
              <option value="packed">Packed</option>
              <option value="unpacked">Unpacked</option>
            </select>
            {(filterCategory || filterPacked !== 'all') && (
              <button
                onClick={() => {
                  setFilterCategory('');
                  setFilterPacked('all');
                }}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-sm text-neutral-400 hover:text-white hover:border-neutral-600 transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>
        )}

        {/* ── Progress bar ───────────────────────────────────────────────── */}
        {items.length > 0 && (
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-white">
                {packedItems} / {totalItems} items packed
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
                {Math.round(progress)}%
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
        )}

        {/* ── Packing list content ─────────────────────────────────────────── */}
        {items.length > 0 ? (
          <div className="space-y-3">
            {Object.entries(groupedItems).map(([category, categoryItems]) => {
              const isCollapsed = collapsed[category];
              const packedInCategory = categoryItems.filter((i) => i.is_packed).length;
              const color = categoryColor(category);

              return (
                <div
                  key={category}
                  className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden"
                >
                  {/* Category header */}
                  <button
                    onClick={() => toggleCollapse(category)}
                    className="w-full flex items-center justify-between px-5 py-4 hover:bg-neutral-800/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${color}`}
                      >
                        {category.charAt(0).toUpperCase() + category.slice(1)}
                      </span>
                      <span className="text-xs text-neutral-500">
                        {packedInCategory}/{categoryItems.length}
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
                      {categoryItems.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-start gap-3 py-3 group"
                        >
                          <div
                            onClick={() =>
                              togglePackedMutation.mutate({
                                itemId: item.id,
                                isPacked: item.is_packed,
                              })
                            }
                            className="mt-0.5 flex-shrink-0 cursor-pointer"
                          >
                            {item.is_packed ? (
                              <CheckSquare className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <Square className="w-4 h-4 text-neutral-600 group-hover:text-neutral-400 transition-colors" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-sm font-medium transition-colors ${
                                  item.is_packed
                                    ? 'line-through text-neutral-600'
                                    : 'text-white'
                                }`}
                              >
                                {item.item_name}
                              </span>
                              {item.is_ai_suggested && !item.is_packed && (
                                <span title="AI Suggested">
                                  <Sparkles className="w-3 h-3 text-purple-400" />
                                </span>
                              )}
                              {item.quantity > 1 && (
                                <span className="text-xs text-neutral-500 bg-neutral-800 rounded px-1.5 py-0.5">
                                  ×{item.quantity}
                                </span>
                              )}
                            </div>
                            {item.notes && (
                              <p
                                className={`text-xs mt-0.5 transition-colors ${
                                  item.is_packed
                                    ? 'text-neutral-700'
                                    : 'text-neutral-500'
                                }`}
                              >
                                {item.notes}
                              </p>
                            )}
                          </div>
                          <button
                            onClick={() => setDeleteConfirm(item.id)}
                            className="mt-0.5 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-neutral-600 hover:text-red-400 transition-colors" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 py-16 text-neutral-400">
            <div className="w-16 h-16 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center">
              <Luggage className="w-8 h-8 text-neutral-600" />
            </div>
            <div className="text-center">
              <p className="text-white font-medium mb-1">No packing list yet</p>
              <p className="text-sm">
                Click Generate AI to create a smart list tailored to your trip.
              </p>
            </div>
          </div>
        )}

        {/* ── Add Item Modal ────────────────────────────────────────────────── */}
        {showAddModal && (
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 max-w-md w-full">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold">Add Custom Item</h2>
                <button
                  onClick={() => setShowAddModal(false)}
                  className="text-neutral-500 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const formData = new FormData(e.currentTarget);
                  createMutation.mutate({
                    category: formData.get('category') as string,
                    item_name: formData.get('item_name') as string,
                    quantity: parseInt(formData.get('quantity') as string) || 1,
                    notes: formData.get('notes') as string || undefined,
                  });
                }}
                className="space-y-4"
              >
                <div>
                  <label className="block text-sm font-medium mb-2">Item Name</label>
                  <input
                    type="text"
                    name="item_name"
                    required
                    className="w-full px-3 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-white focus:outline-none focus:border-neutral-500"
                    placeholder="e.g., Travel Pillow"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Category</label>
                  <select
                    name="category"
                    required
                    className="w-full px-3 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-white focus:outline-none focus:border-neutral-500"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat.charAt(0).toUpperCase() + cat.slice(1)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Quantity</label>
                  <input
                    type="number"
                    name="quantity"
                    min="1"
                    defaultValue="1"
                    className="w-full px-3 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-white focus:outline-none focus:border-neutral-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Notes (optional)</label>
                  <textarea
                    name="notes"
                    rows={2}
                    className="w-full px-3 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-white focus:outline-none focus:border-neutral-500 resize-none"
                    placeholder="Any additional details..."
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="flex-1 px-4 py-2 rounded-xl bg-neutral-800 border border-neutral-700 text-white hover:bg-neutral-700 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createMutation.isPending}
                    className="flex-1 px-4 py-2 rounded-xl bg-white text-black font-medium hover:bg-neutral-100 disabled:opacity-50 transition-colors"
                  >
                    {createMutation.isPending ? 'Adding...' : 'Add Item'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ── Delete Confirmation Modal ──────────────────────────────────────── */}
        {deleteConfirm && (
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 max-w-sm w-full">
              <h2 className="text-lg font-semibold mb-2">Delete Item?</h2>
              <p className="text-sm text-neutral-400 mb-6">
                This item will be permanently removed from your packing list.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setDeleteConfirm(null)}
                  className="flex-1 px-4 py-2 rounded-xl bg-neutral-800 border border-neutral-700 text-white hover:bg-neutral-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => deleteMutation.mutate(deleteConfirm)}
                  disabled={deleteMutation.isPending}
                  className="flex-1 px-4 py-2 rounded-xl bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-50 transition-colors"
                >
                  {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
