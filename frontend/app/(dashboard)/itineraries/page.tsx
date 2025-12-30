'use client';

import { useEffect } from 'react';
import { logger } from '@/lib/logger';
import { FileText, Plus } from 'lucide-react';

export default function ItinerariesPage() {
  useEffect(() => {
    logger.componentMount('ItinerariesPage');
    return () => logger.componentUnmount('ItinerariesPage');
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Itineraries</h1>
          <p className="text-gray-600 mt-1">View and manage trip itineraries</p>
        </div>
        <button className="inline-flex items-center bg-gradient-to-r from-blue-600 to-purple-600 text-white px-6 py-3 rounded-lg font-medium hover:from-blue-700 hover:to-purple-700 transition-all shadow-md hover:shadow-lg">
          <Plus className="w-5 h-5 mr-2" />
          Generate Itinerary
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-md p-12 text-center border border-gray-100">
        <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <FileText className="w-8 h-8 text-gray-400" />
        </div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">No itineraries yet</h3>
        <p className="text-gray-600 mb-6">Create detailed day-by-day plans for your trips</p>
      </div>
    </div>
  );
}
