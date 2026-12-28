'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Loader2 } from 'lucide-react';
import { itineraryService } from '@/lib/itinerary-service';

// Used when live progress isn't available: rough stages that advance on a timer,
// to show the request is alive, not exact progress.
const STAGES = [
  { label: 'Reading the trip and the group’s answers', after: 0 },
  { label: 'Choosing places for each day', after: 6 },
  { label: 'Ordering the days and travel times', after: 25 },
  { label: 'Adding costs and finishing touches', after: 50 },
];

type Step = { label: string; state: 'done' | 'active' | 'todo' };

function StepList({ steps }: { steps: Step[] }) {
  return (
    <ol className="mt-4 space-y-2.5">
      {steps.map((step, i) => (
        <li key={i} className={`flex items-center gap-2.5 text-sm ${step.state === 'todo' ? 'text-neutral-500' : 'text-neutral-900'}`}>
          {step.state === 'done' ? (
            <Check className="h-4 w-4 shrink-0 text-signal" aria-hidden="true" />
          ) : step.state === 'active' ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-signal" aria-hidden="true" />
          ) : (
            <span className="h-4 w-4 shrink-0 rounded-full border border-line" aria-hidden="true" />
          )}
          <span className="min-w-0 truncate">{step.label}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * While a plan is generated: each day appears with its theme as the AI writes it,
 * then a last step while the places are checked. Falls back to timed stages.
 */
export function GeneratingPlan({ destination, tripId }: { destination: string; tripId?: string }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  const { data: status } = useQuery({
    queryKey: ['generation-progress', tripId],
    queryFn: () => itineraryService.getGenerationStatus(tripId as string),
    enabled: !!tripId,
    refetchInterval: 2500,
  });
  const progress = status?.progress;

  let steps: Step[];
  let note = 'This usually takes under a minute. The plan is saved as soon as it is ready.';
  if (progress && progress.total_days > 0) {
    const written = progress.days.length;
    const allWritten = written >= progress.total_days;
    steps = Array.from({ length: progress.total_days }, (_, i) => {
      const theme = progress.days[i];
      // A day's theme appears as the model starts writing that day; it's done once the next one starts.
      const state: Step['state'] = i < written - 1 || (allWritten && i < written) ? 'done' : i === written - 1 || (i === 0 && written === 0) ? 'active' : 'todo';
      return { label: theme ? `Day ${i + 1}: ${theme}` : `Day ${i + 1}`, state };
    });
    steps.push({ label: 'Checking places, opening hours and costs', state: allWritten ? 'active' : 'todo' });
    if (progress.round > 1) note = 'Rewriting a few days so every place fits the group and is open when you visit.';
  } else {
    const current = STAGES.reduce((at, stage, i) => (seconds >= stage.after ? i : at), 0);
    steps = STAGES.map((stage, i) => ({ label: stage.label, state: i < current ? 'done' : i === current ? 'active' : 'todo' }));
  }

  return (
    <div className="w-full text-left" role="status" aria-live="polite">
      <p className="text-sm font-medium text-neutral-950">Planning {destination}</p>
      <p className="mt-1 text-xs text-neutral-500">{note}</p>
      <StepList steps={steps} />
      {seconds >= 90 && (
        <p className="mt-4 text-xs text-neutral-500">Still working. Longer trips take more time.</p>
      )}
    </div>
  );
}
