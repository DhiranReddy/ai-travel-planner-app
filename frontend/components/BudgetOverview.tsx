'use client';

import React from 'react';
import { TripExpenseSummary } from '@/lib/expense-service';
import { formatCurrency } from '@/lib/currency';
import { DollarSign, TrendingUp, TrendingDown, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface BudgetOverviewProps {
  summary: TripExpenseSummary;
}

export default function BudgetOverview({ summary }: BudgetOverviewProps) {
  const hasBudget = summary.trip_budget != null && summary.trip_budget > 0;
  
  if (!hasBudget) {
    return (
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <DollarSign className="w-5 h-5 text-neutral-400" />
          <h3 className="text-lg font-semibold text-white">Budget Tracking</h3>
        </div>
        <div className="text-center py-8">
          <div className="w-12 h-12 rounded-full bg-neutral-800 flex items-center justify-center mx-auto mb-3">
            <TrendingUp className="w-6 h-6 text-neutral-600" />
          </div>
          <p className="text-sm text-neutral-400 mb-1">No budget set for this trip</p>
          <p className="text-xs text-neutral-500">Set a budget to track your spending</p>
        </div>
      </div>
    );
  }

  const utilizationPercent = summary.budget_utilization_percent || 0;
  const remaining = summary.budget_remaining || 0;
  const isOverBudget = summary.over_budget;
  const isNearLimit = utilizationPercent >= 80 && !isOverBudget;
  const isHealthy = utilizationPercent < 80;

  // Determine progress bar color
  const getProgressColor = () => {
    if (isOverBudget) return 'bg-red-500';
    if (isNearLimit) return 'bg-amber-500';
    return 'bg-emerald-500';
  };

  const getStatusIcon = () => {
    if (isOverBudget) return <AlertTriangle className="w-5 h-5 text-red-400" />;
    if (isNearLimit) return <AlertTriangle className="w-5 h-5 text-amber-400" />;
    return <CheckCircle2 className="w-5 h-5 text-emerald-400" />;
  };

  const getStatusText = () => {
    if (isOverBudget) return 'Over Budget';
    if (isNearLimit) return 'Approaching Limit';
    return 'On Track';
  };

  const getStatusColor = () => {
    if (isOverBudget) return 'text-red-400';
    if (isNearLimit) return 'text-amber-400';
    return 'text-emerald-400';
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <DollarSign className="w-5 h-5 text-white" />
          <h3 className="text-lg font-semibold text-white">Budget Tracking</h3>
        </div>
        <div className="flex items-center gap-2">
          {getStatusIcon()}
          <span className={`text-sm font-medium ${getStatusColor()}`}>
            {getStatusText()}
          </span>
        </div>
      </div>

      {/* Budget Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div>
          <p className="text-xs text-neutral-500 mb-1">Total Budget</p>
          <p className="text-xl font-bold text-white">
            {formatCurrency(summary.trip_budget || 0, summary.currency)}
          </p>
        </div>
        <div>
          <p className="text-xs text-neutral-500 mb-1">Spent</p>
          <p className={`text-xl font-bold ${isOverBudget ? 'text-red-400' : 'text-white'}`}>
            {formatCurrency(summary.total_expenses, summary.currency)}
          </p>
        </div>
        <div>
          <p className="text-xs text-neutral-500 mb-1">Remaining</p>
          <p className={`text-xl font-bold ${isOverBudget ? 'text-red-400' : isNearLimit ? 'text-amber-400' : 'text-emerald-400'}`}>
            {formatCurrency(Math.abs(remaining), summary.currency)}
            {isOverBudget && ' over'}
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-neutral-400">Budget Utilization</span>
          <span className={`text-sm font-semibold ${getStatusColor()}`}>
            {utilizationPercent.toFixed(1)}%
          </span>
        </div>
        <div className="w-full h-3 bg-neutral-800 rounded-full overflow-hidden">
          <div
            className={`h-full ${getProgressColor()} transition-all duration-500 rounded-full`}
            style={{ width: `${Math.min(utilizationPercent, 100)}%` }}
          />
        </div>
      </div>

      {/* Warning Messages */}
      {isOverBudget && (
        <div className="mt-4 p-3 rounded-lg bg-red-950/30 border border-red-800/30">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-red-400">Budget Exceeded</p>
              <p className="text-xs text-red-400/80 mt-0.5">
                You&apos;ve exceeded your budget by {formatCurrency(Math.abs(remaining), summary.currency)}. Consider reviewing your expenses.
              </p>
            </div>
          </div>
        </div>
      )}

      {isNearLimit && !isOverBudget && (
        <div className="mt-4 p-3 rounded-lg bg-amber-950/30 border border-amber-800/30">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-400">Approaching Budget Limit</p>
              <p className="text-xs text-amber-400/80 mt-0.5">
                You&apos;re at {utilizationPercent.toFixed(1)}% of your budget. Only {formatCurrency(remaining, summary.currency)} remaining.
              </p>
            </div>
          </div>
        </div>
      )}

      {isHealthy && (
        <div className="mt-4 p-3 rounded-lg bg-emerald-950/20 border border-emerald-800/30">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-emerald-400">Budget On Track</p>
              <p className="text-xs text-emerald-400/80 mt-0.5">
                You&apos;re managing your budget well. Keep it up!
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
