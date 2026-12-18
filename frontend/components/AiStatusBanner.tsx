'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, X } from 'lucide-react';
import apiClient from '@/lib/api-client';

type Health = { dependencies?: { ai_service?: string } };

/**
 * The one place that says the AI is down. Plan generation, the assistant and the
 * AI packing list all depend on it; everything else keeps working.
 */
export function AiStatusBanner() {
  const [dismissed, setDismissed] = useState(false);
  const { data } = useQuery({
    queryKey: ['ai-status'],
    // /health answers 503 with the details when anything is down, so read the body either way.
    queryFn: async () => (await apiClient.get<Health>('/health', { validateStatus: () => true, timeout: 15_000 })).data,
    staleTime: 60_000,
    // Poll quickly while the AI service is starting up, so the note clears soon after.
    refetchInterval: (query) => (query.state.data?.dependencies?.ai_service === 'waking' ? 15_000 : 2 * 60_000),
    retry: false,
  });

  const aiStatus = data?.dependencies?.ai_service;
  if (dismissed || !aiStatus || aiStatus === 'healthy') return null;
  // The free server sleeps when nobody has used it for a while; the health check starts it.
  const waking = aiStatus === 'waking';

  return (
    <div role="status" className="flex items-start gap-3 border-b border-brass/30 bg-[#fbf6ee] px-4 py-2.5 text-sm text-[#5c4521] sm:px-6 md:px-8 print:hidden">
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <p className="flex-1">
        {waking
          ? 'The AI planner is starting up. New plans and the assistant will be ready in about a minute.'
          : 'AI planning is offline right now, so new plans and the assistant won’t answer. Your trips, expenses, files and invites work as usual.'}
      </p>
      <button type="button" onClick={() => setDismissed(true)} aria-label="Dismiss" className="rounded-full p-1 hover:bg-black/5">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
