'use client';

import { useQuery } from '@tanstack/react-query';
import { questionnaireService } from '@/lib/questionnaire-service';

/**
 * Whether the signed-in traveller has answered every open questionnaire on a trip.
 * Plans are generated from those answers, so Generate waits until this is true
 * (the API enforces the same rule).
 */
export function useQuestionnaireStatus(tripId: string | undefined) {
  const { data: questionnaires, isLoading } = useQuery({
    queryKey: ['questionnaires', tripId],
    queryFn: () => questionnaireService.getTripQuestionnaires(tripId as string),
    enabled: !!tripId,
  });
  const open = (questionnaires ?? []).filter((q) => q.is_active);
  const answered = open.length > 0 && open.every((q) => q.responses?.some((r) => r.is_mine));
  return { isLoading, questionnaires: questionnaires ?? [], hasQuestionnaire: open.length > 0, answered };
}
