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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Participants</h1>
          <p className="text-gray-600 mt-1">Manage trip participants and invitations</p>
        </div>
        <button className="inline-flex items-center bg-gradient-to-r from-blue-600 to-purple-600 text-white px-6 py-3 rounded-lg font-medium hover:from-blue-700 hover:to-purple-700 transition-all shadow-md hover:shadow-lg">
          <UserPlus className="w-5 h-5 mr-2" />
          Invite Participant
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-md p-12 text-center border border-gray-100">
        <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <UsersIcon className="w-8 h-8 text-gray-400" />
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">No participants yet</h3>
        <p className="text-gray-600 mb-6">Invite friends and family to collaborate on trip planning</p>
      </div>
    </div>
  );
}
