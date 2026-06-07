/**
 * Tests for calendar export functionality
 */

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { renderHook, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useCalendarExport } from '@/lib/useCalendarExport';
import { CalendarExportPanel } from '@/components/CalendarExportPanel';

// Mock API client
jest.mock('@/lib/api-client', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

import { apiClient } from '@/lib/api-client';

describe('useCalendarExport Hook', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.URL.createObjectURL = jest.fn(() => 'mock://url');
    global.URL.revokeObjectURL = jest.fn();
  });

  describe('exportAsIcal', () => {
    it('should successfully export itinerary as iCal file', async () => {
      const mockIcalData = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Test//EN
BEGIN:VEVENT
SUMMARY:Test Activity
DTSTART:20241220T140000Z
DTEND:20241220T150000Z
END:VEVENT
END:VCALENDAR`;

      (apiClient.get as jest.Mock).mockResolvedValue({
        data: mockIcalData,
      });

      const { result } = renderHook(() => useCalendarExport());

      await act(async () => {
        await result.current.exportAsIcal('itinerary-123', 'Paris Trip');
      });

      expect(result.current.success).toBe(true);
      expect(result.current.error).toBe(null);
      expect(result.current.loading).toBe(false);
      expect(apiClient.get).toHaveBeenCalledWith(
        '/calendar-export/itineraries/itinerary-123/ical',
        { responseType: 'blob' }
      );
    });

    it('should handle export errors gracefully', async () => {
      const error = new Error('Export failed');
      (apiClient.get as jest.Mock).mockRejectedValue(error);

      const { result } = renderHook(() => useCalendarExport());

      await act(async () => {
        await result.current.exportAsIcal('invalid-id', 'Trip');
      });

      expect(result.current.success).toBe(false);
      expect(result.current.error).toBe('Export failed');
      expect(result.current.loading).toBe(false);
    });

    it('should trigger file download', async () => {
      const mockBlob = new Blob(['test data'], { type: 'text/calendar' });
      (apiClient.get as jest.Mock).mockResolvedValue({
        data: mockBlob,
      });

      const { result } = renderHook(() => useCalendarExport());

      document.body.appendChild = jest.fn();
      document.body.removeChild = jest.fn();

      await act(async () => {
        await result.current.exportAsIcal('itinerary-123', 'Trip Name');
      });

      expect(document.body.appendChild).toHaveBeenCalled();
      expect(document.body.removeChild).toHaveBeenCalled();
    });
  });

  describe('exportToGoogleCalendar', () => {
    it('should successfully export to Google Calendar', async () => {
      const mockUrl = 'https://calendar.google.com/calendar/r/eventedit?text=Test%20Trip';

      (apiClient.post as jest.Mock).mockResolvedValue({
        data: {
          google_calendar_url: mockUrl,
          trip_name: 'Test Trip',
        },
      });

      const { result } = renderHook(() => useCalendarExport());
      window.open = jest.fn();

      await act(async () => {
        await result.current.exportToGoogleCalendar('trip-123');
      });

      expect(result.current.success).toBe(true);
      expect(result.current.error).toBe(null);
      expect(window.open).toHaveBeenCalledWith(
        mockUrl,
        '_blank',
        'noopener,noreferrer'
      );
    });

    it('should handle Google Calendar export errors', async () => {
      (apiClient.post as jest.Mock).mockRejectedValue(
        new Error('Network error')
      );

      const { result } = renderHook(() => useCalendarExport());

      await act(async () => {
        await result.current.exportToGoogleCalendar('trip-123');
      });

      expect(result.current.success).toBe(false);
      expect(result.current.error).toBe('Network error');
    });
  });

  describe('getExportFormats', () => {
    it('should retrieve available export formats', async () => {
      const mockFormats = {
        formats: [
          {
            format: 'ical',
            name: 'iCalendar (.ics)',
            description: 'Import into Google Calendar',
            endpoint: '/calendar-export/itineraries/123/ical',
            mime_type: 'text/calendar',
          },
          {
            format: 'google_calendar',
            name: 'Google Calendar Link',
            description: 'Create event in Google Calendar',
            endpoint: '/calendar-export/trips/456/google-calendar',
            mime_type: 'text/html',
          },
        ],
        itinerary_id: 'itinerary-123',
        trip_id: 'trip-456',
        trip_name: 'Test Trip',
      };

      (apiClient.get as jest.Mock).mockResolvedValue({
        data: mockFormats,
      });

      const { result } = renderHook(() => useCalendarExport());

      let formats;
      await act(async () => {
        formats = await result.current.getExportFormats('itinerary-123');
      });

      expect(formats).toEqual(mockFormats);
      expect(formats?.formats.length).toBe(2);
    });

    it('should handle format retrieval errors', async () => {
      (apiClient.get as jest.Mock).mockRejectedValue(
        new Error('Failed to fetch formats')
      );

      const { result } = renderHook(() => useCalendarExport());

      let formats;
      await act(async () => {
        formats = await result.current.getExportFormats('itinerary-123');
      });

      expect(formats).toBeNull();
      expect(result.current.error).toBe('Failed to fetch formats');
    });
  });
});

describe('CalendarExportPanel Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.URL.createObjectURL = jest.fn(() => 'mock://url');
    global.URL.revokeObjectURL = jest.fn();
  });

  it('should render export options', () => {
    render(
      <CalendarExportPanel
        itineraryId="itinerary-123"
        tripId="trip-456"
        tripName="Test Trip"
      />
    );

    expect(screen.getByText('Export to Calendar')).toBeInTheDocument();
    expect(screen.getByText('Download as iCalendar')).toBeInTheDocument();
    expect(screen.getByText('Add to Google Calendar')).toBeInTheDocument();
    expect(screen.getByText('View More Options')).toBeInTheDocument();
  });

  it('should show loading state during export', async () => {
    (apiClient.get as jest.Mock).mockImplementation(
      () => new Promise(() => {}) // Never resolves
    );

    render(
      <CalendarExportPanel
        itineraryId="itinerary-123"
        tripId="trip-456"
        tripName="Test Trip"
      />
    );

    const downloadButton = screen.getByText('Download as iCalendar').closest(
      'button'
    );
    fireEvent.click(downloadButton!);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /download as icalendar/i })).toHaveAttribute(
        'disabled'
      );
    });
  });

  it('should display error message on export failure', async () => {
    (apiClient.get as jest.Mock).mockRejectedValue(
      new Error('Export failed - Permission denied')
    );

    render(
      <CalendarExportPanel
        itineraryId="itinerary-123"
        tripId="trip-456"
        tripName="Test Trip"
      />
    );

    const downloadButton = screen.getByText('Download as iCalendar').closest(
      'button'
    );
    fireEvent.click(downloadButton!);

    await waitFor(() => {
      expect(screen.getByText('Export failed')).toBeInTheDocument();
      expect(screen.getByText(/permission denied/i)).toBeInTheDocument();
    });
  });

  it('should display success message after export', async () => {
    const mockBlob = new Blob(['test'], { type: 'text/calendar' });
    (apiClient.get as jest.Mock).mockResolvedValue({
      data: mockBlob,
    });

    document.body.appendChild = jest.fn();
    document.body.removeChild = jest.fn();

    render(
      <CalendarExportPanel
        itineraryId="itinerary-123"
        tripId="trip-456"
        tripName="Test Trip"
      />
    );

    const downloadButton = screen.getByText('Download as iCalendar').closest(
      'button'
    );
    fireEvent.click(downloadButton!);

    await waitFor(() => {
      expect(screen.getByText('Export successful!')).toBeInTheDocument();
    });
  });

  it('should call onSuccess callback', async () => {
    const mockOnSuccess = jest.fn();
    const mockBlob = new Blob(['test'], { type: 'text/calendar' });
    (apiClient.get as jest.Mock).mockResolvedValue({
      data: mockBlob,
    });

    document.body.appendChild = jest.fn();
    document.body.removeChild = jest.fn();

    render(
      <CalendarExportPanel
        itineraryId="itinerary-123"
        tripId="trip-456"
        tripName="Test Trip"
        onSuccess={mockOnSuccess}
      />
    );

    const downloadButton = screen.getByText('Download as iCalendar').closest(
      'button'
    );
    fireEvent.click(downloadButton!);

    await waitFor(() => {
      expect(mockOnSuccess).toHaveBeenCalled();
    });
  });

  it('should handle Google Calendar export button', async () => {
    const mockUrl = 'https://calendar.google.com/calendar/r/eventedit?text=Test%20Trip';
    (apiClient.post as jest.Mock).mockResolvedValue({
      data: {
        google_calendar_url: mockUrl,
      },
    });

    window.open = jest.fn();

    render(
      <CalendarExportPanel
        itineraryId="itinerary-123"
        tripId="trip-456"
        tripName="Test Trip"
      />
    );

    const googleButton = screen.getByText('Add to Google Calendar').closest('button');
    fireEvent.click(googleButton!);

    await waitFor(() => {
      expect(window.open).toHaveBeenCalledWith(
        mockUrl,
        '_blank',
        'noopener,noreferrer'
      );
    });
  });

  it('should show informational text', () => {
    render(
      <CalendarExportPanel
        itineraryId="itinerary-123"
        tripId="trip-456"
        tripName="Test Trip"
      />
    );

    expect(
      screen.getByText(/exports your itinerary as an icalendar file/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/scheduled activities, restaurants, attractions/i)
    ).toBeInTheDocument();
  });
});

describe('Calendar Export Integration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should handle full export workflow', async () => {
    const mockBlob = new Blob(['test'], { type: 'text/calendar' });
    (apiClient.get as jest.Mock).mockResolvedValue({
      data: mockBlob,
    });

    document.body.appendChild = jest.fn();
    document.body.removeChild = jest.fn();

    const { result } = renderHook(() => useCalendarExport());

    let exportSuccess = false;
    await act(async () => {
      await result.current.exportAsIcal('itinerary-123', 'Paris Trip');
      exportSuccess = result.current.success;
    });

    expect(exportSuccess).toBe(true);
    expect(apiClient.get).toHaveBeenCalled();
  });

  it('should support multiple export formats', async () => {
    const mockFormats = {
      formats: [
        {
          format: 'ical',
          name: 'iCalendar (.ics)',
          endpoint: '/calendar-export/itineraries/123/ical',
        },
        {
          format: 'google_calendar',
          name: 'Google Calendar Link',
          endpoint: '/calendar-export/trips/456/google-calendar',
        },
      ],
      itinerary_id: 'itinerary-123',
      trip_id: 'trip-456',
      trip_name: 'Test Trip',
    };

    (apiClient.get as jest.Mock).mockResolvedValue({
      data: mockFormats,
    });

    const { result } = renderHook(() => useCalendarExport());

    let formats;
    await act(async () => {
      formats = await result.current.getExportFormats('itinerary-123');
    });

    expect(formats?.formats).toHaveLength(2);
  });
});
