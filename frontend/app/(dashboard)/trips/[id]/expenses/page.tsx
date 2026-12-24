'use client';

import { categoryHex } from '@/lib/category-colors';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { expenseService, type Expense, type ExpenseCreate, type TripExpenseSummary } from '@/lib/expense-service';
import { tripService } from '@/lib/trip-service';
import { participantService, type Participant } from '@/lib/participant-service';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { format, parseISO } from 'date-fns';
import { ArrowRight, Plus, Users, Filter, Calendar, MapPin, Edit, Trash2, CheckCircle2, XCircle, Loader2, Receipt, PieChart } from 'lucide-react';
import BudgetOverview from '@/components/BudgetOverview';
import ExpenseSettlement from '../components/ExpenseSettlement';
import { CURRENCIES, formatCurrency } from '@/lib/currency';
import { equalSplit, splitMatchesTotal } from '@/lib/expense-split';
import { currencyConverterService } from '@/lib/currency-converter-service';
import { useConfirm } from '@/components/ui/confirm-dialog';

const CATEGORY_LABELS: Record<string, string> = {
  accommodation: 'Accommodation',
  transportation: 'Transportation',
  food: 'Food & Dining',
  activities: 'Activities',
  shopping: 'Shopping',
  entertainment: 'Entertainment',
  other: 'Other',
};


export default function TripExpensesPage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;
  const [showAddForm, setShowAddForm] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string | undefined>(undefined);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  useEffect(() => {
    logger.componentMount('TripExpensesPage', { tripId });
    return () => logger.componentUnmount('TripExpensesPage');
  }, [tripId]);

  const { data: trip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  const { data: expenses = [], isLoading: expensesLoading } = useQuery({
    queryKey: ['expenses', tripId, categoryFilter],
    queryFn: () => expenseService.getTripExpenses(tripId, categoryFilter),
    enabled: !!tripId,
  });

  const { data: summary } = useQuery({
    queryKey: ['expense-summary', tripId],
    queryFn: () => expenseService.getTripExpenseSummary(tripId),
    enabled: !!tripId,
  });

  const { data: allParticipants = [] } = useQuery({
    queryKey: ['participants', tripId],
    queryFn: () => participantService.getTripParticipants(tripId),
    enabled: !!tripId,
  });

  // Add current user to participants list for paid_by selection
  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return null;
    }
  })();

  const participants = [...allParticipants];
  if (currentUser && !participants.find(p => p.email === currentUser.email)) {
    participants.unshift({
      id: currentUser.id || 'current-user',
      name: currentUser.name || currentUser.email,
      email: currentUser.email,
      role: 'owner',
      status: 'accepted',
    } as Participant);
  }

  const deleteExpenseMutation = useMutation({
    mutationFn: (expenseId: string) => expenseService.deleteExpense(expenseId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expense-summary', tripId] });
      queryClient.invalidateQueries({ queryKey: ['trip-settlement', tripId] });
      queryClient.invalidateQueries({ queryKey: ['trip-settlement-history', tripId] });
      queryClient.invalidateQueries({ queryKey: ['converted-expense-summary', tripId] });
      toast.success('Expense deleted');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.detail || 'Failed to delete expense');
    },
  });

  const markPaidMutation = useMutation({
    mutationFn: ({ expenseId, participantId, paid }: { expenseId: string; participantId: string; paid: boolean }) =>
      expenseService.markSplitPaid(expenseId, participantId, paid),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expense-summary', tripId] });
      queryClient.invalidateQueries({ queryKey: ['trip-settlement', tripId] });
      queryClient.invalidateQueries({ queryKey: ['trip-settlement-history', tripId] });
      queryClient.invalidateQueries({ queryKey: ['converted-expense-summary', tripId] });
      toast.success('Payment status updated');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.detail || 'Failed to update payment status');
    },
  });

  const askConfirm = useConfirm();
  const handleDeleteExpense = async (expenseId: string) => {
    if (await askConfirm({
      title: 'Delete this expense?',
      description: 'It will be removed from the totals and from who owes whom.',
      confirmLabel: 'Delete expense',
      destructive: true,
    })) {
      deleteExpenseMutation.mutate(expenseId);
    }
  };

  const handleTogglePaid = (expenseId: string, participantId: string, currentPaid: boolean) => {
    markPaidMutation.mutate({ expenseId, participantId, paid: !currentPaid });
  };

  if (expensesLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-neutral-900" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-medium text-neutral-950">Expenses</h2>
        <div className="flex items-center gap-2">
          {!!summary?.total_count && (
            <Link
              href={`/trips/${tripId}/analytics`}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-sm font-medium text-neutral-700 transition-colors hover:bg-fog"
            >
              <PieChart className="h-4 w-4" />
              Spending breakdown
            </Link>
          )}
          <button
            onClick={() => {
              setEditingExpense(null);
              setShowAddForm(true);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-signal px-4 text-sm font-medium text-white transition-colors hover:bg-signal-hover"
          >
            <Plus className="h-4 w-4" />
            Add expense
          </button>
        </div>
      </div>

      {/* Summary */}
      {summary && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-3xl border border-line bg-white p-6">
            <p className="text-sm text-neutral-500">Spent so far</p>
            <p className="figures mt-2 font-serif text-3xl text-neutral-950">
              {formatCurrency(summary.total_expenses, summary.currency)}
            </p>
            <p className="mt-1 text-xs text-neutral-500">
              {summary.total_count} {summary.total_count === 1 ? 'expense' : 'expenses'}
            </p>
          </div>

          <div className="rounded-3xl border border-line bg-white p-6">
            <p className="text-sm text-neutral-500">Still to settle</p>
            <p className={`figures mt-2 font-serif text-3xl ${summary.outstanding_amount > 0 ? 'text-brass' : 'text-neutral-950'}`}>
              {formatCurrency(summary.outstanding_amount, summary.currency)}
            </p>
            <p className="mt-1 text-xs text-neutral-500">
              {summary.outstanding_amount > 0 ? 'Owed between people on the trip' : 'Nothing owed'}
            </p>
          </div>

          <div className="rounded-3xl border border-line bg-white p-6">
            <p className="text-sm text-neutral-500">Per person</p>
            <p className="figures mt-2 font-serif text-3xl text-neutral-950">
              {formatCurrency(summary.total_expenses / Math.max(participants.length, 1), summary.currency)}
            </p>
            <p className="mt-1 text-xs text-neutral-500">
              Split between {participants.length} {participants.length === 1 ? 'person' : 'people'}
            </p>
          </div>
        </div>
      )}

      {/* Budget, conversion and settlement only mean something once there is spending. */}
      {summary && summary.total_count > 0 && (
        <>
          <BudgetOverview summary={summary} />
          <CurrencyConverterPanel tripId={tripId} summary={summary} />
          {participants.length > 1 && <ExpenseSettlement tripId={tripId} />}
        </>
      )}

      {/* Category Breakdown */}
      {summary && summary.by_category.length > 0 && (
        <div className="bg-white border border-line rounded-3xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <PieChart className="w-5 h-5 text-neutral-900" />
            <h2 className="text-lg font-semibold text-neutral-900">By category</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {summary.by_category.map((cat) => (
              <div key={cat.category} className="flex items-center gap-3">
                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: categoryHex(cat.category) }} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-neutral-900 truncate">{CATEGORY_LABELS[cat.category] || cat.category}</p>
                  <p className="text-xs text-neutral-500">
                    {formatCurrency(cat.total, cat.currency)} ({cat.count})
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center gap-3">
        <Filter className="w-4 h-4 text-neutral-500" />
        <select
          value={categoryFilter || ''}
          onChange={(e) => setCategoryFilter(e.target.value || undefined)}
          className="h-10 bg-white text-neutral-900 rounded-lg px-4 text-sm border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
        >
          <option value="">All categories</option>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* Expenses List */}
      <div className="space-y-3">
        {expenses.length === 0 ? (
          <div className="rounded-3xl border border-line bg-white p-12 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-mint-soft">
              <Receipt className="h-6 w-6 text-signal" />
            </div>
            {categoryFilter ? (
              <>
                <p className="font-medium text-ink">Nothing in this category yet</p>
                <button
                  onClick={() => setCategoryFilter(undefined)}
                  className="mt-4 inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-medium text-neutral-700 transition-colors hover:bg-fog"
                >
                  Show all categories
                </button>
              </>
            ) : (
              <>
                <p className="font-medium text-ink">No expenses yet</p>
                <p className="mt-1 text-sm text-muted">Log what the group spends and WandrAI works out who owes whom.</p>
                <button
                  onClick={() => {
                    setEditingExpense(null);
                    setShowAddForm(true);
                  }}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-signal px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-signal-hover"
                >
                  <Plus className="h-4 w-4" />
                  Add the first expense
                </button>
              </>
            )}
          </div>
        ) : (
          expenses.map((expense) => (
            <ExpenseCard
              key={expense.id}
              expense={expense}
              participants={participants}
              currentUserId={currentUser?.id}
              onDelete={() => handleDeleteExpense(expense.id)}
              onTogglePaid={handleTogglePaid}
              onEdit={() => {
                setEditingExpense(expense);
                setShowAddForm(true);
              }}
            />
          ))
        )}
      </div>

      {/* Add/Edit Expense Modal */}
      {showAddForm && (
        <ExpenseFormModal
          tripId={tripId}
          participants={participants}
          currentUserId={currentUser?.id}
          tripStartDate={trip?.start_date}
          tripEndDate={trip?.end_date}
          editingExpense={editingExpense}
          onClose={() => {
            setShowAddForm(false);
            setEditingExpense(null);
          }}
        />
      )}
    </div>
  );
}

function CurrencyConverterPanel({ tripId, summary }: { tripId: string; summary: TripExpenseSummary }) {
  const [targetCurrency, setTargetCurrency] = useState('USD');
  const [customAmount, setCustomAmount] = useState<number>(100);

  const { data: convertedSummary, isLoading: summaryLoading } = useQuery({
    queryKey: ['converted-expense-summary', tripId, summary.currency, targetCurrency],
    queryFn: () => currencyConverterService.getConvertedTripSummary(tripId, targetCurrency),
    enabled: !!tripId && !!summary.currency && summary.currency !== targetCurrency,
  });

  const { data: customConversion, isLoading: conversionLoading } = useQuery({
    queryKey: ['currency-convert', customAmount, summary.currency, targetCurrency],
    queryFn: () => currencyConverterService.convert(customAmount, summary.currency, targetCurrency),
    enabled: customAmount > 0 && summary.currency !== targetCurrency,
  });

  const usingBaseCurrency = summary.currency === targetCurrency;

  return (
    <div className="bg-white border border-line rounded-3xl p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-medium text-neutral-950">Currency converter</h3>
          <p className="text-xs text-neutral-500 mt-1">Convert trip totals and quick amounts in real time</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-neutral-500">
          <span className="px-2 py-1 rounded bg-white">Base: {summary.currency}</span>
          <ArrowRight className="h-3 w-3 text-neutral-500" aria-hidden />
          <select
            value={targetCurrency}
            onChange={(e) => setTargetCurrency(e.target.value)}
            className="bg-white text-neutral-900 rounded-lg px-3 py-1.5 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
          >
            {CURRENCIES.map((curr) => (
              <option key={curr.code} value={curr.code}>
                {curr.code}
              </option>
            ))}
          </select>
        </div>
      </div>

      {usingBaseCurrency ? (
        <div className="text-sm text-neutral-500 bg-white/40 border border-neutral-100 rounded-lg p-3">
          Select a different currency to see converted values.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white/40 border border-neutral-100 rounded-lg p-4">
              <p className="text-xs text-neutral-500 mb-1">Converted total expenses</p>
              <p className="text-xl font-bold text-neutral-900">
                {summaryLoading || !convertedSummary
                  ? 'Loading...'
                  : formatCurrency(convertedSummary.total_expenses, targetCurrency)}
              </p>
              <p className="text-xs text-neutral-500 mt-1">
                {formatCurrency(summary.total_expenses, summary.currency)} at rate {convertedSummary?.rate.toFixed(4) ?? '-'}
              </p>
            </div>

            <div className="bg-white/40 border border-neutral-100 rounded-lg p-4">
              <p className="text-xs text-neutral-500 mb-1">Converted outstanding</p>
              <p className="text-xl font-bold text-brass-deep">
                {summaryLoading || !convertedSummary
                  ? 'Loading...'
                  : formatCurrency(convertedSummary.outstanding_amount, targetCurrency)}
              </p>
              <p className="text-xs text-neutral-500 mt-1">
                Original {formatCurrency(summary.outstanding_amount, summary.currency)}
              </p>
            </div>
          </div>

          <div className="bg-white/40 border border-neutral-100 rounded-lg p-4 space-y-3">
            <p className="text-sm text-neutral-600 font-medium">Quick conversion</p>
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
              <input
                type="number"
                min="0"
                step="0.01"
                value={customAmount}
                onChange={(e) => setCustomAmount(parseFloat(e.target.value) || 0)}
                className="w-full sm:w-44 bg-white text-neutral-900 rounded-lg px-3 py-2 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
              />
              <span className="text-sm text-neutral-500">
                {summary.currency} =
              </span>
              <span className="text-sm font-semibold text-neutral-900">
                {conversionLoading || !customConversion
                  ? 'Loading...'
                  : formatCurrency(customConversion.converted_amount, targetCurrency)}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// Expense Card Component
function ExpenseCard({
  expense,
  participants,
  currentUserId,
  onDelete,
  onTogglePaid,
  onEdit,
}: {
  expense: Expense;
  participants: Participant[];
  currentUserId?: string;
  onDelete: () => void;
  onTogglePaid: (expenseId: string, participantId: string, currentPaid: boolean) => void;
  onEdit: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const paidByParticipant = participants.find(p => p.id === expense.paid_by);

  return (
    <div className="bg-white border border-line rounded-3xl p-5 hover:border-line transition-colors">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: categoryHex(expense.category) }} />
            <h3 className="text-lg font-semibold text-neutral-900 truncate">{expense.title}</h3>
            <span className="text-xs text-neutral-500 px-2 py-1 bg-white rounded">
              {CATEGORY_LABELS[expense.category] || expense.category}
            </span>
          </div>
          
          <div className="flex flex-wrap items-center gap-4 text-sm text-neutral-500 mb-3">
            <div className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {format(parseISO(expense.date), 'd MMM yyyy')}
            </div>
            {expense.location && (
              <div className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {expense.location}
              </div>
            )}
            <div className="flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              Paid by {paidByParticipant?.name || 'Unknown'}
            </div>
          </div>

          {expense.notes && (
            <p className="text-sm text-neutral-500 mb-3">{expense.notes}</p>
          )}

          {/* Split Details */}
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="text-xs text-signal hover:text-signal-hover transition-colors"
          >
            {showDetails ? 'Hide' : 'Show'} split details ({expense.split_between.length})
          </button>

          {showDetails && (
            <div className="mt-3 pt-3 border-t border-neutral-100 space-y-2">
              {expense.split_between.map((split) => {
                const participant = participants.find(p => p.id === split.participant_id);
                return (
                  <div key={split.participant_id} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {split.paid ? (
                        <CheckCircle2 className="w-4 h-4 text-signal" />
                      ) : (
                        <XCircle className="w-4 h-4 text-neutral-600" />
                      )}
                      <span className="text-sm text-neutral-600">
                        {participant?.name || 'Unknown'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-neutral-900 font-medium">
                        {formatCurrency(split.amount, expense.currency)}
                      </span>
                      <button
                        onClick={() => onTogglePaid(expense.id, split.participant_id, split.paid)}
                        className={`text-xs px-2 py-1 rounded ${
                          split.paid
                            ? 'bg-mint-soft text-signal hover:bg-mint-soft'
                            : 'bg-white text-neutral-500 hover:bg-neutral-100'
                        } transition-colors`}
                      >
                        {split.paid ? 'Paid' : 'Mark paid'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-start gap-3">
          <div className="text-right">
            <p className="text-2xl font-bold text-neutral-900">
              {formatCurrency(expense.amount, expense.currency)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onEdit}
              className="p-2 rounded-lg bg-white hover:bg-neutral-100 text-neutral-500 hover:text-neutral-900 transition-colors"
              aria-label="Edit expense"
            >
              <Edit className="w-4 h-4" />
            </button>
            <button
              onClick={onDelete}
              className="p-2 rounded-lg bg-white hover:bg-red-100 text-neutral-500 hover:text-red-600 transition-colors"
              aria-label="Delete expense"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Expense Form Modal Component
/** Today while the trip is on; otherwise its first day, so a pre-trip entry lands on the trip. */
function defaultExpenseDate(start?: string, end?: string) {
  const today = format(new Date(), 'yyyy-MM-dd');
  if (!start) return today;
  const first = start.slice(0, 10);
  const last = (end ?? start).slice(0, 10);
  return today >= first && today <= last ? today : first;
}

function ExpenseFormModal({
  tripId,
  participants,
  currentUserId,
  tripStartDate,
  tripEndDate,
  editingExpense,
  onClose,
}: {
  tripId: string;
  participants: Participant[];
  tripStartDate?: string;
  tripEndDate?: string;
  currentUserId?: string;
  editingExpense: Expense | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => authService.getCurrentUser(), staleTime: 5 * 60 * 1000 });
  const userCurrency = me?.currency_preference || 'USD';

  const [formData, setFormData] = useState<Partial<ExpenseCreate>>({
    trip_id: tripId,
    title: editingExpense?.title || '',
    amount: editingExpense?.amount || 0,
    currency: editingExpense?.currency,
    category: editingExpense?.category || 'other',
    // The API sends a timestamp; a date input only shows YYYY-MM-DD.
    date: editingExpense?.date ? String(editingExpense.date).slice(0, 10) : defaultExpenseDate(tripStartDate, tripEndDate),
    // Default to the user's own trip identity so the select shows what will be saved.
    paid_by: editingExpense?.paid_by || participants.find((p) => p.user_id === currentUserId)?.id || currentUserId || '',
    split_between: editingExpense?.split_between.map(s => ({ participant_id: s.participant_id, amount: s.amount })) || [],
    notes: editingExpense?.notes || '',
    location: editingExpense?.location || '',
  });

  // An expense that was split evenly opens with "Split equally" still on.
  const [splitEqually, setSplitEqually] = useState(() => {
    if (!editingExpense) return true;
    const amounts = editingExpense.split_between.map((s) => s.amount);
    return amounts.length > 0 && Math.max(...amounts) - Math.min(...amounts) <= 0.02;
  });
  // New expenses split across everyone until the user changes the selection.
  const [selectionTouched, setSelectionTouched] = useState(!!editingExpense);

  // Until the user picks a currency, new expenses use their profile preference.
  const currency = formData.currency || userCurrency;
  const selectedSplits = selectionTouched
    ? formData.split_between || []
    : participants.map(p => ({ participant_id: p.id, amount: 0 }));
  const splits = splitEqually
    ? equalSplit(formData.amount || 0, selectedSplits.map(s => s.participant_id))
    : selectedSplits;

  const createMutation = useMutation({
    mutationFn: (data: ExpenseCreate) => expenseService.createExpense(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expense-summary', tripId] });
      queryClient.invalidateQueries({ queryKey: ['trip-settlement', tripId] });
      queryClient.invalidateQueries({ queryKey: ['trip-settlement-history', tripId] });
      queryClient.invalidateQueries({ queryKey: ['converted-expense-summary', tripId] });
      toast.success('Expense added');
      onClose();
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.detail || 'Failed to add expense');
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: { id: string; update: any }) => expenseService.updateExpense(data.id, data.update),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expense-summary', tripId] });
      queryClient.invalidateQueries({ queryKey: ['trip-settlement', tripId] });
      queryClient.invalidateQueries({ queryKey: ['trip-settlement-history', tripId] });
      queryClient.invalidateQueries({ queryKey: ['converted-expense-summary', tripId] });
      toast.success('Expense updated');
      onClose();
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.detail || 'Failed to update expense');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.title || !formData.amount || !formData.paid_by || !splits.length) {
      toast.error('Fill in all required fields');
      return;
    }
    if (!splitMatchesTotal(formData.amount, splits)) {
      toast.error('The split amounts must add up to the expense total');
      return;
    }

    const payload = { ...formData, currency, split_between: splits };
    if (editingExpense) {
      updateMutation.mutate({
        id: editingExpense.id,
        update: payload,
      });
    } else {
      createMutation.mutate(payload as ExpenseCreate);
    }
  };

  return createPortal((
    <div className="fixed inset-0 z-[60] flex animate-overlay-in items-center justify-center bg-forest/40 p-4 backdrop-blur-sm">
      <div className="bg-white border border-neutral-100 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto animate-pop-in">
        <div className="sticky top-0 bg-white border-b border-neutral-100 p-6">
          <h2 className="text-xl font-bold text-neutral-900">
            {editingExpense ? 'Edit expense' : 'Add expense'}
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-2">
              Title *
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
              className="w-full bg-white text-neutral-900 rounded-lg px-4 py-2 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
              placeholder="e.g., Hotel accommodation"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-2">
                Amount *
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.amount}
                onChange={(e) => setFormData(prev => ({ ...prev, amount: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-white text-neutral-900 rounded-lg px-4 py-2 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
                placeholder="0.00"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-2">
                Currency *
              </label>
              <select
                value={currency}
                onChange={(e) => setFormData(prev => ({ ...prev, currency: e.target.value }))}
                className="w-full bg-white text-neutral-900 rounded-lg px-4 py-2 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
                required
              >
                {CURRENCIES.map(curr => (
                  <option key={curr.code} value={curr.code}>
                    {curr.symbol} {curr.code} - {curr.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-2">
                Category *
              </label>
              <select
                value={formData.category}
                onChange={(e) => setFormData(prev => ({ ...prev, category: e.target.value as any }))}
                className="w-full bg-white text-neutral-900 rounded-lg px-4 py-2 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
                required
              >
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-2">
                Date *
              </label>
              <input
                type="date"
                value={formData.date}
                onChange={(e) => setFormData(prev => ({ ...prev, date: e.target.value }))}
                className="w-full bg-white text-neutral-900 rounded-lg px-4 py-2 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-2">
              Paid by *
            </label>
            <select
              value={formData.paid_by}
              onChange={(e) => setFormData(prev => ({ ...prev, paid_by: e.target.value }))}
              className="w-full bg-white text-neutral-900 rounded-lg px-4 py-2 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
              required
            >
              <option value="">Select who paid</option>
              {participants.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-2">
              Location
            </label>
            <input
              type="text"
              value={formData.location}
              onChange={(e) => setFormData(prev => ({ ...prev, location: e.target.value }))}
              className="w-full bg-white text-neutral-900 rounded-lg px-4 py-2 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
              placeholder="e.g., Paris, France"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-2">
              Notes
            </label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
              className="w-full bg-white text-neutral-900 rounded-lg px-4 py-2 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
              rows={3}
              placeholder="Additional notes..."
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="block text-sm font-medium text-neutral-600">
                Split between *
              </label>
              <label className="flex items-center gap-2 text-sm text-neutral-500">
                <input
                  type="checkbox"
                  checked={splitEqually}
                  onChange={(e) => {
                    // Start manual editing from the current equal shares.
                    setSelectionTouched(true);
                    setFormData(prev => ({ ...prev, split_between: splits }));
                    setSplitEqually(e.target.checked);
                  }}
                  className="rounded"
                />
                Split equally
              </label>
            </div>
            {participants.length === 0 ? (
              <p className="text-sm text-neutral-500">No participants added yet</p>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {participants.map(p => {
                  const split = splits.find(s => s.participant_id === p.id);
                  return (
                    <div key={p.id} className="flex items-center gap-3 bg-white p-3 rounded-lg">
                      <input
                        type="checkbox"
                        checked={!!split}
                        onChange={(e) => {
                          setSelectionTouched(true);
                          setFormData(prev => ({
                            ...prev,
                            split_between: e.target.checked
                              ? [...selectedSplits, { participant_id: p.id, amount: 0 }]
                              : selectedSplits.filter(s => s.participant_id !== p.id),
                          }));
                        }}
                        className="rounded"
                      />
                      <span className="flex-1 text-sm text-neutral-900">{p.name}</span>
                      {split && !splitEqually && (
                        <input
                          type="number"
                          step="0.01"
                          value={split.amount}
                          onChange={(e) => {
                            const newAmount = parseFloat(e.target.value) || 0;
                            setFormData(prev => ({
                              ...prev,
                              split_between: prev.split_between?.map(s =>
                                s.participant_id === p.id ? { ...s, amount: newAmount } : s
                              ) || []
                            }));
                          }}
                          className="w-24 bg-neutral-100 text-neutral-900 rounded px-2 py-1 text-sm"
                        />
                      )}
                      {split && (
                        <span className="text-sm text-neutral-500">
                          {formatCurrency(split.amount, currency)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 pt-4 border-t border-neutral-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 rounded-lg bg-white text-neutral-900 hover:bg-neutral-100 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending || updateMutation.isPending}
              className="flex-1 px-4 py-2 rounded-lg bg-signal text-white font-medium hover:bg-signal-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
            >
              {(createMutation.isPending || updateMutation.isPending) ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </span>
              ) : (
                editingExpense ? 'Update expense' : 'Add expense'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>), document.body
  );
}
