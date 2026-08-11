import apiClient from './api-client';
import { logger } from './logger';

export interface ExpenseSplit {
  participant_id: string;
  amount: number;
  paid: boolean;
}

export interface Expense {
  id: string;
  trip_id: string;
  title: string;
  amount: number;
  currency: string;
  category: 'accommodation' | 'transportation' | 'food' | 'activities' | 'shopping' | 'entertainment' | 'other';
  date: string;
  paid_by: string;
  split_between: ExpenseSplit[];
  receipt_file_id?: string;
  notes?: string;
  location?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ExpenseCreate {
  trip_id: string;
  title: string;
  amount: number;
  currency?: string;
  category: Expense['category'];
  date: string;
  paid_by: string;
  split_between: Omit<ExpenseSplit, 'paid'>[];
  receipt_file_id?: string;
  notes?: string;
  location?: string;
}

export interface ExpenseUpdate {
  title?: string;
  amount?: number;
  currency?: string;
  category?: Expense['category'];
  date?: string;
  paid_by?: string;
  split_between?: Omit<ExpenseSplit, 'paid'>[];
  receipt_file_id?: string;
  notes?: string;
  location?: string;
}

export interface ExpenseSummary {
  category: string;
  total: number;
  count: number;
  currency: string;
}

export interface TripExpenseSummary {
  total_expenses: number;
  currency: string;
  by_category: ExpenseSummary[];
  total_count: number;
  outstanding_amount: number;
  trip_budget?: number;
  budget_remaining?: number;
  budget_utilization_percent?: number;
  over_budget: boolean;
}

export interface CategoryBreakdown {
  category: string;
  amount: number;
  percentage: number;
}

export interface DailySpending {
  date: string;
  amount: number;
}

export interface TopExpense {
  id: string;
  title: string;
  amount: number;
  category: string;
  date: string;
}

export interface ExpenseAnalytics {
  total_spent: number;
  currency: string;
  budget?: number;
  by_category: CategoryBreakdown[];
  daily_spending: DailySpending[];
  top_expenses: TopExpense[];
  average_daily: number;
  days_tracked: number;
}

export interface Settlement {
  from_participant: string;
  to_participant: string;
  from_name?: string;
  to_name?: string;
  amount: number;
  currency: string;
  note?: string;
}

export interface TripSettlement {
  trip_id: string;
  trip_name: string;
  currency: string;
  settlements: Settlement[];
  balances: Record<string, number>;
  participant_names?: Record<string, string>;
  recommendations?: string[];
  summary_text?: string;
  total_expenses: number;
  is_settled: boolean;
}

export interface CompleteSettlementTransferRequest {
  from_participant: string;
  to_participant: string;
  amount?: number;
}

export interface CompleteSettlementTransferResponse {
  message: string;
  transfer_id?: string;
  from_participant: string;
  to_participant: string;
  requested_amount: number;
  marked_amount: number;
  marked_splits: number;
  currency?: string;
}

export interface SettlementHistoryItem {
  id: string;
  trip_id: string;
  from_participant: string;
  to_participant: string;
  amount_requested: number;
  amount_marked: number;
  currency: string;
  created_at: string;
  undone_at?: string;
}

export interface SettlementHistoryResponse {
  trip_id: string;
  history: SettlementHistoryItem[];
}

export interface UndoSettlementTransferResponse {
  message: string;
  transfer_id: string;
  restored_splits: number;
}

export interface SettleAllResponse {
  message: string;
  completed: number;
  transfer_ids: string[];
}

class ExpenseService {
  async createExpense(data: ExpenseCreate): Promise<Expense> {
    try {
      const response = await apiClient.post<Expense>('/expenses', data);
      return response.data;
    } catch (error) {
      logger.error('Failed to create expense', { component: 'ExpenseService' }, error);
      throw error;
    }
  }

  async getTripExpenses(tripId: string, category?: string): Promise<Expense[]> {
    try {
      const params = category ? { category } : {};
      const response = await apiClient.get<Expense[]>(`/expenses/trip/${tripId}`, { params });
      return response.data;
    } catch (error) {
      logger.error('Failed to get trip expenses', { component: 'ExpenseService' }, error);
      throw error;
    }
  }

  async getTripExpenseSummary(tripId: string): Promise<TripExpenseSummary> {
    try {
      const response = await apiClient.get<TripExpenseSummary>(`/expenses/trip/${tripId}/summary`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get trip expense summary', { component: 'ExpenseService' }, error);
      throw error;
    }
  }

  async getTripExpenseAnalytics(tripId: string): Promise<ExpenseAnalytics> {
    try {
      const response = await apiClient.get<ExpenseAnalytics>(`/expenses/trip/${tripId}/analytics`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get trip expense analytics', { component: 'ExpenseService' }, error);
      throw error;
    }
  }

  async getTripSettlement(tripId: string): Promise<TripSettlement> {
    try {
      const response = await apiClient.get<TripSettlement>(`/expenses/trip/${tripId}/settlement`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get trip settlement', { component: 'ExpenseService' }, error);
      throw error;
    }
  }

  async completeSettlementTransfer(
    tripId: string,
    data: CompleteSettlementTransferRequest
  ): Promise<CompleteSettlementTransferResponse> {
    try {
      const response = await apiClient.post<CompleteSettlementTransferResponse>(
        `/expenses/trip/${tripId}/settlement/complete`,
        data
      );
      return response.data;
    } catch (error) {
      logger.error('Failed to complete settlement transfer', { component: 'ExpenseService' }, error);
      throw error;
    }
  }

  async getSettlementHistory(tripId: string): Promise<SettlementHistoryResponse> {
    try {
      const response = await apiClient.get<SettlementHistoryResponse>(`/expenses/trip/${tripId}/settlement/history`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get settlement history', { component: 'ExpenseService' }, error);
      throw error;
    }
  }

  async undoSettlementTransfer(tripId: string, transferId: string): Promise<UndoSettlementTransferResponse> {
    try {
      const response = await apiClient.post<UndoSettlementTransferResponse>(
        `/expenses/trip/${tripId}/settlement/undo/${transferId}`,
        {}
      );
      return response.data;
    } catch (error) {
      logger.error('Failed to undo settlement transfer', { component: 'ExpenseService' }, error);
      throw error;
    }
  }

  async settleAll(tripId: string): Promise<SettleAllResponse> {
    try {
      const response = await apiClient.post<SettleAllResponse>(`/expenses/trip/${tripId}/settlement/settle-all`, {});
      return response.data;
    } catch (error) {
      logger.error('Failed to settle all transfers', { component: 'ExpenseService' }, error);
      throw error;
    }
  }

  async getExpense(expenseId: string): Promise<Expense> {
    try {
      const response = await apiClient.get<Expense>(`/expenses/${expenseId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get expense', { component: 'ExpenseService' }, error);
      throw error;
    }
  }

  async updateExpense(expenseId: string, data: ExpenseUpdate): Promise<Expense> {
    try {
      const response = await apiClient.patch<Expense>(`/expenses/${expenseId}`, data);
      return response.data;
    } catch (error) {
      logger.error('Failed to update expense', { component: 'ExpenseService' }, error);
      throw error;
    }
  }

  async markSplitPaid(expenseId: string, participantId: string, paid: boolean): Promise<Expense> {
    try {
      const response = await apiClient.patch<Expense>(`/expenses/${expenseId}/mark-paid`, {
        participant_id: participantId,
        paid
      });
      return response.data;
    } catch (error) {
      logger.error('Failed to mark split as paid', { component: 'ExpenseService' }, error);
      throw error;
    }
  }

  async deleteExpense(expenseId: string): Promise<void> {
    try {
      await apiClient.delete(`/expenses/${expenseId}`);
    } catch (error) {
      logger.error('Failed to delete expense', { component: 'ExpenseService' }, error);
      throw error;
    }
  }
}

export const expenseService = new ExpenseService();
