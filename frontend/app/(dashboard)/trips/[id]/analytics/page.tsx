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
      <div className="min-h-screen bg-neutral-900 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!trip || !analytics) {
    return (
      <div className="min-h-screen bg-neutral-900 flex flex-col items-center justify-center gap-4 text-neutral-500">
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
            className="w-9 h-9 rounded-xl bg-white border border-neutral-100 flex items-center justify-center hover:bg-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-neutral-500" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-neutral-500" />
              <h1 className="text-xl font-semibold">Budget Analytics</h1>
            </div>
            <p className="text-xs text-neutral-500 mt-0.5">{trip.name}</p>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Spent */}
        <div className="bg-white border border-neutral-100 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">Total Spent</p>
            <Wallet className="w-4 h-4 text-blue-400" />
          </div>
          <p className="text-2xl font-bold text-neutral-900">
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
          <div className="bg-white border border-neutral-100 rounded-2xl p-5">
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
        <div className="bg-white border border-neutral-100 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">Daily Average</p>
            <Calendar className="w-4 h-4 text-violet-400" />
          </div>
          <p className="text-2xl font-bold text-neutral-900">
            {formatCurrency(analytics.average_daily, analytics.currency)}
          </p>
          <p className="text-xs text-neutral-500 mt-1">
            across {analytics.days_tracked} {analytics.days_tracked === 1 ? 'day' : 'days'}
          </p>
        </div>

        {/* Total Expenses Count */}
        <div className="bg-white border border-neutral-100 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">Total Expenses</p>
            <Receipt className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-neutral-900">{analytics.top_expenses.length}</p>
          <p className="text-xs text-neutral-500 mt-1">tracked transactions</p>
        </div>
      </div>

      {/* Budget Progress Bar */}
      {analytics.budget && (
        <div className="bg-white border border-neutral-100 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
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
          <div className="h-3 bg-white rounded-full overflow-hidden">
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

      {/* Budget vs Actual Comparison */}
      {analytics.budget && (
        <div className="bg-white border border-neutral-100 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-neutral-900 mb-5 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-violet-400" />
            Budget vs Actual
          </h3>

          <div className="space-y-6">
            {/* Budget Bar */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-neutral-500">Budget</span>
                <span className="text-sm font-semibold text-emerald-400">
                  {formatCurrency(analytics.budget, analytics.currency)}
                </span>
              </div>
              <div className="h-10 bg-white rounded-xl overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-emerald-600 flex items-center justify-end pr-3"
                  style={{ width: '100%' }}
                >
                  <span className="text-xs font-bold text-neutral-900">100%</span>
                </div>
              </div>
            </div>

            {/* Actual Spending Bar */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-neutral-500">Actual Spending</span>
                <span className={`text-sm font-semibold ${isOverBudget ? 'text-red-400' : 'text-blue-400'}`}>
                  {formatCurrency(analytics.total_spent, analytics.currency)}
                </span>
              </div>
              <div className="h-10 bg-white rounded-xl overflow-hidden">
                <div
                  className={`h-full flex items-center justify-end pr-3 ${
                    isOverBudget
                      ? 'bg-gradient-to-r from-red-500 to-red-600'
                      : 'bg-gradient-to-r from-blue-500 to-blue-600'
                  }`}
                  style={{ width: `${Math.min(budgetProgress, 100)}%` }}
                >
                  <span className="text-xs font-bold text-neutral-900">{budgetProgress.toFixed(0)}%</span>
                </div>
              </div>
            </div>

            {/* Difference */}
            <div className="pt-4 border-t border-neutral-100">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-neutral-900">
                  {isOverBudget ? 'Over Budget' : 'Remaining'}
                </span>
                <div className="flex items-center gap-2">
                  {isOverBudget ? (
                    <TrendingDown className="w-4 h-4 text-red-400" />
                  ) : (
                    <TrendingUp className="w-4 h-4 text-emerald-400" />
                  )}
                  <span className={`text-lg font-bold ${isOverBudget ? 'text-red-400' : 'text-emerald-400'}`}>
                    {formatCurrency(Math.abs(budgetRemaining), analytics.currency)}
                  </span>
                </div>
              </div>
              {isOverBudget && (
                <p className="text-xs text-red-400/80 mt-2">
                  You&apos;ve exceeded your budget by {((analytics.total_spent / analytics.budget - 1) * 100).toFixed(1)}%
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Breakdown - Pie Chart */}
        <div className="bg-white border border-neutral-100 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-neutral-900 mb-5 flex items-center gap-2">
            <PieChartIcon className="w-4 h-4 text-blue-400" />
            Spending by Category
          </h3>

          {analytics.by_category.length === 0 ? (
            <div className="text-center py-12 text-neutral-500">
              <Activity className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No expenses yet</p>
            </div>
          ) : (
            <div className="flex flex-col lg:flex-row items-center gap-6">
              {/* Donut Chart */}
              <div className="relative w-48 h-48 flex-shrink-0">
                <svg viewBox="0 0 200 200" className="transform -rotate-90">
                  {(() => {
                    let cumulativePercent = 0;
                    return analytics.by_category.map((cat, index) => {
                      const strokeDasharray = `${cat.percentage} ${100 - cat.percentage}`;
                      const strokeDashoffset = -cumulativePercent;
                      cumulativePercent += cat.percentage;
                      return (
                        <circle
                          key={cat.category}
                          cx="100"
                          cy="100"
                          r="80"
                          fill="none"
                          stroke={CATEGORY_COLORS[cat.category] || '#6b7280'}
                          strokeWidth="35"
                          strokeDasharray={strokeDasharray}
                          strokeDashoffset={strokeDashoffset}
                          pathLength="100"
                          className="transition-all duration-500"
                        />
                      );
                    });
                  })()}
                </svg>
                {/* Center text */}
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <p className="text-xs text-neutral-500">Total</p>
                  <p className="text-lg font-bold text-neutral-900">
                    {formatCurrency(analytics.total_spent, analytics.currency)}
                  </p>
                </div>
              </div>

              {/* Legend */}
              <div className="flex-1 space-y-2">
                {analytics.by_category.map((cat) => (
                  <div key={cat.category} className="flex items-center justify-between text-sm py-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full flex-shrink-0"
                        style={{ backgroundColor: CATEGORY_COLORS[cat.category] || '#6b7280' }}
                      />
                      <span className="text-neutral-900 font-medium">
                        {CATEGORY_LABELS[cat.category] || cat.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-neutral-500">{cat.percentage.toFixed(1)}%</span>
                      <span className="text-neutral-900 font-semibold">
                        {formatCurrency(cat.amount, analytics.currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Top Expenses */}
        <div className="bg-white border border-neutral-100 rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-neutral-900 mb-5 flex items-center gap-2">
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
                  className="flex items-center gap-3 p-3 rounded-xl bg-white/50 border border-neutral-100 hover:bg-white transition-colors"
                >
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-white border border-neutral-200 flex-shrink-0">
                    <span className="text-xs font-bold text-neutral-500">{index + 1}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-neutral-900 truncate">{expense.title}</p>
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
                  <span className="text-sm font-bold text-neutral-900 flex-shrink-0">
                    {formatCurrency(expense.amount, analytics.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Daily Spending Trend - Line Chart */}
      <div className="bg-white border border-neutral-100 rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-neutral-900 mb-5 flex items-center gap-2">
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
            {/* Line Chart */}
            <div className="relative h-48 pt-4">
              <svg className="w-full h-full" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="lineGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
                  </linearGradient>
                </defs>
                
                {/* Area fill */}
                <path
                  d={(() => {
                    const width = 100;
                    const height = 100;
                    const points = analytics.daily_spending.map((day, i) => {
                      const x = (i / (analytics.daily_spending.length - 1)) * width;
                      const y = height - (day.amount / maxDailySpending) * height;
                      return `${x},${y}`;
                    });
                    return `M 0,${height} L ${points.join(' L ')} L ${width},${height} Z`;
                  })()}
                  fill="url(#lineGradient)"
                  vectorEffect="non-scaling-stroke"
                />
                
                {/* Line */}
                <polyline
                  points={analytics.daily_spending.map((day, i) => {
                    const x = (i / (analytics.daily_spending.length - 1)) * 100;
                    const y = 100 - (day.amount / maxDailySpending) * 100;
                    return `${x},${y}`;
                  }).join(' ')}
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="0.5"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
              
              {/* Data points */}
              <div className="absolute inset-0 flex items-end">
                {analytics.daily_spending.map((day, i) => {
                  const heightPercent = (day.amount / maxDailySpending) * 100;
                  const widthPercent = (i / (analytics.daily_spending.length - 1)) * 100;
                  return (
                    <div
                      key={day.date}
                      className="absolute group"
                      style={{
                        left: `${widthPercent}%`,
                        bottom: `${heightPercent}%`,
                        transform: 'translate(-50%, 50%)',
                      }}
                    >
                      <div className="w-2 h-2 bg-blue-500 rounded-full border-2 border-neutral-900 cursor-pointer hover:scale-150 transition-transform" />
                      
                      {/* Tooltip */}
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                        <div className="bg-neutral-900 border border-neutral-200 rounded-lg px-3 py-2 whitespace-nowrap shadow-xl">
                          <p className="text-xs font-semibold text-neutral-900">
                            {formatCurrency(day.amount, analytics.currency)}
                          </p>
                          <p className="text-[10px] text-neutral-500">
                            {format(new Date(day.date), 'MMM dd, yyyy')}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* X-axis labels */}
            <div className="flex justify-between px-1">
              {analytics.daily_spending.map((day, i) => {
                // Show every nth label to avoid crowding
                const showLabel = analytics.daily_spending.length <= 7 || i % Math.ceil(analytics.daily_spending.length / 7) === 0 || i === analytics.daily_spending.length - 1;
                return showLabel ? (
                  <span key={day.date} className="text-[10px] text-neutral-500 font-medium">
                    {format(new Date(day.date), 'M/d')}
                  </span>
                ) : (
                  <span key={day.date} className="text-[10px]" />
                );
              })}
            </div>

            {/* Legend */}
            <div className="flex items-center justify-between pt-4 border-t border-neutral-100">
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
