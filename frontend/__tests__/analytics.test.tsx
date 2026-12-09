/**
 * Tests for analytics functionality
 */

import { render, screen, waitFor } from '@testing-library/react';
import { renderHook, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useAnalytics } from '@/lib/useAnalytics';
import { AnalyticsDashboard } from '@/components/AnalyticsDashboard';

// Mock API client
jest.mock('@/lib/api-client', () => ({
  apiClient: {
    get: jest.fn(),
  },
}));

import { apiClient } from '@/lib/api-client';

// Mock recharts to avoid rendering issues in tests
jest.mock('recharts', () => ({
  BarChart: ({ children }: any) => <div data-testid="barchart">{children}</div>,
  Bar: () => <div />,
  PieChart: ({ children }: any) => <div data-testid="piechart">{children}</div>,
  Pie: ({ children }: any) => <div>{children}</div>,
  Cell: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
  CartesianGrid: () => <div />,
  Tooltip: () => <div />,
  Legend: () => <div />,
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  LineChart: ({ children }: any) => <div data-testid="linechart">{children}</div>,
  Line: () => <div />,
}));

describe('useAnalytics Hook', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getOverview', () => {
    it('should retrieve analytics overview', async () => {
      const mockOverview = {
        trip_id: 'trip-123',
        trip_name: 'Paris Trip',
        duration_days: 5,
        spending: {
          total: '500.00',
          daily_average: '100.00',
          per_transaction: '50.00',
          transaction_count: 10,
        },
        by_category: { Food: '250.00', Transport: '150.00' },
        by_person: {},
        currency: 'USD',
      };

      (apiClient.get as jest.Mock).mockResolvedValue({
        data: mockOverview,
      });

      const { result } = renderHook(() => useAnalytics());

      let overview;
      await act(async () => {
        overview = await result.current.getOverview('trip-123');
      });

      expect(result.current.success).toBe(true);
      expect(overview?.spending.total).toBe('500.00');
      expect(overview?.duration_days).toBe(5);
    });

    it('should handle overview retrieval errors', async () => {
      (apiClient.get as jest.Mock).mockRejectedValue(
        new Error('Network error')
      );

      const { result } = renderHook(() => useAnalytics());

      let overview;
      await act(async () => {
        overview = await result.current.getOverview('trip-123');
      });

      expect(overview).toBeNull();
      expect(result.current.error).toBe('Network error');
    });
  });

  describe('getSpendingByCategory', () => {
    it('should retrieve category breakdown', async () => {
      const mockCategoryData = {
        trip_id: 'trip-123',
        all_categories: { Food: '300.00', Transport: '200.00' },
        top_categories: [
          { category: 'Food', amount: '300.00', percentage: 60 },
          { category: 'Transport', amount: '200.00', percentage: 40 },
        ],
        currency: 'USD',
      };

      (apiClient.get as jest.Mock).mockResolvedValue({
        data: mockCategoryData,
      });

      const { result } = renderHook(() => useAnalytics());

      let categoryData;
      await act(async () => {
        categoryData = await result.current.getSpendingByCategory('trip-123');
      });

      expect(result.current.success).toBe(true);
      expect(categoryData?.top_categories).toHaveLength(2);
      expect(categoryData?.top_categories[0].category).toBe('Food');
    });
  });

  describe('getSpendingByPerson', () => {
    it('should retrieve per-person spending', async () => {
      const mockPersonData = {
        trip_id: 'trip-123',
        participants: [
          {
            participant_id: 'user1',
            name: 'Alice',
            paid_amount: '300.00',
            owes_amount: '100.00',
            balance: '200.00',
            expenses_count: 5,
          },
          {
            participant_id: 'user2',
            name: 'Bob',
            paid_amount: '0.00',
            owes_amount: '300.00',
            balance: '-300.00',
            expenses_count: 0,
          },
        ],
        currency: 'USD',
      };

      (apiClient.get as jest.Mock).mockResolvedValue({
        data: mockPersonData,
      });

      const { result } = renderHook(() => useAnalytics());

      let personData;
      await act(async () => {
        personData = await result.current.getSpendingByPerson('trip-123');
      });

      expect(result.current.success).toBe(true);
      expect(personData).toHaveLength(2);
      expect(personData?.[0].name).toBe('Alice');
    });
  });

  describe('getBudgetStatus', () => {
    it('should retrieve budget status', async () => {
      const mockBudget = {
        has_budget: true,
        budget_limit: 1000,
        total_spent: 600,
        remaining: 400,
        percentage_used: 60,
        is_over_budget: false,
        currency: 'USD',
      };

      (apiClient.get as jest.Mock).mockResolvedValue({
        data: mockBudget,
      });

      const { result } = renderHook(() => useAnalytics());

      let budget;
      await act(async () => {
        budget = await result.current.getBudgetStatus('trip-123', 1000);
      });

      expect(result.current.success).toBe(true);
      expect(budget?.is_over_budget).toBe(false);
      expect(budget?.percentage_used).toBe(60);
    });

    it('should handle over budget status', async () => {
      const mockBudget = {
        has_budget: true,
        budget_limit: 500,
        total_spent: 600,
        remaining: -100,
        percentage_used: 120,
        is_over_budget: true,
        overage_amount: 100,
        currency: 'USD',
      };

      (apiClient.get as jest.Mock).mockResolvedValue({
        data: mockBudget,
      });

      const { result } = renderHook(() => useAnalytics());

      let budget;
      await act(async () => {
        budget = await result.current.getBudgetStatus('trip-123', 500);
      });

      expect(budget?.is_over_budget).toBe(true);
      expect(budget?.overage_amount).toBe(100);
    });
  });

  describe('getSettlementsSummary', () => {
    it('should retrieve settlements summary', async () => {
      const mockSettlements = {
        trip_id: 'trip-123',
        balances: [
          {
            participant_id: 'user1',
            name: 'Alice',
            balance: 200,
            status: 'owed',
          },
          {
            participant_id: 'user2',
            name: 'Bob',
            balance: -200,
            status: 'owes',
          },
        ],
        total_spent: 400,
        settled_count: 0,
        unsettled_count: 2,
        fully_settled: false,
        currency: 'USD',
      };

      (apiClient.get as jest.Mock).mockResolvedValue({
        data: mockSettlements,
      });

      const { result } = renderHook(() => useAnalytics());

      let settlements;
      await act(async () => {
        settlements = await result.current.getSettlementsSummary('trip-123');
      });

      expect(result.current.success).toBe(true);
      expect(settlements?.fully_settled).toBe(false);
      expect(settlements?.unsettled_count).toBe(2);
    });
  });
});

describe('AnalyticsDashboard Component', () => {
  const mockApiResponses = {
    overview: {
      trip_id: 'trip-123',
      trip_name: 'Paris Trip',
      duration_days: 5,
      spending: {
        total: '500.00',
        daily_average: '100.00',
        per_transaction: '50.00',
        transaction_count: 10,
      },
      by_category: { Food: '250.00', Transport: '150.00' },
      by_person: {},
      currency: 'USD',
    },
    category: {
      trip_id: 'trip-123',
      all_categories: { Food: '250.00', Transport: '150.00' },
      top_categories: [
        { category: 'Food', amount: '250.00', percentage: 62.5 },
        { category: 'Transport', amount: '150.00', percentage: 37.5 },
      ],
      currency: 'USD',
    },
    person: [
      {
        participant_id: 'user1',
        name: 'Alice',
        paid_amount: '300.00',
        owes_amount: '100.00',
        balance: '200.00',
        expenses_count: 5,
      },
      {
        participant_id: 'user2',
        name: 'Bob',
        paid_amount: '0.00',
        owes_amount: '300.00',
        balance: '-300.00',
        expenses_count: 0,
      },
    ],
    budget: {
      has_budget: true,
      budget_limit: 1000,
      total_spent: 500,
      remaining: 500,
      percentage_used: 50,
      is_over_budget: false,
      currency: 'USD',
    },
    settlements: {
      trip_id: 'trip-123',
      balances: [
        {
          participant_id: 'user1',
          name: 'Alice',
          balance: 200,
          status: 'owed',
        },
        {
          participant_id: 'user2',
          name: 'Bob',
          balance: -200,
          status: 'owes',
        },
      ],
      total_spent: 500,
      settled_count: 0,
      unsettled_count: 2,
      fully_settled: false,
      currency: 'USD',
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (apiClient.get as jest.Mock).mockImplementation((url) => {
      if (url.includes('/overview')) {
        return Promise.resolve({ data: mockApiResponses.overview });
      }
      if (url.includes('/spending-by-category')) {
        return Promise.resolve({ data: mockApiResponses.category });
      }
      if (url.includes('/spending-by-person')) {
        return Promise.resolve({ data: mockApiResponses.person });
      }
      if (url.includes('/budget-status')) {
        return Promise.resolve({ data: mockApiResponses.budget });
      }
      if (url.includes('/settlements-summary')) {
        return Promise.resolve({ data: mockApiResponses.settlements });
      }
      return Promise.reject(new Error('Unknown endpoint'));
    });
  });

  it('should render analytics dashboard', async () => {
    render(<AnalyticsDashboard tripId="trip-123" tripName="Paris Trip" />);

    expect(screen.getByText('Trip Analytics')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Total Spent')).toBeInTheDocument();
    });
  });

  it('should display spending summary cards', async () => {
    render(<AnalyticsDashboard tripId="trip-123" tripName="Paris Trip" />);

    await waitFor(() => {
      expect(screen.getByText('$500.00')).toBeInTheDocument();
      expect(screen.getByText('$100.00')).toBeInTheDocument();
    });
  });

  it('should display budget status', async () => {
    render(
      <AnalyticsDashboard
        tripId="trip-123"
        tripName="Paris Trip"
        budgetLimit={1000}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Budget Status')).toBeInTheDocument();
      expect(screen.getByText('50%')).toBeInTheDocument();
    });
  });

  it('should show settlement status', async () => {
    render(<AnalyticsDashboard tripId="trip-123" tripName="Paris Trip" />);

    await waitFor(() => {
      expect(screen.getByText('Settlement Status')).toBeInTheDocument();
    });
  });

  it('should display loading state initially', () => {
    (apiClient.get as jest.Mock).mockImplementation(
      () => new Promise(() => {}) // Never resolves
    );

    render(<AnalyticsDashboard tripId="trip-123" tripName="Paris Trip" />);

    // Loading state is shown briefly
    expect(screen.getByText('Trip Analytics')).toBeInTheDocument();
  });

  it('should handle API errors gracefully', async () => {
    (apiClient.get as jest.Mock).mockRejectedValue(
      new Error('API Error')
    );

    render(<AnalyticsDashboard tripId="trip-123" tripName="Paris Trip" />);

    await waitFor(() => {
      // Error message should appear
      expect(screen.getByText(/failed|error/i)).toBeInTheDocument();
    });
  });

  it('should render charts when data is available', async () => {
    render(<AnalyticsDashboard tripId="trip-123" tripName="Paris Trip" />);

    await waitFor(() => {
      expect(screen.getByTestId('barchart')).toBeInTheDocument();
    });
  });
});

describe('Analytics Integration', () => {
  it('should handle full analytics workflow', async () => {
    const mockData = {
      trip_id: 'trip-123',
      spending: { total: '500', daily_average: '100' },
      by_category: { Food: '300' },
    };

    (apiClient.get as jest.Mock).mockResolvedValue({
      data: mockData,
    });

    const { result } = renderHook(() => useAnalytics());

    let overview;
    await act(async () => {
      overview = await result.current.getOverview('trip-123');
    });

    expect(result.current.success).toBe(true);
    expect(overview?.spending.total).toBe('500');
  });

  it('should support budget tracking', async () => {
    const mockBudget = {
      has_budget: true,
      budget_limit: 1000,
      total_spent: 600,
      is_over_budget: false,
    };

    (apiClient.get as jest.Mock).mockResolvedValue({
      data: mockBudget,
    });

    const { result } = renderHook(() => useAnalytics());

    let budget;
    await act(async () => {
      budget = await result.current.getBudgetStatus('trip-123', 1000);
    });

    expect(budget?.is_over_budget).toBe(false);
    expect(budget?.budget_limit).toBe(1000);
  });
});
