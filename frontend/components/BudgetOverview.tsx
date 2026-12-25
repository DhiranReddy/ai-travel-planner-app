'use client';

import { TripExpenseSummary } from '@/lib/expense-service';
import { formatCurrency } from '@/lib/currency';
import { DollarSign, TrendingUp, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface BudgetOverviewProps {
  summary: TripExpenseSummary;
}

export default function BudgetOverview({ summary }: BudgetOverviewProps) {
  const hasBudget = summary.trip_budget != null && summary.trip_budget > 0;
  
  if (!hasBudget) {
    return (
      <div className="bg-forest rounded-3xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <DollarSign className="w-5 h-5 text-fog/70" />
          <h3 className="text-lg font-semibold text-fog">Budget tracking</h3>
        </div>
        <div className="text-center py-8">
          <div className="w-12 h-12 rounded-full bg-fog/10 flex items-center justify-center mx-auto mb-3">
            <TrendingUp className="w-6 h-6 text-fog/50" />
          </div>
          <p className="text-sm text-fog/70 mb-1">No budget set for this trip</p>
          <p className="text-xs text-fog/50">Set a budget to track your spending</p>
        </div>
      </div>
    );
  }

  const utilizationPercent = summary.budget_utilization_percent || 0;
  const remaining = summary.budget_remaining || 0;
  const isOverBudget = summary.over_budget;
  const isNearLimit = utilizationPercent >= 80 && !isOverBudget;
  const isHealthy = !isOverBudget && utilizationPercent < 80;

  // Determine progress bar color
  const getProgressColor = () => {
    if (isOverBudget) return 'bg-red-400';
    if (isNearLimit) return 'bg-brass';
    return 'bg-mint';
  };

  const getStatusIcon = () => {
    if (isOverBudget) return <AlertTriangle className="w-5 h-5 text-red-300" />;
    if (isNearLimit) return <AlertTriangle className="w-5 h-5 text-brass" />;
    return <CheckCircle2 className="w-5 h-5 text-mint" />;
  };

  const getStatusText = () => {
    if (isOverBudget) return 'Over budget';
    if (isNearLimit) return 'Approaching limit';
    return 'On track';
  };

  const getStatusColor = () => {
    if (isOverBudget) return 'text-red-300';
    if (isNearLimit) return 'text-brass';
    return 'text-mint';
  };

  return (
    <div className="bg-forest rounded-3xl p-5 sm:p-6">
      <div className="flex items-center justify-between mb-5 sm:mb-6">
        <div className="flex items-center gap-3">
          <DollarSign className="w-5 h-5 text-fog" />
          <h3 className="text-lg font-semibold text-fog">Budget tracking</h3>
        </div>
        <div className="flex items-center gap-2">
          {getStatusIcon()}
          <span className={`text-sm font-medium ${getStatusColor()}`}>
            {getStatusText()}
          </span>
        </div>
      </div>

      {/* Budget Stats */}
      {/* Phones: what's left leads on its own row; the two inputs sit side by side under it. */}
      <div className="figures grid grid-cols-2 gap-4 mb-6 sm:grid-cols-3">
        <div>
          <p className="text-xs text-fog/50 mb-1">Total budget</p>
          <p className="text-xl font-bold text-fog">
            {formatCurrency(summary.trip_budget || 0, summary.currency)}
          </p>
        </div>
        <div>
          <p className="text-xs text-fog/50 mb-1">Spent</p>
          <p className={`text-xl font-bold ${isOverBudget ? 'text-red-300' : 'text-fog'}`}>
            {formatCurrency(summary.total_expenses, summary.currency)}
          </p>
        </div>
        <div className="order-first col-span-2 sm:order-none sm:col-span-1">
          <p className="text-xs text-fog/50 mb-1">Remaining</p>
          <p className={`text-[30px] leading-tight sm:text-xl font-bold ${isOverBudget ? 'text-red-300' : isNearLimit ? 'text-brass' : 'text-mint'}`}>
            {formatCurrency(Math.abs(remaining), summary.currency)}
            {isOverBudget && ' over'}
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-fog/70">Budget utilization</span>
          <span className={`text-sm font-semibold ${getStatusColor()}`}>
            {utilizationPercent.toFixed(1)}%
          </span>
        </div>
        <div className="w-full h-3 bg-fog/10 rounded-full overflow-hidden">
          <div
            className={`h-full ${getProgressColor()} transition-all duration-500 rounded-full`}
            style={{ width: `${Math.min(utilizationPercent, 100)}%` }}
          />
        </div>
      </div>

      {/* Warning Messages */}
      {isOverBudget && (
        <div className="mt-4 p-3 rounded-2xl bg-red-400/15 border border-red-300/30">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-200 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-red-200">Budget exceeded</p>
              <p className="text-xs text-white/70 mt-0.5">
                You&apos;ve exceeded your budget by {formatCurrency(Math.abs(remaining), summary.currency)}. Consider reviewing your expenses.
              </p>
            </div>
          </div>
        </div>
      )}

      {isNearLimit && !isOverBudget && (
        <div className="mt-4 p-3 rounded-2xl bg-brass/15 border border-brass/30">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-brass-soft flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-brass-soft">Approaching budget limit</p>
              <p className="text-xs text-white/70 mt-0.5">
                You&apos;re at {utilizationPercent.toFixed(1)}% of your budget. Only {formatCurrency(remaining, summary.currency)} remaining.
              </p>
            </div>
          </div>
        </div>
      )}

      {isHealthy && (
        <div className="mt-4 p-3 rounded-2xl bg-white/[0.06] border border-white/10">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-mint flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-mint">Budget on track</p>
              <p className="text-xs text-white/70 mt-0.5">
                Spending is within the budget so far.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
