'use client';

import React, { useEffect, useState } from 'react';
import { useAnalytics } from '@/lib/useAnalytics';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
} from 'recharts';
import {
  DollarSign,
  TrendingUp,
  Users,
  Zap,
  AlertCircle,
  Loader,
} from 'lucide-react';

interface AnalyticsDashboardProps {
  tripId: string;
  tripName: string;
  budgetLimit?: number;
}

const COLORS = [
  '#3b82f6', // blue
  '#ef4444', // red
  '#10b981', // green
  '#f59e0b', // amber
  '#8b5cf6', // purple
  '#ec4899', // pink
  '#14b8a6', // teal
  '#f97316', // orange
];

export function AnalyticsDashboard({
  tripId,
  tripName,
  budgetLimit,
}: AnalyticsDashboardProps) {
  const {
    loading,
    error,
    getOverview,
    getSpendingByCategory,
    getSpendingByPerson,
    getBudgetStatus,
    getSettlementsSummary,
  } = useAnalytics();

  const [overview, setOverview] = useState<any>(null);
  const [categoryData, setCategoryData] = useState<any>(null);
  const [personData, setPersonData] = useState<any>(null);
  const [budgetStatus, setBudgetStatus] = useState<any>(null);
  const [settlements, setSettlements] = useState<any>(null);

  useEffect(() => {
    const loadAnalytics = async () => {
      const [ov, cat, per, budget, sett] = await Promise.all([
        getOverview(tripId),
        getSpendingByCategory(tripId),
        getSpendingByPerson(tripId),
        getBudgetStatus(tripId, budgetLimit),
        getSettlementsSummary(tripId),
      ]);

      setOverview(ov);
      setCategoryData(cat);
      setPersonData(per);
      setBudgetStatus(budget);
      setSettlements(sett);
    };

    loadAnalytics();
  }, [tripId, budgetLimit, getOverview, getSpendingByCategory, getSpendingByPerson, getBudgetStatus, getSettlementsSummary]);

  if (loading && !overview) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader className="w-6 h-6 animate-spin text-blue-600" />
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-700">
        {error}
      </div>
    );
  }

  // Prepare chart data
  const categoryChartData = categoryData?.top_categories || [];
  const personChartData = personData && Array.isArray(personData)
    ? personData.map((p: any) => ({
        name: p.name,
        paid: parseFloat(p.paid_amount),
        owes: parseFloat(p.owes_amount),
      }))
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-2 mb-6">
        <TrendingUp className="w-5 h-5 text-blue-600" />
        <h2 className="text-xl font-bold text-slate-800">Trip Analytics</h2>
      </div>

      {/* Summary Cards */}
      {overview && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Total Spent */}
          <div className="rounded-lg bg-white border border-slate-200 p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-600">Total Spent</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">
                  ${parseFloat(overview.spending.total).toFixed(2)}
                </p>
              </div>
              <DollarSign className="w-5 h-5 text-blue-600 mt-1" />
            </div>
          </div>

          {/* Daily Average */}
          <div className="rounded-lg bg-white border border-slate-200 p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-600">Daily Average</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">
                  ${parseFloat(overview.spending.daily_average).toFixed(2)}
                </p>
              </div>
              <TrendingUp className="w-5 h-5 text-green-600 mt-1" />
            </div>
          </div>

          {/* Per Transaction */}
          <div className="rounded-lg bg-white border border-slate-200 p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-600">Per Transaction</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">
                  ${parseFloat(overview.spending.per_transaction).toFixed(2)}
                </p>
              </div>
              <Zap className="w-5 h-5 text-orange-600 mt-1" />
            </div>
          </div>

          {/* Transaction Count */}
          <div className="rounded-lg bg-white border border-slate-200 p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-600">Transactions</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">
                  {overview.spending.transaction_count}
                </p>
              </div>
              <Users className="w-5 h-5 text-purple-600 mt-1" />
            </div>
          </div>
        </div>
      )}

      {/* Budget Status */}
      {budgetStatus && budgetStatus.has_budget && (
        <div
          className={`rounded-lg border p-4 ${
            budgetStatus.is_over_budget
              ? 'bg-red-50 border-red-200'
              : 'bg-green-50 border-green-200'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-medium text-slate-800">Budget Status</h3>
            {budgetStatus.is_over_budget && (
              <AlertCircle className="w-5 h-5 text-red-600" />
            )}
          </div>

          <div className="grid grid-cols-3 gap-4 text-sm mb-3">
            <div>
              <p className="text-slate-600">Budget Limit</p>
              <p className="text-lg font-bold text-slate-800">
                ${budgetStatus.budget_limit.toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-slate-600">Spent</p>
              <p className="text-lg font-bold text-slate-800">
                ${budgetStatus.total_spent.toFixed(2)}
              </p>
            </div>
            <div>
              <p className="text-slate-600">Remaining</p>
              <p
                className={`text-lg font-bold ${
                  budgetStatus.remaining >= 0
                    ? 'text-green-600'
                    : 'text-red-600'
                }`}
              >
                ${budgetStatus.remaining.toFixed(2)}
              </p>
            </div>
          </div>

          {/* Progress bar */}
          <div className="w-full bg-slate-200 rounded-full h-2">
            <div
              className={`h-2 rounded-full transition-all ${
                budgetStatus.is_over_budget ? 'bg-red-500' : 'bg-green-500'
              }`}
              style={{
                width: `${Math.min(budgetStatus.percentage_used, 100)}%`,
              }}
            />
          </div>
          <p className="text-xs text-slate-600 mt-2">
            {budgetStatus.percentage_used.toFixed(1)}% of budget used
          </p>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Spending by Category */}
        {categoryChartData.length > 0 && (
          <div className="rounded-lg bg-white border border-slate-200 p-4">
            <h3 className="font-medium text-slate-800 mb-4">Top Spending Categories</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={categoryChartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="category" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="amount" fill="#3b82f6" name="Amount" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Spending Distribution Pie */}
        {categoryChartData.length > 0 && (
          <div className="rounded-lg bg-white border border-slate-200 p-4">
            <h3 className="font-medium text-slate-800 mb-4">Category Distribution</h3>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={categoryChartData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ category, percentage }: { category: string; percentage: number }) => `${category} ${percentage}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="amount"
                >
                  {categoryChartData.map((entry: any, index: number) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: any) => `$${value.toFixed(2)}`} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Per-Person Spending */}
        {personChartData.length > 0 && (
          <div className="rounded-lg bg-white border border-slate-200 p-4 lg:col-span-2">
            <h3 className="font-medium text-slate-800 mb-4">Per-Person Spending</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={personChartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="paid" fill="#10b981" name="Paid" />
                <Bar dataKey="owes" fill="#ef4444" name="Owes" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Settlement Summary */}
      {settlements && (
        <div className="rounded-lg bg-white border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-medium text-slate-800">Settlement Status</h3>
            {settlements.fully_settled ? (
              <span className="text-xs px-2 py-1 bg-green-100 text-green-700 rounded-full">
                Fully Settled
              </span>
            ) : (
              <span className="text-xs px-2 py-1 bg-orange-100 text-orange-700 rounded-full">
                {settlements.unsettled_count} Unsettled
              </span>
            )}
          </div>

          <div className="space-y-2">
            {settlements.balances.map((balance: any) => (
              <div
                key={balance.participant_id}
                className="flex items-center justify-between p-3 bg-slate-50 rounded-lg"
              >
                <div>
                  <p className="font-medium text-slate-800">{balance.name}</p>
                  <p className="text-xs text-slate-600">{balance.status}</p>
                </div>
                <div
                  className={`text-lg font-bold ${
                    balance.balance > 0 ? 'text-green-600' : 'text-red-600'
                  }`}
                >
                  ${Math.abs(balance.balance).toFixed(2)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
