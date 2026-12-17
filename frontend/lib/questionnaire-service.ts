import apiClient from './api-client';
import { logger } from './logger';

export interface Question {
  id: string;
  question_text: string;
  question_type: 'text' | 'multiple_choice' | 'multi_select' | 'rating' | 'yes_no' | 'date' | 'number';
  options?: string[];
  help_text?: string;
  min_value?: number;
  max_value?: number;
  required: boolean;
}

export interface QuestionnaireResponse {
  id?: string;
  participant_id?: string;
  answers: Record<string, any>;
  completed_at?: string;
  updated_at?: string;
  /** True for the signed-in user's own response. */
  is_mine?: boolean;
}

export interface Questionnaire {
  id: string;
  trip_id: string;
  title: string;
  description?: string;
  questions: Question[];
  responses: QuestionnaireResponse[];
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface QuestionnaireCreate {
  trip_id: string;
  title: string;
  description?: string;
  questions: Omit<Question, 'id'>[];
}

export interface ResponseCreate {
  questionnaire_id: string;
  answers: Record<string, any>;
  participant_id?: string;
}

class QuestionnaireService {
  async createQuestionnaire(data: QuestionnaireCreate): Promise<Questionnaire> {
    try {
      const response = await apiClient.post<Questionnaire>('/questionnaires', data);
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }

  /** Adds the standard trip-preferences questionnaire (returns the existing one if present). */
  async addDefaultQuestionnaire(tripId: string): Promise<Questionnaire> {
    const response = await apiClient.post<Questionnaire>(`/questionnaires/trip/${tripId}/default`);
    return response.data;
  }

  async getTripQuestionnaires(tripId: string): Promise<Questionnaire[]> {
    try {
      const response = await apiClient.get<Questionnaire[]>(`/questionnaires/trip/${tripId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get trip questionnaires', { component: 'QuestionnaireService' }, error);
      throw error;
    }
  }

  async getQuestionnaire(questionnaireId: string): Promise<Questionnaire> {
    try {
      const response = await apiClient.get<Questionnaire>(`/questionnaires/${questionnaireId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get questionnaire', { component: 'QuestionnaireService' }, error);
      throw error;
    }
  }

  async submitResponse(data: ResponseCreate): Promise<QuestionnaireResponse> {
    try {
      const response = await apiClient.post<QuestionnaireResponse>('/questionnaires/responses', {
        questionnaire_id: data.questionnaire_id,
        answers: data.answers,
        participant_id: data.participant_id,
      });
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }

  async getResponses(questionnaireId: string): Promise<QuestionnaireResponse[]> {
    try {
      const response = await apiClient.get<QuestionnaireResponse[]>(`/questionnaires/${questionnaireId}/responses`);
      logger.debug('Fetched questionnaire responses', {
        component: 'QuestionnaireService',
        action: 'GET_RESPONSES',
        questionnaireId,
        count: response.data.length,
      });
      return response.data;
    } catch (error) {
      logger.error('Failed to get questionnaire responses', { component: 'QuestionnaireService' }, error);
      throw error;
    }
  }

  async deleteQuestionnaire(questionnaireId: string): Promise<void> {
    try {
      await apiClient.delete(`/questionnaires/${questionnaireId}`);
      logger.success('Questionnaire deleted', { component: 'QuestionnaireService', questionnaireId });
    } catch (error) {
      logger.error('Failed to delete questionnaire', { component: 'QuestionnaireService' }, error);
      throw error;
    }
  }

  async updateResponse(responseId: string, answers: Record<string, any>): Promise<QuestionnaireResponse> {
    try {
      const response = await apiClient.put<QuestionnaireResponse>(
        `/questionnaires/responses/${responseId}`,
        { answers }
      );
      logger.success('Response updated', { component: 'QuestionnaireService', responseId });
      return response.data;
    } catch (error) {
      logger.error('Failed to update response', { component: 'QuestionnaireService' }, error);
      throw error;
    }
  }
}

export const questionnaireService = new QuestionnaireService();
