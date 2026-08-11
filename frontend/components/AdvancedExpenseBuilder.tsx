'use client';

import React, { useState, useEffect } from 'react';
import { useAdvancedExpense } from '@/lib/useAdvancedExpense';
import {
  ShoppingCart,
  Plus,
  Trash2,
  DollarSign,
  Users,
  TrendingUp,
  Loader,
  CheckCircle,
} from 'lucide-react';

interface AdvancedExpenseBuilderProps {
  tripId: string;
  tripName: string;
  participants: Array<{ id: string; name: string }>;
  onExpenseCreated?: (expenseId: string) => void;
  onSummaryUpdate?: (summary: any) => void;
}

export function AdvancedExpenseBuilder({
  tripId,
  tripName,
  participants,
  onExpenseCreated,
  onSummaryUpdate,
}: AdvancedExpenseBuilderProps) {
  const {
    loading,
    error,
    success,
    createItemizedExpense,
    getExpenseSummary,
    validateSplits,
  } = useAdvancedExpense();

  // Form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Food');
  const [paymentMethod, setPaymentMethod] = useState('card');
  const [paidBy, setPaidBy] = useState(participants[0]?.id || '');
  const [splitType, setSplitType] = useState('itemized');
  const [receiptUrl, setReceiptUrl] = useState('');

  // Items
  const [items, setItems] = useState<any[]>([
    { item_id: '1', name: '', category: 'Food', total_amount: '', splits: [] },
  ]);

  // Summary
  const [summary, setSummary] = useState<any>(null);
  const [showSummary, setShowSummary] = useState(false);

  // Calculate total
  const totalAmount = items.reduce(
    (sum, item) => sum + (parseFloat(item.total_amount) || 0),
    0
  );

  // Add item
  const addItem = () => {
    const newId = String(Math.max(...items.map((i) => parseInt(i.item_id || '0')), 0) + 1);
    setItems([
      ...items,
      {
        item_id: newId,
        name: '',
        category: 'Food',
        total_amount: '',
        splits: [],
      },
    ]);
  };

  // Remove item
  const removeItem = (itemId: string) => {
    setItems(items.filter((i) => i.item_id !== itemId));
  };

  // Update item
  const updateItem = (itemId: string, field: string, value: any) => {
    setItems(
      items.map((i) =>
        i.item_id === itemId ? { ...i, [field]: value } : i
      )
    );
  };

  // Set item participant split
  const setItemSplit = (itemId: string, participantId: string, amount: number) => {
    setItems(
      items.map((item) => {
        if (item.item_id === itemId) {
          const existingSplitIndex = item.splits.findIndex(
            (s: { participant_id: string }) => s.participant_id === participantId
          );

          let newSplits = [...item.splits];
          if (existingSplitIndex >= 0) {
            if (amount > 0) {
              newSplits[existingSplitIndex] = {
                ...newSplits[existingSplitIndex],
                amount_per_unit: amount,
              };
            } else {
              newSplits.splice(existingSplitIndex, 1);
            }
          } else if (amount > 0) {
            newSplits.push({
              item_id: itemId,
              participant_id: participantId,
              quantity: 1,
              amount_per_unit: amount,
            });
          }

          return { ...item, splits: newSplits };
        }
        return item;
      })
    );
  };

  // Submit expense
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title || !paidBy || totalAmount <= 0) {
      alert('Please fill in all required fields');
      return;
    }

    if (!validateSplits(items, totalAmount)) {
      alert('Item amounts do not add up to the total expense amount');
      return;
    }

    try {
      const result = await createItemizedExpense({
        trip_id: tripId,
        title,
        category,
        items,
        total_amount: totalAmount,
        currency: 'USD',
        payment_method: paymentMethod,
        paid_by: paidBy,
        split_type: splitType,
        receipt_url: receiptUrl,
      });

      // Fetch updated summary
      const newSummary = await getExpenseSummary(tripId);
      if (newSummary) {
        setSummary(newSummary);
        onSummaryUpdate?.(newSummary);
      }

      // Reset form
      setTitle('');
      setCategory('Food');
      setPaidBy(participants[0]?.id || '');
      setItems([
        { item_id: '1', name: '', category: 'Food', total_amount: '', splits: [] },
      ]);

      if (result.id) {
        onExpenseCreated?.(result.id);
      }
    } catch (err) {
      console.error('Failed to create expense:', err);
    }
  };

  const categories = ['Food', 'Transport', 'Accommodation', 'Activity', 'Other'];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <ShoppingCart className="w-5 h-5 text-blue-600" />
        <h3 className="font-semibold text-slate-800">Itemized Expense Splitter</h3>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg bg-green-50 border border-green-200 p-3 text-sm text-green-700">
          Expense recorded successfully!
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Basic Info */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Expense Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Restaurant Dinner"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Payment Info */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Paid By *
            </label>
            <select
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              {participants.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Payment Method
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="digital_wallet">Digital Wallet</option>
            </select>
          </div>
        </div>

        {/* Items Section */}
        <div className="border-t pt-4">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-medium text-slate-700">Items</h4>
            <button
              type="button"
              onClick={addItem}
              className="flex items-center gap-1 text-sm px-3 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors"
            >
              <Plus className="w-4 h-4" /> Add Item
            </button>
          </div>

          <div className="space-y-3 max-h-96 overflow-y-auto">
            {items.map((item) => (
              <div key={item.item_id} className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) => updateItem(item.item_id, 'name', e.target.value)}
                    placeholder="Item name"
                    className="flex-1 px-2 py-1 border border-slate-300 rounded text-sm"
                  />
                  <input
                    type="number"
                    value={item.total_amount}
                    onChange={(e) =>
                      updateItem(item.item_id, 'total_amount', parseFloat(e.target.value) || 0)
                    }
                    placeholder="Amount"
                    step="0.01"
                    min="0"
                    className="w-24 px-2 py-1 border border-slate-300 rounded text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => removeItem(item.item_id)}
                    className="p-1 text-red-600 hover:bg-red-50 rounded transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Per-person splits for this item */}
                {splitType === 'itemized' && (
                  <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-300">
                    {participants.map((p) => (
                      <label key={p.id} className="flex items-center gap-1 text-xs">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max={item.total_amount}
                          placeholder={p.name}
                          onChange={(e) =>
                            setItemSplit(
                              item.item_id,
                              p.id,
                              parseFloat(e.target.value) || 0
                            )
                          }
                          className="flex-1 px-1 py-1 border border-slate-200 rounded text-xs"
                        />
                        <span className="text-slate-600">{p.name}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Total */}
        <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-700">Total Amount:</span>
            <span className="text-xl font-bold text-blue-600">${totalAmount.toFixed(2)}</span>
          </div>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={loading || totalAmount === 0}
          className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <Loader className="w-4 h-4 animate-spin" />
              Creating Expense...
            </>
          ) : (
            <>
              <CheckCircle className="w-4 h-4" />
              Record Expense
            </>
          )}
        </button>
      </form>

      {/* Summary Section */}
      {summary && showSummary && (
        <div className="mt-6 p-4 bg-slate-50 rounded-lg border border-slate-200">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-5 h-5 text-slate-600" />
            <h4 className="font-semibold text-slate-800">Trip Expense Summary</h4>
          </div>

          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <p className="text-slate-600">Total Spent</p>
              <p className="text-lg font-bold text-slate-800">
                ${summary.total_expenses.toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-slate-600">Per Person</p>
              <p className="text-lg font-bold text-slate-800">
                ${summary.per_person_total.toFixed(2)}
              </p>
            </div>
          </div>

          {summary.settlements_needed > 0 && (
            <div className="mt-2 p-2 bg-orange-50 rounded border border-orange-200 text-sm text-orange-700">
              {summary.settlements_needed} settlement(s) needed
            </div>
          )}
        </div>
      )}
    </div>
  );
}
