/**
 * Tests for advanced expense splitting functionality
 */

import { renderHook, act } from '@testing-library/react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useAdvancedExpense } from '@/lib/useAdvancedExpense';
import { AdvancedExpenseBuilder } from '@/components/AdvancedExpenseBuilder';

// Mock API client
jest.mock('@/lib/api-client', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

import { apiClient } from '@/lib/api-client';

describe('useAdvancedExpense Hook', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createItemizedExpense', () => {
    it('should successfully create itemized expense', async () => {
      const mockExpense = {
        id: 'expense-123',
        message: 'Itemized expense created successfully',
        expense: {
          title: 'Restaurant',
          total_amount: 100,
        },
      };

      (apiClient.post as jest.Mock).mockResolvedValue({
        data: mockExpense,
      });

      const { result } = renderHook(() => useAdvancedExpense());

      let response;
      await act(async () => {
        response = await result.current.createItemizedExpense({
          trip_id: 'trip-123',
          title: 'Restaurant',
          category: 'Food',
          items: [
            {
              item_id: '1',
              name: 'Pizza',
              category: 'Food',
              total_amount: 100,
              splits: [
                {
                  item_id: '1',
                  participant_id: 'user1',
                  quantity: 1,
                  amount_per_unit: 50,
                },
                {
                  item_id: '1',
                  participant_id: 'user2',
                  quantity: 1,
                  amount_per_unit: 50,
                },
              ],
            },
          ],
          total_amount: 100,
          payment_method: 'card',
          paid_by: 'user1',
        });
      });

      expect(result.current.success).toBe(true);
      expect(result.current.error).toBeNull();
      expect(response?.id).toBe('expense-123');
    });

    it('should handle expense creation errors', async () => {
      const error = new Error('Network error');
      (apiClient.post as jest.Mock).mockRejectedValue(error);

      const { result } = renderHook(() => useAdvancedExpense());

      await expect(
        act(async () => {
          await result.current.createItemizedExpense({
            trip_id: 'trip-123',
            title: 'Restaurant',
            category: 'Food',
            items: [],
            total_amount: 100,
            payment_method: 'card',
            paid_by: 'user1',
          });
        })
      ).rejects.toThrow('Network error');

      expect(result.current.success).toBe(false);
    });
  });

  describe('calculateSettlements', () => {
    it('should calculate settlement transfers', async () => {
      const mockSettlements = {
        settlements: [
          { from: 'user2', to: 'user1', amount: 50 },
          { from: 'user3', to: 'user1', amount: 50 },
        ],
        total_transfers: 2,
        currency: 'USD',
        final_balances: { user1: 0, user2: 0, user3: 0 },
      };

      (apiClient.post as jest.Mock).mockResolvedValue({
        data: mockSettlements,
      });

      const { result } = renderHook(() => useAdvancedExpense());

      let response;
      await act(async () => {
        response = await result.current.calculateSettlements('trip-123');
      });

      expect(result.current.success).toBe(true);
      expect(response?.settlements).toHaveLength(2);
      expect(response?.total_transfers).toBe(2);
    });
  });

  describe('getExpenseSummary', () => {
    it('should retrieve expense summary', async () => {
      const mockSummary = {
        total_expenses: 300,
        total_by_category: { Food: 200, Transport: 100 },
        per_person_total: 100,
        settlements_needed: 1,
        fully_settled: false,
        currency: 'USD',
      };

      (apiClient.get as jest.Mock).mockResolvedValue({
        data: mockSummary,
      });

      const { result } = renderHook(() => useAdvancedExpense());

      let summary;
      await act(async () => {
        summary = await result.current.getExpenseSummary('trip-123');
      });

      expect(result.current.success).toBe(true);
      expect(summary?.total_expenses).toBe(300);
      expect(summary?.per_person_total).toBe(100);
    });

    it('should handle summary retrieval errors', async () => {
      (apiClient.get as jest.Mock).mockRejectedValue(
        new Error('Failed to fetch summary')
      );

      const { result } = renderHook(() => useAdvancedExpense());

      let summary;
      await act(async () => {
        summary = await result.current.getExpenseSummary('trip-123');
      });

      expect(summary).toBeNull();
      expect(result.current.error).toBe('Failed to fetch summary');
    });
  });

  describe('calculateEqualSplit', () => {
    it('should calculate equal split', () => {
      const { result } = renderHook(() => useAdvancedExpense());

      const splits = result.current.calculateEqualSplit(100, 4);

      expect(Object.values(splits).length).toBe(4);
      expect(Object.values(splits)[0]).toBe(25);
    });

    it('should handle single person split', () => {
      const { result } = renderHook(() => useAdvancedExpense());

      const splits = result.current.calculateEqualSplit(100, 1);

      expect(splits.participant_0).toBe(100);
    });
  });

  describe('validateSplits', () => {
    it('should validate correct item splits', () => {
      const { result } = renderHook(() => useAdvancedExpense());

      const items = [
        {
          item_id: '1',
          name: 'Item',
          category: 'Food',
          total_amount: 50,
          splits: [],
        },
        {
          item_id: '2',
          name: 'Item',
          category: 'Food',
          total_amount: 50,
          splits: [],
        },
      ];

      const isValid = result.current.validateSplits(items, 100);

      expect(isValid).toBe(true);
    });

    it('should reject mismatched item splits', () => {
      const { result } = renderHook(() => useAdvancedExpense());

      const items = [
        {
          item_id: '1',
          name: 'Item',
          category: 'Food',
          total_amount: 50,
          splits: [],
        },
      ];

      const isValid = result.current.validateSplits(items, 100);

      expect(isValid).toBe(false);
    });
  });
});

describe('AdvancedExpenseBuilder Component', () => {
  const mockParticipants = [
    { id: 'user1', name: 'Alice' },
    { id: 'user2', name: 'Bob' },
    { id: 'user3', name: 'Charlie' },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render the expense builder form', () => {
    render(
      <AdvancedExpenseBuilder
        tripId="trip-123"
        tripName="Paris Trip"
        participants={mockParticipants}
      />
    );

    expect(screen.getByText('Itemized Expense Splitter')).toBeInTheDocument();
    expect(screen.getByText('Expense Title *')).toBeInTheDocument();
    expect(screen.getByText('Category *')).toBeInTheDocument();
    expect(screen.getByText('Paid By *')).toBeInTheDocument();
  });

  it('should add items to the expense', async () => {
    render(
      <AdvancedExpenseBuilder
        tripId="trip-123"
        tripName="Paris Trip"
        participants={mockParticipants}
      />
    );

    const addButton = screen.getByText('Add Item');
    fireEvent.click(addButton);
    fireEvent.click(addButton);

    await waitFor(() => {
      const inputs = screen.getAllByPlaceholderText('Item name');
      expect(inputs.length).toBeGreaterThan(1);
    });
  });

  it('should calculate total amount', async () => {
    render(
      <AdvancedExpenseBuilder
        tripId="trip-123"
        tripName="Paris Trip"
        participants={mockParticipants}
      />
    );

    const itemInputs = screen.getAllByPlaceholderText('Amount');
    fireEvent.change(itemInputs[0], { target: { value: '50' } });

    await waitFor(() => {
      expect(screen.getByText(/\$50\.00/)).toBeInTheDocument();
    });
  });

  it('should handle item removal', async () => {
    render(
      <AdvancedExpenseBuilder
        tripId="trip-123"
        tripName="Paris Trip"
        participants={mockParticipants}
      />
    );

    const addButton = screen.getByText('Add Item');
    fireEvent.click(addButton);

    await waitFor(() => {
      const removeButtons = screen.getAllByRole('button');
      const trashButton = removeButtons.find(
        (btn) => btn.querySelector('[class*="w-4 h-4"]')?.innerHTML.includes('Trash')
      );
      if (trashButton) {
        fireEvent.click(trashButton);
      }
    });
  });

  it('should validate form before submission', async () => {
    render(
      <AdvancedExpenseBuilder
        tripId="trip-123"
        tripName="Paris Trip"
        participants={mockParticipants}
      />
    );

    const submitButton = screen.getByText('Record Expense');
    fireEvent.click(submitButton);

    // Should show alert about missing fields
    await waitFor(() => {
      expect(submitButton).toBeDisabled();
    });
  });

  it('should handle successful expense creation', async () => {
    const mockOnCreated = jest.fn();
    (apiClient.post as jest.Mock).mockResolvedValue({
      data: { id: 'exp-123' },
    });
    (apiClient.get as jest.Mock).mockResolvedValue({
      data: {
        total_expenses: 100,
        per_person_total: 33.33,
      },
    });

    render(
      <AdvancedExpenseBuilder
        tripId="trip-123"
        tripName="Paris Trip"
        participants={mockParticipants}
        onExpenseCreated={mockOnCreated}
      />
    );

    // Fill form
    const titleInput = screen.getByPlaceholderText('e.g., Restaurant Dinner');
    const amountInput = screen.getByPlaceholderText('Amount');

    fireEvent.change(titleInput, { target: { value: 'Restaurant' } });
    fireEvent.change(amountInput, { target: { value: '100' } });

    const submitButton = screen.getByText('Record Expense');
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(mockOnCreated).toHaveBeenCalledWith('exp-123');
    });
  });

  it('should display category options', () => {
    render(
      <AdvancedExpenseBuilder
        tripId="trip-123"
        tripName="Paris Trip"
        participants={mockParticipants}
      />
    );

    const categorySelects = screen.getAllByDisplayValue('Food');
    expect(categorySelects.length).toBeGreaterThan(0);
  });

  it('should display participant list for payment', () => {
    render(
      <AdvancedExpenseBuilder
        tripId="trip-123"
        tripName="Paris Trip"
        participants={mockParticipants}
      />
    );

    const options = screen.getAllByText(/Alice|Bob|Charlie/);
    expect(options.length).toBeGreaterThan(0);
  });

  it('should show itemized splits for selected participants', async () => {
    render(
      <AdvancedExpenseBuilder
        tripId="trip-123"
        tripName="Paris Trip"
        participants={mockParticipants}
      />
    );

    // Add an item
    const addButton = screen.getByText('Add Item');
    fireEvent.click(addButton);

    await waitFor(() => {
      // Split inputs should be visible
      const inputs = screen.getAllByPlaceholderText(/Alice|Bob|Charlie/);
      expect(inputs.length).toBeGreaterThan(0);
    });
  });
});

describe('Advanced Expense Integration', () => {
  it('should handle complete expense workflow', async () => {
    const mockParticipants = [
      { id: 'user1', name: 'Alice' },
      { id: 'user2', name: 'Bob' },
    ];

    (apiClient.post as jest.Mock).mockResolvedValue({
      data: { id: 'exp-123' },
    });

    const { result } = renderHook(() => useAdvancedExpense());

    const expense = {
      trip_id: 'trip-123',
      title: 'Dinner',
      category: 'Food',
      items: [
        {
          item_id: '1',
          name: 'Pizza',
          category: 'Food',
          total_amount: 50,
          splits: [
            {
              item_id: '1',
              participant_id: 'user1',
              quantity: 1,
              amount_per_unit: 25,
            },
            {
              item_id: '1',
              participant_id: 'user2',
              quantity: 1,
              amount_per_unit: 25,
            },
          ],
        },
      ],
      total_amount: 50,
      payment_method: 'card',
      paid_by: 'user1',
    };

    await act(async () => {
      await result.current.createItemizedExpense(expense);
    });

    expect(result.current.success).toBe(true);
  });
});
