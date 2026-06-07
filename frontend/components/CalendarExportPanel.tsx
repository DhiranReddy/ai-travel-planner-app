'use client';

import React, { useState, useEffect } from 'react';
import { useCalendarExport } from '@/lib/useCalendarExport';
import { Calendar, Download, ExternalLink, Loader } from 'lucide-react';

interface CalendarExportPanelProps {
  itineraryId: string;
  tripId: string;
  tripName: string;
  onSuccess?: () => void;
}

export function CalendarExportPanel({
  itineraryId,
  tripId,
  tripName,
  onSuccess,
}: CalendarExportPanelProps) {
  const {
    loading,
    error,
    success,
    exportAsIcal,
    exportToGoogleCalendar,
    getExportFormats,
  } = useCalendarExport();

  const [showFormats, setShowFormats] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  // Show success message temporarily
  useEffect(() => {
    if (success) {
      setSuccessMessage('Export successful!');
      const timer = setTimeout(() => setSuccessMessage(''), 3000);
      onSuccess?.();
      return () => clearTimeout(timer);
    }
  }, [success, onSuccess]);

  const handleExportIcal = async () => {
    await exportAsIcal(itineraryId, tripName);
  };

  const handleGoogleCalendar = async () => {
    await exportToGoogleCalendar(tripId);
  };

  const handleViewFormats = async () => {
    setShowFormats(true);
    await getExportFormats(itineraryId);
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <Calendar className="w-5 h-5 text-blue-600" />
        <h3 className="font-semibold text-slate-800">Export to Calendar</h3>
      </div>

      {/* Error State */}
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          <p className="font-medium">Export failed</p>
          <p className="text-red-600 text-xs mt-1">{error}</p>
        </div>
      )}

      {/* Success State */}
      {successMessage && (
        <div className="rounded-lg bg-green-50 border border-green-200 p-3 text-sm text-green-700">
          <p className="font-medium">{successMessage}</p>
        </div>
      )}

      {/* Export Options */}
      <div className="grid grid-cols-1 gap-2">
        {/* iCal Download Button */}
        <button
          onClick={handleExportIcal}
          disabled={loading}
          className="flex items-center justify-between w-full px-4 py-3 rounded-lg border border-slate-200 hover:border-blue-300 hover:bg-blue-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span className="flex items-center gap-2">
            {loading ? (
              <Loader className="w-4 h-4 animate-spin text-blue-600" />
            ) : (
              <Download className="w-4 h-4 text-blue-600" />
            )}
            <span className="text-sm font-medium text-slate-700">
              Download as iCalendar
            </span>
          </span>
          <span className="text-xs text-slate-500">.ics file</span>
        </button>

        {/* Google Calendar Button */}
        <button
          onClick={handleGoogleCalendar}
          disabled={loading}
          className="flex items-center justify-between w-full px-4 py-3 rounded-lg border border-slate-200 hover:border-orange-300 hover:bg-orange-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span className="flex items-center gap-2">
            {loading ? (
              <Loader className="w-4 h-4 animate-spin text-orange-600" />
            ) : (
              <ExternalLink className="w-4 h-4 text-orange-600" />
            )}
            <span className="text-sm font-medium text-slate-700">
              Add to Google Calendar
            </span>
          </span>
        </button>

        {/* Show All Formats Button */}
        <button
          onClick={handleViewFormats}
          disabled={loading}
          className="text-xs px-3 py-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
        >
          View More Options
        </button>
      </div>

      {/* Additional Info */}
      <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
        <p>
          <strong>What this does:</strong> Exports your itinerary as an iCalendar file
          that you can import into Google Calendar, Apple Calendar, Outlook, and other
          calendar applications.
        </p>
        <p>
          <strong>Includes:</strong> Scheduled activities, restaurants, attractions,
          and day themes with times and locations.
        </p>
      </div>
    </div>
  );
}
