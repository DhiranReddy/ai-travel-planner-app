'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { User } from '@/lib/auth-service';
import { Modal } from '@/components/ui/modal';
import { HometownForm, HometownVerify } from '@/components/HometownPanel';

/**
 * Everyone needs a hometown: accounts made before it was asked at sign-up are asked here,
 * and can't skip it. Verifying straight after is encouraged but can wait.
 */
export function HometownGate({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<'ask' | 'verify' | 'done'>(user.hometown ? 'done' : 'ask');
  const [current, setCurrent] = useState(user);

  const saved = (next: User) => {
    queryClient.setQueryData(['me'], next);
    setCurrent(next);
    setStep(next.hometown?.verified ? 'done' : 'verify');
  };

  if (step === 'ask') {
    return (
      <Modal
        open
        dismissible={false}
        onClose={() => {}}
        title="Where’s home?"
        description="WandrAI plans trips from your hometown, and home doesn’t count as travel in your passport."
      >
        <HometownForm onSaved={saved} submitLabel="Continue" autoFocus />
      </Modal>
    );
  }

  return (
    <Modal
      open={step === 'verify'}
      onClose={() => setStep('done')}
      title={`Verify ${current.hometown?.label ?? 'your hometown'}`}
      description="Verified hometowns get a badge on your profile and shared passport."
      footer={<button type="button" onClick={() => setStep('done')} className="rounded-full px-4 py-2 text-sm font-medium text-ink hover:bg-fog">Verify later</button>}
    >
      <HometownVerify user={current} onVerified={(next) => { saved(next); setStep('done'); }} />
    </Modal>
  );
}
