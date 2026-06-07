/**
 * useAdvancedExpense hook for managing itemized expense splitting
 */

import { useState, useCallback } from 'react';
import { apiClient } from './api-client';

export interface ExpenseItem {
  item_id: string;
  name: string;
  category: string;
  description?: string;
  total_amount: number;
  quantity?: number;
  unit_price?: number;
  splits: ExpenseItemSplit[];
  notes?: string;
}

export interface ExpenseItemSplit {
  item_id: string;
  participant_id: string;
  quantity: number;
  amount_per_unit: number;
}

export interface CreateExpenseRequest {
  trip_id: string;
  title: string;
  category: string;
  description?: string;
  items: ExpenseItem[];
  total_amount: number;
  currency?: string;
  payment_method: string;
  paid_by: string;
  split_type?: string;
  receipt_url?: string;
  tags?: string[];
}

export interface ExpenseSummary {
  total_expenses: number;
  total_by_category: Record<string, number>;
  per_person_total: number;
  settlements_needed: number;
  fully_settled: boolean;
  currency: string;
}

export interface Settlement {
  from: string;
  to: string;
  amount: number;
}

interface UseAdvancedExpenseState {
  loading: boolean;
  error: string | null;
  success: boolean;
}

export function useAdvancedExpense() {
  const [state, setState] = useState<UseAdvancedExpenseState>({
    loading: false,
    error: null,
    success: false,
  });

  /**
   * Create an itemized expense with detailed splits
   */
  const createItemizedExpense = useCallback(
    async (expenseData: CreateExpenseRequest) => {
      setState({ loading: true, error: null, success: false });
      try {
        const response = await apiClient.post(
          `/advanced-expenses/trips/${expenseData.trip_id}/create-itemized`,
          expenseData
        );

        setState({ loading: false, error: null, success: true });
        return response.data;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to create expense';
        setState({ loading: false, error: errorMessage, success: false });
        throw err;
      }
    },
    []
  );

  /**
   * Calculate settlement transfers needed
   */
  const calculateSettlements = useCallback(
    async (tripId: string) => {
      setState({ loading: true, error: null, success: false });
      try {
        const response = await apiClient.post(
          `/advanced-expenses/trips/${tripId}/calculate-settlements`,
          {}
        );

        setState({ loading: false, error: null, success: true });
        return response.data;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to calculate settlements';
        setState({ loading: false, error: errorMessage, success: false });
        throw err;
      }
    },
    []
  );

  /**
   * Get expense summary for a trip
   */
  const getExpenseSummary = useCallback(
    async (tripId: string): Promise<ExpenseSummary | null> => {
      setState({ loading: true, error: null, success: false });
      try {
        const response = await apiClient.get(
          `/advanced-expenses/trips/${tripId}/summary`
        );

        setState({ loading: false, error: null, success: true });
        return response.data;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to get expense summary';
        setState({ loading: false, error: errorMessage, success: false });
        return null;
      }
    },
    []
  );

  /**
   * List all expenses for a trip
   */
  const listExpenses = useCallback(
    async (
      tripId: string,
      filters?: {
        category?: string;
        paid_by?: string;
      }
    ) => {
      setState({ loading: true, error: null, success: false });
      try {
        const params = new URLSearchParams();
        if (filters?.category) params.append('category', filters.category);
        if (filters?.paid_by) params.append('paid_by', filters.paid_by);

        const response = await apiClient.get(
          `/advanced-expenses/trips/${tripId}/expenses?${params.toString()}`
        );

        setState({ loading: false, error: null, success: true });
        return response.data;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to list expenses';
        setState({ loading: false, error: errorMessage, success: false });
        throw err;
      }
    },
    []
  );

  /**
   * Mark expense as settled
   */
  const markExpenseSettled = useCallback(async (expenseId: string) => {
    setState({ loading: true, error: null, success: false });
    try {
      const response = await apiClient.post(
        `/advanced-expenses/expenses/${expenseId}/mark-settled`,
        {}
      );

      setState({ loading: false, error: null, success: true });
      return response.data;
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Failed to mark expense as settled';
      setState({ loading: false, error: errorMessage, success: false });
      throw err;
    }
  }, []);

  /**
   * Calculate equal split among participants
   */
  const calculateEqualSplit = useCallback(
    (totalAmount: number, participantCount: number): Record<string, number> => {
      const perPerson = totalAmount / participantCount;
      const splits: Record<string, number> = {};
      for (let i = 0; i < participantCount; i++) {
        splits[`participant_${i}`] = perPerson;
      }
      return splits;
    },
    []
  );

  /**
   * Validate item splits add up to total
   */
  const validateSplits = useCallback(
    (items: ExpenseItem[], totalAmount: number, tolerance: number = 0.01): boolean => {
      const itemsTotal = items.reduce((sum, item) => sum + item.total_amount, 0);
      return Math.abs(itemsTotal - totalAmount) <= tolerance;
    },
    []
  );

  return {
    // State
    ...state,
    // Methods
    createItemizedExpense,
    calculateSettlements,
    getExpenseSummary,
    listExpenses,
    markExpenseSettled,
    calculateEqualSplit,
    validateSplits,
  };
}
