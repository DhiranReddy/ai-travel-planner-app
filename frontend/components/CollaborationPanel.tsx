/**
 * CollaborationPanel Component
 * Displays active collaborators and collaboration status
 */

'use client';

import { useCollaboration } from '@/lib/useCollaboration';
import { useEffect, useState } from 'react';

interface CollaborationPanelProps {
  itineraryId: string;
  userToken?: string;
  onUpdate?: (data: any) => void;
}

export const CollaborationPanel: React.FC<CollaborationPanelProps> = ({
  itineraryId,
  userToken,
  onUpdate,
}) => {
  const { isConnected, activeUsers, version, error, sendUpdate, onMessage } = useCollaboration(
    itineraryId,
    userToken
  );

  // Listen for updates from other collaborators
  useEffect(() => {
    onMessage('update', (message) => {
      if (onUpdate) {
        onUpdate(message.data);
      }
    });
  }, [onMessage, onUpdate]);

  if (!isConnected) {
    return (
      <div className="p-3 bg-yellow-50 border border-yellow-200 rounded">
        <p className="text-sm text-yellow-800">
          {error ? `Connection error: ${error}` : 'Connecting to collaboration server...'}
        </p>
      </div>
    );
  }

  return (
    <div className="p-3 bg-blue-50 border border-blue-200 rounded">
      <div className="flex items-center justify-between mb-2">
        <div>
          <p className="text-sm font-medium text-blue-900">
            ✓ Live Collaboration Active
          </p>
          <p className="text-xs text-blue-700 mt-1">
            Version: {version} • {activeUsers.length} collaborator{activeUsers.length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      {activeUsers.length > 0 && (
        <div className="mt-3 pt-3 border-t border-blue-200">
          <p className="text-xs font-medium text-blue-900 mb-2">Active Users:</p>
          <div className="space-y-1">
            {activeUsers.map((user) => (
              <div key={user.user_id} className="text-xs text-blue-700 flex items-center">
                <span className="inline-block w-2 h-2 bg-emerald-500 rounded-full mr-2"></span>
                {user.user_id}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
