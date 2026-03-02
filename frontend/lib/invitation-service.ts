import apiClient from './api-client';
import { logger } from './logger';

export interface Invitation {
  id: string;
  trip_id: string;
  participant_id: string;
  token: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  sent_at: string;
  expires_at: string;
  accepted_at?: string;
}

export interface InvitationWithTrip extends Invitation {
  email: string;
  name: string;
  invited_by_name?: string;
  trip: {
    id: string;
    name: string;
    destination?: string;
    destinations?: string[];
    origin?: string;
    start_date: string;
    end_date: string;
    description?: string;
  };
}

export interface InvitationCreate {
  trip_id: string;
  email: string;
  name: string;
  role?: 'admin' | 'member';
}

class InvitationService {
  async createInvitation(data: InvitationCreate): Promise<Invitation> {
    try {
      const response = await apiClient.post<Invitation>('/invitations', data);
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }

  async getInvitation(token: string): Promise<InvitationWithTrip> {
    try {
      const response = await apiClient.get<InvitationWithTrip>(`/invitations/${token}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get invitation', { component: 'InvitationService' }, error);
      throw error;
    }
  }

  async acceptInvitation(token: string): Promise<{ message: string }> {
    try {
      const response = await apiClient.post<{ message: string }>(`/invitations/${token}/accept`);
      return response.data;
    } catch (error) {
      logger.error('Failed to accept invitation', { component: 'InvitationService' }, error);
      throw error;
    }
  }

  async declineInvitation(token: string): Promise<{ message: string }> {
    try {
      const response = await apiClient.post<{ message: string }>(`/invitations/${token}/decline`);
      return response.data;
    } catch (error) {
      logger.error('Failed to decline invitation', { component: 'InvitationService' }, error);
      throw error;
    }
  }

  async resendInvitation(participantId: string): Promise<{ message: string }> {
    try {
      const response = await apiClient.post<{ message: string }>(`/invitations/resend/${participantId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to resend invitation', { component: 'InvitationService' }, error);
      throw error;
    }
  }

  async getTripInvitations(tripId: string): Promise<Invitation[]> {
    try {
      const response = await apiClient.get<Invitation[]>(`/invitations/trip/${tripId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get trip invitations', { component: 'InvitationService' }, error);
      throw error;
    }
  }
}

export const invitationService = new InvitationService();
