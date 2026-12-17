'use client';

import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

// Rough stages of one generation request. The API answers once, at the end,
// so these advance on a timer to show the request is alive, not exact progress.
const STAGES = [
  { label: 'Reading the trip and the group’s answers', after: 0 },
  { label: 'Choosing places for each day', after: 6 },
  { label: 'Ordering the days and travel times', after: 25 },
  { label: 'Adding costs and finishing touches', after: 50 },
];

export function GeneratingPlan({ destination }: { destination: string }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  const current = STAGES.reduce((at, stage, i) => (seconds >= stage.after ? i : at), 0);

  return (
    <div className="w-full text-left" role="status" aria-live="polite">
      <p className="text-sm font-medium text-neutral-950">Planning {destination}</p>
      <p className="mt-1 text-xs text-neutral-500">
        This usually takes under a minute. The plan is saved as soon as it is ready.
      </p>
      <ol className="mt-4 space-y-2.5">
        {STAGES.map((stage, i) => (
          <li key={stage.label} className={`flex items-center gap-2.5 text-sm ${i <= current ? 'text-neutral-900' : 'text-neutral-500'}`}>
            {i < current ? (
              <Check className="h-4 w-4 shrink-0 text-signal" aria-hidden="true" />
            ) : i === current ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-signal" aria-hidden="true" />
            ) : (
              <span className="h-4 w-4 shrink-0 rounded-full border border-line" aria-hidden="true" />
            )}
            {stage.label}
          </li>
        ))}
      </ol>
      {seconds >= 90 && (
        <p className="mt-4 text-xs text-neutral-500">Still working. Longer trips take more time.</p>
      )}
    </div>
  );
}
