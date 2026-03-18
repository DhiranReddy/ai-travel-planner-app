import apiClient from './api-client';
import { logger } from './logger';

export interface Participant {
  id: string;
  trip_id: string;
  user_id?: string;
  name: string;
  email: string;
  role: 'owner' | 'admin' | 'member';
  status: 'pending' | 'invited' | 'accepted' | 'declined';
  joined_at?: string;
  created_at: string;
}

export interface ParticipantCreate {
  trip_id: string;
  email: string;
  role?: 'admin' | 'member';
}

class ParticipantService {
  async addParticipant(data: ParticipantCreate): Promise<Participant> {
    try {
      const response = await apiClient.post<Participant>('/participants', data);
      return response.data;
    } catch (error) {
      logger.error('Failed to add participant', { component: 'ParticipantService' }, error);
      throw error;
    }
  }

  async getTripParticipants(tripId: string): Promise<Participant[]> {
    try {
      const response = await apiClient.get<Participant[]>(`/participants/trip/${tripId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get trip participants', { component: 'ParticipantService' }, error);
      throw error;
    }
  }

  async getParticipant(participantId: string): Promise<Participant> {
    try {
      const response = await apiClient.get<Participant>(`/participants/${participantId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get participant', { component: 'ParticipantService' }, error);
      throw error;
    }
  }

  async removeParticipant(participantId: string): Promise<void> {
    try {
      await apiClient.delete(`/participants/${participantId}`);
      logger.success('Participant removed', { component: 'ParticipantService', participantId });
    } catch (error) {
      logger.error('Failed to remove participant', { component: 'ParticipantService' }, error);
      throw error;
    }
  }
}

export const participantService = new ParticipantService();
