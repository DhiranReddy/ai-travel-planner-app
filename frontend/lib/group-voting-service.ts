import apiClient from './api-client';
import { logger } from './logger';

export type VoteCategory = 'destination' | 'activity' | 'date';

export interface GroupVoteOption {
  option_id: string;
  label: string;
  vote_count: number;
}

export interface GroupVotePoll {
  id: string;
  trip_id: string;
  title: string;
  category: VoteCategory;
  is_closed: boolean;
  winner_option_id?: string | null;
  winner_label?: string | null;
  created_by_email: string;
  created_at: string;
  updated_at: string;
  total_votes: number;
  user_vote_option_id?: string | null;
  options: GroupVoteOption[];
}

export interface AutoPickWinner {
  poll_id: string;
  category: VoteCategory;
  winner_option_id: string;
  winner_label: string;
  winner_vote_count: number;
  is_tie: boolean;
  tied_option_ids: string[];
}

export interface AutoPickTripWinners {
  trip_id: string;
  processed_polls: number;
  winners: AutoPickWinner[];
  /** Open polls left open: nobody voted yet, or a tie. */
  skipped?: number;
}

class GroupVotingService {
  async getTripPolls(tripId: string): Promise<GroupVotePoll[]> {
    try {
      const response = await apiClient.get<GroupVotePoll[]>(`/group-voting/trips/${tripId}/polls`);
      return response.data;
    } catch (error) {
      logger.error('Failed to fetch voting polls', { component: 'GroupVotingService', tripId }, error);
      throw error;
    }
  }

  async createPoll(tripId: string, data: { title?: string; category: VoteCategory; options: string[] }): Promise<GroupVotePoll> {
    try {
      const response = await apiClient.post<GroupVotePoll>(`/group-voting/trips/${tripId}/polls`, data);
      return response.data;
    } catch (error) {
      logger.error('Failed to create voting poll', { component: 'GroupVotingService', tripId }, error);
      throw error;
    }
  }

  async castVote(pollId: string, optionId: string): Promise<GroupVotePoll> {
    try {
      const response = await apiClient.post<GroupVotePoll>(`/group-voting/polls/${pollId}/vote`, {
        option_id: optionId,
      });
      return response.data;
    } catch (error) {
      logger.error('Failed to cast vote', { component: 'GroupVotingService', pollId }, error);
      throw error;
    }
  }

  async autoPickWinner(pollId: string): Promise<AutoPickWinner> {
    try {
      const response = await apiClient.post<AutoPickWinner>(`/group-voting/polls/${pollId}/auto-pick`);
      return response.data;
    } catch (error) {
      logger.error('Failed to auto-pick poll winner', { component: 'GroupVotingService', pollId }, error);
      throw error;
    }
  }

  async autoPickTripWinners(tripId: string): Promise<AutoPickTripWinners> {
    try {
      const response = await apiClient.post<AutoPickTripWinners>(`/group-voting/trips/${tripId}/auto-pick-winners`);
      return response.data;
    } catch (error) {
      logger.error('Failed to auto-pick trip winners', { component: 'GroupVotingService', tripId }, error);
      throw error;
    }
  }

  async reopenPoll(pollId: string): Promise<GroupVotePoll> {
    const response = await apiClient.post<GroupVotePoll>(`/group-voting/polls/${pollId}/reopen`);
    return response.data;
  }

  async deletePoll(pollId: string): Promise<void> {
    await apiClient.delete(`/group-voting/polls/${pollId}`);
  }
}

export const groupVotingService = new GroupVotingService();
