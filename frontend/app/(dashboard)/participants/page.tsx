'use client';

import { useEffect } from 'react';
import { logger } from '@/lib/logger';
import { Users as UsersIcon, UserPlus } from 'lucide-react';

export default function ParticipantsPage() {
  useEffect(() => {
    logger.componentMount('ParticipantsPage');
    return () => logger.componentUnmount('ParticipantsPage');
  }, []);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Participants</h1>
          <p className="text-neutral-400 mt-1">Manage trip participants and invitations</p>
        </div>
        <button className="btn-primary inline-flex items-center">
          <UserPlus className="w-5 h-5 mr-2 icon-hover-bounce" />
          Invite Participant
        </button>
      </div>

      <div className="modern-card p-12 text-center border border-zinc-800">
        <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center mx-auto mb-4">
          <UsersIcon className="w-8 h-8 text-black icon-hover-bounce" />
        </div>
        <h3 className="text-lg font-medium text-white mb-2">No participants yet</h3>
        <p className="text-neutral-400 mb-6">Invite friends and family to collaborate on trip planning</p>
      </div>
    </div>
  );
}
