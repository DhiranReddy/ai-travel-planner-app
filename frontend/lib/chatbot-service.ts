import apiClient from './api-client';
import { logger } from './logger';

export interface ChatbotMessage {
  role: 'user' | 'assistant';
  content: string;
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
}

class ChatbotService {
  async sendMessage(payload: SendChatMessageRequest): Promise<SendChatMessageResponse> {
    try {
      const response = await apiClient.post('/chatbot/message', payload);
      return response.data;
    } catch (error) {
      logger.error('Failed to send chatbot message', { component: 'ChatbotService' }, error);
      throw error;
    }
  }
}

export const chatbotService = new ChatbotService();
