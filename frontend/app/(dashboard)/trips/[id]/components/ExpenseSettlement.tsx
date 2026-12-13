'use client';

import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { expenseService } from '@/lib/expense-service';
import { participantService } from '@/lib/participant-service';
import { formatCurrency } from '@/lib/currency';
import { ArrowRight, Users, CheckCircle, DollarSign, AlertCircle, Lightbulb } from 'lucide-react';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { parseTimestamp } from '@/lib/utils';

interface ExpenseSettlementProps {
  tripId: string;
}

export default function ExpenseSettlement({ tripId }: ExpenseSettlementProps) {
  const queryClient = useQueryClient();

  useEffect(() => {
    logger.componentMount('ExpenseSettlement', { tripId });
    return () => logger.componentUnmount('ExpenseSettlement');
  }, [tripId]);

  const { data: settlement, isLoading, error } = useQuery({
    queryKey: ['trip-settlement', tripId],
    queryFn: () => expenseService.getTripSettlement(tripId),
    enabled: !!tripId,
  });

  const { data: participants = [] } = useQuery({
    queryKey: ['participants', tripId],
    queryFn: () => participantService.getTripParticipants(tripId),
    enabled: !!tripId,
  });

  const { data: historyData } = useQuery({
    queryKey: ['trip-settlement-history', tripId],
    queryFn: () => expenseService.getSettlementHistory(tripId),
    enabled: !!tripId,
  });

  const completeSettlementMutation = useMutation({
    mutationFn: ({ fromParticipant, toParticipant, amount }: { fromParticipant: string; toParticipant: string; amount: number }) =>
      expenseService.completeSettlementTransfer(tripId, {
        from_participant: fromParticipant,
        to_participant: toParticipant,
        amount,
      }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['trip-settlement', tripId] });
      queryClient.invalidateQueries({ queryKey: ['trip-settlement-history', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expense-summary', tripId] });
      toast.success(`Marked ${formatCurrency(result.marked_amount, result.currency || 'USD')} as settled`);
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.detail || 'Failed to mark settlement transfer');
    },
  });

  const undoSettlementMutation = useMutation({
    mutationFn: (transferId: string) => expenseService.undoSettlementTransfer(tripId, transferId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trip-settlement', tripId] });
      queryClient.invalidateQueries({ queryKey: ['trip-settlement-history', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expense-summary', tripId] });
      toast.success('Settlement transfer undone');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.detail || 'Failed to undo settlement transfer');
    },
  });

  const settleAllMutation = useMutation({
    mutationFn: () => expenseService.settleAll(tripId),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['trip-settlement', tripId] });
      queryClient.invalidateQueries({ queryKey: ['trip-settlement-history', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expense-summary', tripId] });
      toast.success(result.completed > 0 ? `Completed ${result.completed} transfers` : 'Trip is already settled');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.detail || 'Failed to settle all transfers');
    },
  });

  const getParticipantName = (participantId: string) => {
    if (settlement?.participant_names?.[participantId]) {
      return settlement.participant_names[participantId];
    }
    const participant = participants.find(p => p.id === participantId || p.user_id === participantId);
    return participant?.name || participant?.email || 'Unknown';
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center">
            <Users className="w-5 h-5 text-neutral-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-neutral-900">Expense Settlement</h3>
            <p className="text-sm text-neutral-500">Loading settlement data...</p>
          </div>
        </div>
        <div className="space-y-3">
          <div className="h-16 bg-white rounded-xl animate-pulse"></div>
          <div className="h-16 bg-white rounded-xl animate-pulse"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-100 rounded-2xl p-6">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 mt-0.5" />
          <div>
            <h3 className="text-sm font-medium text-red-800 mb-1">Failed to load settlement</h3>
            <p className="text-xs text-red-600">
              {(error as Error).message || 'Unable to calculate expense settlement'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!settlement) {
    return null;
  }

  const { settlements, balances, total_expenses, currency, is_settled } = settlement;

  return (
    <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center">
            <Users className="w-5 h-5 text-neutral-500" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-neutral-900">Expense Settlement</h3>
            <p className="text-sm text-neutral-500">
              {is_settled ? 'All expenses are settled' : `${settlements.length} payment${settlements.length !== 1 ? 's' : ''} needed`}
            </p>
          </div>
        </div>
        {is_settled && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-100 rounded-full">
            <CheckCircle className="w-4 h-4 text-emerald-500" />
            <span className="text-xs font-medium text-emerald-700">Settled</span>
          </div>
        )}
      </div>

      {/* Total Expenses Summary */}
      <div className="bg-white/50 rounded-xl p-4 mb-6">
        <div className="flex items-center justify-between">
          <span className="text-sm text-neutral-500">Total Trip Expenses</span>
          <div className="flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-neutral-500" />
            <span className="text-xl font-bold text-neutral-900">
              {formatCurrency(total_expenses, currency)}
            </span>
          </div>
        </div>
      </div>

      {settlement.summary_text && (
        <div className="mb-6 rounded-xl border border-neutral-100 bg-white/30 px-4 py-3">
          <p className="text-xs text-neutral-500">{settlement.summary_text}</p>
        </div>
      )}

      {/* Individual Balances */}
      {Object.keys(balances).length > 0 && (
        <div className="mb-6">
          <h4 className="text-sm font-medium text-neutral-500 mb-3">Individual Balances</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Object.entries(balances).map(([participantId, balance]) => (
              <div
                key={participantId}
                className="flex items-center justify-between p-3 bg-white/50 rounded-xl"
              >
                <span className="text-sm text-neutral-600">
                  {getParticipantName(participantId)}
                </span>
                <span
                  className={`text-sm font-medium ${
                    balance > 0.01
                      ? 'text-emerald-600'
                      : balance < -0.01
                      ? 'text-red-600'
                      : 'text-neutral-500'
                  }`}
                >
                  {balance > 0.01 ? '+' : ''}
                  {formatCurrency(balance < 0 ? -Math.abs(balance) : Math.abs(balance), currency)}
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-neutral-600 mt-2">
            Positive balance means they should receive money. Negative means they owe money.
          </p>
        </div>
      )}

      {/* Settlements */}
      {settlements.length > 0 ? (
        <div>
          <div className="flex items-center justify-between gap-3 mb-3">
            <h4 className="text-sm font-medium text-neutral-500">Required Payments</h4>
            <button
              onClick={() => settleAllMutation.mutate()}
              disabled={settleAllMutation.isPending}
              className="text-xs border border-neutral-200 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100/60 px-3 py-1.5 rounded-md transition-colors disabled:opacity-40"
            >
              Settle all
            </button>
          </div>
          <div className="space-y-3">
            {settlements.map((settlement, index) => (
              <div
                key={index}
                className="flex items-center gap-4 p-4 bg-white/50 rounded-xl hover:bg-white transition-colors"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-medium text-neutral-900">
                      {settlement.from_name || getParticipantName(settlement.from_participant)}
                    </span>
                    <ArrowRight className="w-4 h-4 text-neutral-600" />
                    <span className="text-sm font-medium text-neutral-900">
                      {settlement.to_name || getParticipantName(settlement.to_participant)}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500">
                    {settlement.note || `${getParticipantName(settlement.from_participant)} owes ${getParticipantName(settlement.to_participant)}`}
                  </p>
                </div>
                <div className="text-right space-y-2">
                  <div className="text-lg font-bold text-neutral-900">
                    {formatCurrency(settlement.amount, settlement.currency || currency)}
                  </div>
                  <div className="text-xs text-neutral-500">{settlement.currency || currency}</div>
                  <button
                    onClick={() => completeSettlementMutation.mutate({
                      fromParticipant: settlement.from_participant,
                      toParticipant: settlement.to_participant,
                      amount: settlement.amount,
                    })}
                    disabled={completeSettlementMutation.isPending}
                    className="text-[11px] border border-neutral-200 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100/60 px-2.5 py-1 rounded-md transition-colors disabled:opacity-40"
                  >
                    Mark settled
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="text-center py-8">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-7 h-7 text-emerald-500" />
          </div>
          <h3 className="text-base font-medium text-neutral-900 mb-2">All Settled!</h3>
          <p className="text-sm text-neutral-500">
            All expenses have been balanced. No payments are required.
          </p>
        </div>
      )}

      {(settlement.recommendations ?? []).length > 0 && (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-center gap-2 mb-2">
            <Lightbulb className="w-4 h-4 text-amber-600" />
            <p className="text-sm font-medium text-amber-800">Settlement Assistant</p>
          </div>
          <div className="space-y-1.5">
            {(settlement.recommendations ?? []).map((item, idx) => (
              <p key={idx} className="text-xs text-amber-700">• {item}</p>
            ))}
          </div>
        </div>
      )}

      {(historyData?.history?.length ?? 0) > 0 && (
        <div className="mt-6 rounded-xl border border-neutral-100 bg-white/30 p-4">
          <p className="text-sm font-medium text-neutral-900 mb-3">Settlement History</p>
          <div className="space-y-2">
            {historyData!.history.slice(0, 6).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-100 bg-white/60 px-3 py-2.5">
                <div>
                  <p className="text-xs text-neutral-700">
                    {getParticipantName(item.from_participant)} {'->'} {getParticipantName(item.to_participant)} · {formatCurrency(item.amount_marked, item.currency || 'USD')}
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    {format(parseTimestamp(item.created_at), 'MMM d, yyyy h:mm a')}
                    {item.undone_at ? ' · Undone' : ''}
                  </p>
                </div>
                {!item.undone_at && (
                  <button
                    onClick={() => undoSettlementMutation.mutate(item.id)}
                    disabled={undoSettlementMutation.isPending}
                    className="text-[11px] border border-neutral-200 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100/60 px-2.5 py-1 rounded-md transition-colors disabled:opacity-40"
                  >
                    Undo
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
