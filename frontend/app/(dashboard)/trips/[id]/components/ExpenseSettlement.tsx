'use client';

import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { expenseService, type TripSettlement } from '@/lib/expense-service';
import { participantService } from '@/lib/participant-service';
import { ArrowRight, Users, CheckCircle, DollarSign, AlertCircle } from 'lucide-react';
import { logger } from '@/lib/logger';

interface ExpenseSettlementProps {
  tripId: string;
}

export default function ExpenseSettlement({ tripId }: ExpenseSettlementProps) {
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

  const getParticipantName = (participantId: string) => {
    const participant = participants.find(p => p.id === participantId || p.user_id === participantId);
    return participant?.name || participant?.email || 'Unknown';
  };

  if (isLoading) {
    return (
      <div className="bg-neutral-900 rounded-2xl border border-neutral-800 p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-neutral-800 flex items-center justify-center">
            <Users className="w-5 h-5 text-neutral-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">Expense Settlement</h3>
            <p className="text-sm text-neutral-500">Loading settlement data...</p>
          </div>
        </div>
        <div className="space-y-3">
          <div className="h-16 bg-neutral-800 rounded-xl animate-pulse"></div>
          <div className="h-16 bg-neutral-800 rounded-xl animate-pulse"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-950/30 border border-red-800/50 rounded-2xl p-6">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 mt-0.5" />
          <div>
            <h3 className="text-sm font-medium text-red-200 mb-1">Failed to load settlement</h3>
            <p className="text-xs text-red-400">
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
    <div className="bg-neutral-900 rounded-2xl border border-neutral-800 p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-neutral-800 flex items-center justify-center">
            <Users className="w-5 h-5 text-neutral-400" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">Expense Settlement</h3>
            <p className="text-sm text-neutral-500">
              {is_settled ? 'All expenses are settled' : `${settlements.length} payment${settlements.length !== 1 ? 's' : ''} needed`}
            </p>
          </div>
        </div>
        {is_settled && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-green-950/30 border border-green-800/50 rounded-full">
            <CheckCircle className="w-4 h-4 text-green-500" />
            <span className="text-xs font-medium text-green-400">Settled</span>
          </div>
        )}
      </div>

      {/* Total Expenses Summary */}
      <div className="bg-neutral-800/50 rounded-xl p-4 mb-6">
        <div className="flex items-center justify-between">
          <span className="text-sm text-neutral-400">Total Trip Expenses</span>
          <div className="flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-neutral-500" />
            <span className="text-xl font-bold text-white">
              {total_expenses.toLocaleString()} {currency}
            </span>
          </div>
        </div>
      </div>

      {/* Individual Balances */}
      {Object.keys(balances).length > 0 && (
        <div className="mb-6">
          <h4 className="text-sm font-medium text-neutral-400 mb-3">Individual Balances</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Object.entries(balances).map(([participantId, balance]) => (
              <div
                key={participantId}
                className="flex items-center justify-between p-3 bg-neutral-800/50 rounded-xl"
              >
                <span className="text-sm text-neutral-300">
                  {getParticipantName(participantId)}
                </span>
                <span
                  className={`text-sm font-medium ${
                    balance > 0.01
                      ? 'text-green-400'
                      : balance < -0.01
                      ? 'text-red-400'
                      : 'text-neutral-500'
                  }`}
                >
                  {balance > 0.01 ? '+' : ''}
                  {balance.toFixed(2)} {currency}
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
          <h4 className="text-sm font-medium text-neutral-400 mb-3">Required Payments</h4>
          <div className="space-y-3">
            {settlements.map((settlement, index) => (
              <div
                key={index}
                className="flex items-center gap-4 p-4 bg-neutral-800/50 rounded-xl hover:bg-neutral-800 transition-colors"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-medium text-white">
                      {getParticipantName(settlement.from_participant)}
                    </span>
                    <ArrowRight className="w-4 h-4 text-neutral-600" />
                    <span className="text-sm font-medium text-white">
                      {getParticipantName(settlement.to_participant)}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500">
                    {getParticipantName(settlement.from_participant)} owes {getParticipantName(settlement.to_participant)}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold text-white">
                    {settlement.amount.toFixed(2)}
                  </div>
                  <div className="text-xs text-neutral-500">{settlement.currency}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="text-center py-8">
          <div className="w-14 h-14 rounded-2xl bg-green-950/30 border border-green-800/50 flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-7 h-7 text-green-500" />
          </div>
          <h3 className="text-base font-medium text-white mb-2">All Settled!</h3>
          <p className="text-sm text-neutral-500">
            All expenses have been balanced. No payments are required.
          </p>
        </div>
      )}
    </div>
  );
}
