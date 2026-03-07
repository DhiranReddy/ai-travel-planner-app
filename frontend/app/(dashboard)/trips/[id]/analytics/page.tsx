'use client';

import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { tripService } from '@/lib/trip-service';
import { expenseService } from '@/lib/expense-service';
import { formatCurrency } from '@/lib/currency';
import Link from 'next/link';
import { format } from 'date-fns';
import {
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Calendar,
  PieChart as PieChartIcon,
  BarChart3,
  Activity,
  AlertCircle,
  Sparkles,
  Target,
  Wallet,
  Receipt,
} from 'lucide-react';

// Category colors for consistent theming
const CATEGORY_COLORS: Record<string, string> = {
  accommodation: '#3b82f6', // blue
  transportation: '#8b5cf6', // violet
  food: '#f59e0b', // amber
  activities: '#10b981', // emerald
  shopping: '#ec4899', // pink
  entertainment: '#ef4444', // red
  other: '#6b7280', // gray
};

const CATEGORY_LABELS: Record<string, string> = {
  accommodation: 'Accommodation',
  transportation: 'Transportation',
  food: 'Food & Dining',
  activities: 'Activities',
  shopping: 'Shopping',
  entertainment: 'Entertainment',
  other: 'Other',
};

export default function AnalyticsPage() {
  const router = useRouter();
  const params = useParams();
  const tripId = params?.id as string;

  // Fetch trip data
  const { data: trip, isLoading: loadingTrip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  // Fetch analytics data
  const { data: analytics, isLoading: loadingAnalytics } = useQuery({
    queryKey: ['expense-analytics', tripId],
    queryFn: () => expenseService.getTripExpenseAnalytics(tripId),
    enabled: !!tripId,
  });

  const isLoading = loadingTrip || loadingAnalytics;

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!trip || !analytics) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center gap-4 text-neutral-400">
        <AlertCircle className="w-8 h-8" />
        <p>Failed to load analytics data</p>
      </div>
    );
  }

  const budgetProgress = analytics.budget
    ? Math.min((analytics.total_spent / analytics.budget) * 100, 100)
    : 0;
  const budgetRemaining = analytics.budget ? analytics.budget - analytics.total_spent : 0;
  const isOverBudget = analytics.budget ? analytics.total_spent > analytics.budget : false;

  // Find max daily spending for scaling
  const maxDailySpending = Math.max(...analytics.daily_spending.map((d) => d.amount), 1);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            href={`/dashboard/trips/${tripId}`}
            className="w-9 h-9 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-center hover:bg-neutral-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-neutral-400" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-neutral-400" />
              <h1 className="text-xl font-semibold">Budget Analytics</h1>
            </div>
            <p className="text-xs text-neutral-500 mt-0.5">{trip.name}</p>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Spent */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">Total Spent</p>
            <Wallet className="w-4 h-4 text-blue-400" />
          </div>
          <p className="text-2xl font-bold text-white">
            {formatCurrency(analytics.total_spent, analytics.currency)}
          </p>
          {analytics.budget && (
            <p className="text-xs text-neutral-500 mt-1">
              of {formatCurrency(analytics.budget, analytics.currency)} budget
            </p>
          )}
        </div>

        {/* Budget Remaining */}
        {analytics.budget && (
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
                {isOverBudget ? 'Over Budget' : 'Remaining'}
              </p>
              {isOverBudget ? (
                <TrendingDown className="w-4 h-4 text-red-400" />
              ) : (
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              )}
            </div>
            <p className={`text-2xl font-bold ${isOverBudget ? 'text-red-400' : 'text-emerald-400'}`}>
              {formatCurrency(Math.abs(budgetRemaining), analytics.currency)}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              {isOverBudget ? 'exceeded' : 'left in budget'}
            </p>
          </div>
        )}

        {/* Average Daily */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">Daily Average</p>
            <Calendar className="w-4 h-4 text-violet-400" />
          </div>
          <p className="text-2xl font-bold text-white">
            {formatCurrency(analytics.average_daily, analytics.currency)}
          </p>
          <p className="text-xs text-neutral-500 mt-1">
            across {analytics.days_tracked} {analytics.days_tracked === 1 ? 'day' : 'days'}
          </p>
        </div>

        {/* Total Expenses Count */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">Total Expenses</p>
            <Receipt className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-white">{analytics.top_expenses.length}</p>
          <p className="text-xs text-neutral-500 mt-1">tracked transactions</p>
        </div>
      </div>

      {/* Budget Progress Bar */}
      {analytics.budget && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-blue-400" />
              Budget Progress
            </h3>
            <span
              className={`text-sm font-bold ${
                isOverBudget ? 'text-red-400' : budgetProgress >= 80 ? 'text-amber-400' : 'text-emerald-400'
              }`}
            >
              {budgetProgress.toFixed(1)}%
            </span>
          </div>
          <div className="h-3 bg-neutral-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                isOverBudget
                  ? 'bg-gradient-to-r from-red-500 to-red-600'
                  : budgetProgress >= 80
                  ? 'bg-gradient-to-r from-amber-500 to-amber-600'
                  : 'bg-gradient-to-r from-emerald-500 to-emerald-600'
              }`}
              style={{ width: `${Math.min(budgetProgress, 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between mt-2 text-xs text-neutral-500">
            <span>{formatCurrency(analytics.total_spent, analytics.currency)} spent</span>
            <span>{formatCurrency(analytics.budget, analytics.currency)} budget</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Breakdown */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-5 flex items-center gap-2">
            <PieChartIcon className="w-4 h-4 text-blue-400" />
            Spending by Category
          </h3>

          {analytics.by_category.length === 0 ? (
            <div className="text-center py-12 text-neutral-500">
              <Activity className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No expenses yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {analytics.by_category.map((cat) => (
                <div key={cat.category} className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: CATEGORY_COLORS[cat.category] || '#6b7280' }}
                      />
                      <span className="text-white font-medium">
                        {CATEGORY_LABELS[cat.category] || cat.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-neutral-400">{cat.percentage.toFixed(1)}%</span>
                      <span className="text-white font-semibold">
                        {formatCurrency(cat.amount, analytics.currency)}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${cat.percentage}%`,
                        backgroundColor: CATEGORY_COLORS[cat.category] || '#6b7280',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Expenses */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-5 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            Top Expenses
          </h3>

          {analytics.top_expenses.length === 0 ? (
            <div className="text-center py-12 text-neutral-500">
              <Receipt className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No expenses yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {analytics.top_expenses.map((expense, index) => (
                <div
                  key={expense.id}
                  className="flex items-center gap-3 p-3 rounded-xl bg-neutral-800/50 border border-neutral-800 hover:bg-neutral-800 transition-colors"
                >
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-neutral-900 border border-neutral-700 flex-shrink-0">
                    <span className="text-xs font-bold text-neutral-400">{index + 1}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white truncate">{expense.title}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span
                        className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                        style={{
                          backgroundColor: `${CATEGORY_COLORS[expense.category]}15`,
                          color: CATEGORY_COLORS[expense.category] || '#6b7280',
                        }}
                      >
                        {CATEGORY_LABELS[expense.category] || expense.category}
                      </span>
                      <span className="text-xs text-neutral-500">
                        {format(new Date(expense.date), 'MMM dd')}
                      </span>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-white flex-shrink-0">
                    {formatCurrency(expense.amount, analytics.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Daily Spending Trend */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-white mb-5 flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          Daily Spending Trend
        </h3>

        {analytics.daily_spending.length === 0 ? (
          <div className="text-center py-12 text-neutral-500">
            <Calendar className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No daily spending data yet</p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Chart */}
            <div className="flex items-end gap-2 h-48">
              {analytics.daily_spending.map((day) => {
                const heightPercent = (day.amount / maxDailySpending) * 100;
                return (
                  <div key={day.date} className="flex-1 flex flex-col items-center gap-2 group">
                    <div className="relative w-full h-full flex items-end">
                      <div
                        className="w-full bg-gradient-to-t from-blue-500 to-blue-400 rounded-t-lg transition-all duration-300 hover:from-blue-400 hover:to-blue-300 cursor-pointer relative group"
                        style={{ height: `${heightPercent}%`, minHeight: '4px' }}
                      >
                        {/* Tooltip */}
                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                          <div className="bg-black border border-neutral-700 rounded-lg px-3 py-2 whitespace-nowrap shadow-xl">
                            <p className="text-xs font-semibold text-white">
                              {formatCurrency(day.amount, analytics.currency)}
                            </p>
                            <p className="text-[10px] text-neutral-400">
                              {format(new Date(day.date), 'MMM dd, yyyy')}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] text-neutral-500 font-medium">
                      {format(new Date(day.date), 'MM/dd')}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Legend */}
            <div className="flex items-center justify-between pt-4 border-t border-neutral-800">
              <div className="text-xs text-neutral-500">
                Peak: {formatCurrency(maxDailySpending, analytics.currency)}
              </div>
              <div className="text-xs text-neutral-500">
                Average: {formatCurrency(analytics.average_daily, analytics.currency)}/day
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
