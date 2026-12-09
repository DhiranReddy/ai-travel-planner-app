import apiClient, { AI_REQUEST_TIMEOUT_MS } from './api-client';
import { logger } from './logger';

export interface ChatbotMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatDecisionSummary {
  budget_notes?: string | null;
  must_visit: string[];
  avoid: string[];
  preferences: string[];
  last_user_intent?: string | null;
}

export interface SendChatMessageRequest {
  message: string;
  trip_id?: string;
  conversation_history?: ChatbotMessage[];
}

export interface SendChatMessageResponse {
  reply: string;
  model?: string;
  trip_id?: string;
  suggestions: string[];
  decision_summary?: ChatDecisionSummary;
}

export interface ChatHistoryResponse {
  trip_id?: string;
  messages: ChatbotMessage[];
  decision_summary?: ChatDecisionSummary;
  updated_at?: string;
}

export interface ClearChatHistoryResponse {
  success: boolean;
  message: string;
}

class ChatbotService {
  async sendMessage(payload: SendChatMessageRequest): Promise<SendChatMessageResponse> {
    try {
      const response = await apiClient.post('/chatbot/message', payload, { timeout: AI_REQUEST_TIMEOUT_MS });
      return response.data;
    } catch (error) {
      logger.error('Failed to send chatbot message', { component: 'ChatbotService' }, error);
      throw error;
    }
  }

  async getHistory(tripId?: string): Promise<ChatHistoryResponse> {
    try {
      const response = await apiClient.get('/chatbot/history', {
        params: tripId ? { trip_id: tripId } : undefined,
      });
      return response.data;
    } catch (error) {
      logger.error('Failed to fetch chatbot history', { component: 'ChatbotService' }, error);
      throw error;
    }
  }

  async clearHistory(tripId?: string): Promise<ClearChatHistoryResponse> {
    try {
      const response = await apiClient.delete('/chatbot/history', {
        params: tripId ? { trip_id: tripId } : undefined,
      });
      return response.data;
    } catch (error) {
      logger.error('Failed to clear chatbot history', { component: 'ChatbotService' }, error);
      throw error;
    }
  }
}

export const chatbotService = new ChatbotService();
