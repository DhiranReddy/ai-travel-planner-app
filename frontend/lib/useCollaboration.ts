/**
 * useCollaboration Hook
 * Manages WebSocket connections for real-time itinerary collaboration
 */

import { useEffect, useRef, useCallback, useState } from 'react';

interface CollaborationMessage {
  type: 'update' | 'cursor' | 'presence' | 'user_joined' | 'user_left' | 'ping' | 'pong';
  data?: any;
  version?: number;
  user_id?: string;
  timestamp?: string;
}

interface ActiveUser {
  user_id: string;
  connected_at: string;
}

export const useCollaboration = (itineraryId: string, token?: string) => {
  const ws = useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [activeUsers, setActiveUsers] = useState<ActiveUser[]>([]);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const messageHandlers = useRef<{
    [key: string]: (message: CollaborationMessage) => void;
  }>({});

  // Connect to WebSocket
  useEffect(() => {
    if (!itineraryId) return;

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    const wsProtocol = apiUrl.startsWith('https') ? 'wss:' : 'ws:';
    const wsHost = apiUrl.replace(/^https?:\/\//, '');
    const tokenQuery = token ? `?token=${encodeURIComponent(token)}` : '';
    const wsUrl = `${wsProtocol}//${wsHost}/collaboration/ws/itinerary/${itineraryId}${tokenQuery}`;

    try {
      ws.current = new WebSocket(wsUrl);

      ws.current.onopen = () => {
        console.log('✓ Collaboration WebSocket connected');
        setIsConnected(true);
        setError(null);
      };

      ws.current.onmessage = (event) => {
        try {
          const message: CollaborationMessage = JSON.parse(event.data);

          // Handle presence updates
          if (message.type === 'presence') {
            setActiveUsers(message.data?.users || []);
            setVersion(message.version || 0);
          }

          // Handle user joined/left
          if (message.type === 'user_joined' || message.type === 'user_left') {
            console.log(`${message.type}: ${message.data?.user_id}`);
          }

          // Call registered handler for this message type
          if (messageHandlers.current[message.type]) {
            messageHandlers.current[message.type](message);
          }
        } catch (err) {
          console.error('Error parsing collaboration message:', err);
        }
      };

      ws.current.onerror = (event) => {
        setError('WebSocket error occurred');
        console.error('WebSocket error:', event);
      };

      ws.current.onclose = () => {
        console.log('✗ Collaboration WebSocket disconnected');
        setIsConnected(false);
      };
    } catch (err) {
      setError(`Failed to connect: ${err}`);
    }

    // Ping every 30 seconds to keep connection alive
    const pingInterval = setInterval(() => {
      if (ws.current?.readyState === WebSocket.OPEN) {
        ws.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 30000);

    return () => {
      clearInterval(pingInterval);
      if (ws.current) {
        ws.current.close();
      }
    };
  }, [itineraryId, token]);

  // Send an update
  const sendUpdate = useCallback((data: any) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(
        JSON.stringify({
          type: 'update',
          data,
          version,
        })
      );
    }
  }, [version]);

  // Send cursor position
  const sendCursor = useCallback((position: any) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(
        JSON.stringify({
          type: 'cursor',
          data: position,
        })
      );
    }
  }, []);

  // Register a handler for a specific message type
  const onMessage = useCallback((messageType: string, handler: (msg: CollaborationMessage) => void) => {
    messageHandlers.current[messageType] = handler;
  }, []);

  return {
    isConnected,
    activeUsers,
    version,
    error,
    sendUpdate,
    sendCursor,
    onMessage,
  };
};
