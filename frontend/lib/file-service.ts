import apiClient from './api-client';
import { logger } from './logger';

export interface TripFile {
  id: string;
  trip_id: string;
  uploaded_by: string;
  filename: string;
  original_filename: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  description?: string;
  category?: 'document' | 'image' | 'itinerary' | 'booking' | 'other';
  is_public: boolean;
  caption?: string;
  location?: string;
  date_taken?: string;
  created_at: string;
  updated_at?: string;
}

export interface FileUploadResponse {
  id: string;
  filename: string;
  file_size: number;
  file_type: string;
  message: string;
}

export interface FileUpdateData {
  description?: string;
  category?: string;
  is_shared?: boolean;
}

class FileService {
  async uploadFile(tripId: string, file: File, description?: string, category?: string): Promise<FileUploadResponse> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (description) formData.append('description', description);
      if (category) formData.append('category', category);

      const response = await apiClient.post<FileUploadResponse>(
        `/files/upload/${tripId}`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        }
      );
      return response.data;
    } catch (error) {
      logger.error('Failed to upload file', { component: 'FileService' }, error);
      throw error;
    }
  }

  async downloadFile(fileId: string): Promise<Blob> {
    try {
      const response = await apiClient.get(`/files/${fileId}/download`, {
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      logger.error('Failed to download file', { component: 'FileService' }, error);
      throw error;
    }
  }

  async getTripFiles(tripId: string): Promise<TripFile[]> {
    try {
      const response = await apiClient.get<TripFile[]>(`/files/trip/${tripId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get trip files', { component: 'FileService' }, error);
      throw error;
    }
  }

  async getFile(fileId: string): Promise<TripFile> {
    try {
      const response = await apiClient.get<TripFile>(`/files/${fileId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get file', { component: 'FileService' }, error);
      throw error;
    }
  }

  async updateFile(fileId: string, data: FileUpdateData): Promise<TripFile> {
    try {
      const response = await apiClient.put<TripFile>(`/files/${fileId}`, data);
      return response.data;
    } catch (error) {
      logger.error('Failed to update file', { component: 'FileService' }, error);
      throw error;
    }
  }

  async deleteFile(fileId: string): Promise<void> {
    try {
      await apiClient.delete(`/files/${fileId}`);
      logger.success('File deleted', { component: 'FileService', fileId });
    } catch (error) {
      logger.error('Failed to delete file', { component: 'FileService' }, error);
      throw error;
    }
  }

  async getSharedFile(fileId: string): Promise<Blob> {
    try {
      const response = await apiClient.get(`/files/shared/${fileId}`, {
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      logger.error('Failed to get shared file', { component: 'FileService' }, error);
      throw error;
    }
  }

  async getTripPhotos(tripId: string): Promise<TripFile[]> {
    try {
      const response = await apiClient.get<TripFile[]>(`/files/trip/${tripId}/photos`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get trip photos', { component: 'FileService' }, error);
      throw error;
    }
  }

  async updatePhotoCaption(fileId: string, caption: string, location?: string): Promise<TripFile> {
    try {
      const response = await apiClient.put<TripFile>(`/files/${fileId}/caption`, { caption, location });
      return response.data;
    } catch (error) {
      logger.error('Failed to update photo caption', { component: 'FileService' }, error);
      throw error;
    }
  }
}

export const fileService = new FileService();
