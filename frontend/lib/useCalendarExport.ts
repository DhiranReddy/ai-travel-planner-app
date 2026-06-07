"""
useCalendarExport hook for managing calendar export functionality.
"""

import { useState, useCallback } from 'react';
import { apiClient } from './api-client';

export interface ExportFormat {
  format: string;
  name: string;
  description: string;
  endpoint: string;
  mime_type: string;
}

export interface ExportFormatsResponse {
  formats: ExportFormat[];
  itinerary_id: string;
  trip_id: string;
  trip_name: string;
}

interface UseCalendarExportState {
  loading: boolean;
  error: string | null;
  success: boolean;
}

export function useCalendarExport() {
  const [state, setState] = useState<UseCalendarExportState>({
    loading: false,
    error: null,
    success: false,
  });

  /**
   * Export itinerary as iCal file
   */
  const exportAsIcal = useCallback(
    async (itineraryId: string, tripName: string) => {
      setState({ loading: true, error: null, success: false });
      try {
        const response = await apiClient.get(
          `/calendar-export/itineraries/${itineraryId}/ical`,
          {
            responseType: 'blob',
          }
        );

        // Create download link
        const blob = new Blob([response.data], { type: 'text/calendar' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${tripName.replace(/\s+/g, '_')}-itinerary.ics`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);

        setState({ loading: false, error: null, success: true });
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to export calendar';
        setState({ loading: false, error: errorMessage, success: false });
      }
    },
    []
  );

  /**
   * Export to Google Calendar
   */
  const exportToGoogleCalendar = useCallback(async (tripId: string) => {
    setState({ loading: true, error: null, success: false });
    try {
      const response = await apiClient.post(
        `/calendar-export/trips/${tripId}/google-calendar`,
        {}
      );

      const { google_calendar_url } = response.data;
      if (google_calendar_url) {
        // Open Google Calendar in new window
        window.open(google_calendar_url, '_blank', 'noopener,noreferrer');
        setState({ loading: false, error: null, success: true });
      } else {
        throw new Error('No calendar URL returned');
      }
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : 'Failed to redirect to Google Calendar';
      setState({ loading: false, error: errorMessage, success: false });
    }
  }, []);

  /**
   * Get available export formats
   */
  const getExportFormats = useCallback(
    async (itineraryId: string): Promise<ExportFormatsResponse | null> => {
      setState({ loading: true, error: null, success: false });
      try {
        const response = await apiClient.get(
          `/calendar-export/itineraries/${itineraryId}/export-formats`
        );
        setState({ loading: false, error: null, success: true });
        return response.data;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to get export formats';
        setState({ loading: false, error: errorMessage, success: false });
        return null;
      }
    },
    []
  );

  /**
   * Download iCal file
   */
  const downloadIcal = useCallback(async (itineraryId: string, tripName: string) => {
    try {
      await exportAsIcal(itineraryId, tripName);
      return true;
    } catch {
      return false;
    }
  }, [exportAsIcal]);

  /**
   * Open Google Calendar creation
   */
  const openGoogleCalendar = useCallback(async (tripId: string) => {
    try {
      await exportToGoogleCalendar(tripId);
      return true;
    } catch {
      return false;
    }
  }, [exportToGoogleCalendar]);

  return {
    // State
    ...state,
    // Methods
    exportAsIcal,
    exportToGoogleCalendar,
    getExportFormats,
    downloadIcal,
    openGoogleCalendar,
  };
}
