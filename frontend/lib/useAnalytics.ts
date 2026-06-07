/**
 * useAnalytics hook for retrieving and managing trip analytics
 */

import { useState, useCallback } from 'react';
import { apiClient } from './api-client';

export interface SpendingBreakdown {
  total: number;
  daily_average: number;
  per_transaction: number;
  transaction_count: number;
}

export interface CategoryBreakdown {
  [category: string]: number;
}

export interface PersonSpending {
  participant_id: string;
  name: string;
  paid_amount: number;
  owes_amount: number;
  balance: number;
  expenses_count: number;
}

export interface BudgetStatus {
  has_budget: boolean;
  budget_limit?: number;
  total_spent?: number;
  remaining?: number;
  percentage_used?: number;
  is_over_budget?: boolean;
  overage_amount?: number;
  currency?: string;
}

export interface AnalyticsOverview {
  trip_id: string;
  trip_name: string;
  duration_days: number;
  spending: SpendingBreakdown;
  by_category: CategoryBreakdown;
  by_person: Record<string, PersonSpending>;
  currency: string;
}

export interface TopCategory {
  category: string;
  amount: number;
  percentage: number;
}

export interface CategoryAnalytics {
  trip_id: string;
  all_categories: CategoryBreakdown;
  top_categories: TopCategory[];
  currency: string;
}

export interface Settlement {
  participant_id: string;
  name: string;
  balance: number;
  status: 'owed' | 'owes' | 'settled';
}

export interface SettlementsSummary {
  trip_id: string;
  balances: Settlement[];
  total_spent: number;
  settled_count: number;
  unsettled_count: number;
  fully_settled: boolean;
  currency: string;
}

interface UseAnalyticsState {
  loading: boolean;
  error: string | null;
  success: boolean;
}

export function useAnalytics() {
  const [state, setState] = useState<UseAnalyticsState>({
    loading: false,
    error: null,
    success: false,
  });

  /**
   * Get analytics overview for a trip
   */
  const getOverview = useCallback(async (tripId: string): Promise<AnalyticsOverview | null> => {
    setState({ loading: true, error: null, success: false });
    try {
      const response = await apiClient.get(`/analytics/trips/${tripId}/overview`);
      setState({ loading: false, error: null, success: true });
      return response.data;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load analytics';
      setState({ loading: false, error: errorMessage, success: false });
      return null;
    }
  }, []);

  /**
   * Get spending breakdown by category
   */
  const getSpendingByCategory = useCallback(
    async (tripId: string): Promise<CategoryAnalytics | null> => {
      setState({ loading: true, error: null, success: false });
      try {
        const response = await apiClient.get(`/analytics/trips/${tripId}/spending-by-category`);
        setState({ loading: false, error: null, success: true });
        return response.data;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to load category breakdown';
        setState({ loading: false, error: errorMessage, success: false });
        return null;
      }
    },
    []
  );

  /**
   * Get per-person spending breakdown
   */
  const getSpendingByPerson = useCallback(
    async (tripId: string): Promise<PersonSpending[] | null> => {
      setState({ loading: true, error: null, success: false });
      try {
        const response = await apiClient.get(`/analytics/trips/${tripId}/spending-by-person`);
        setState({ loading: false, error: null, success: true });
        return response.data.participants;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to load per-person breakdown';
        setState({ loading: false, error: errorMessage, success: false });
        return null;
      }
    },
    []
  );

  /**
   * Get budget status
   */
  const getBudgetStatus = useCallback(
    async (tripId: string, budgetLimit?: number): Promise<BudgetStatus | null> => {
      setState({ loading: true, error: null, success: false });
      try {
        let url = `/analytics/trips/${tripId}/budget-status`;
        if (budgetLimit) {
          url += `?budget_limit=${budgetLimit}`;
        }
        const response = await apiClient.get(url);
        setState({ loading: false, error: null, success: true });
        return response.data;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to load budget status';
        setState({ loading: false, error: errorMessage, success: false });
        return null;
      }
    },
    []
  );

  /**
   * Get settlements summary
   */
  const getSettlementsSummary = useCallback(
    async (tripId: string): Promise<SettlementsSummary | null> => {
      setState({ loading: true, error: null, success: false });
      try {
        const response = await apiClient.get(`/analytics/trips/${tripId}/settlements-summary`);
        setState({ loading: false, error: null, success: true });
        return response.data;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to load settlements';
        setState({ loading: false, error: errorMessage, success: false });
        return null;
      }
    },
    []
  );

  /**
   * Get full analytics report
   */
  const getFullReport = useCallback(
    async (tripId: string, budgetLimit?: number): Promise<any | null> => {
      setState({ loading: true, error: null, success: false });
      try {
        let url = `/analytics/trips/${tripId}/full-report`;
        if (budgetLimit) {
          url += `?budget_limit=${budgetLimit}`;
        }
        const response = await apiClient.get(url);
        setState({ loading: false, error: null, success: true });
        return response.data;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to load full report';
        setState({ loading: false, error: errorMessage, success: false });
        return null;
      }
    },
    []
  );

  return {
    // State
    ...state,
    // Methods
    getOverview,
    getSpendingByCategory,
    getSpendingByPerson,
    getBudgetStatus,
    getSettlementsSummary,
    getFullReport,
  };
}
