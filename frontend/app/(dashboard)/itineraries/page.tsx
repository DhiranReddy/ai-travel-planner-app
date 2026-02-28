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
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Itineraries</h1>
          <p className="text-neutral-400 mt-1">View and manage trip itineraries</p>
        </div>
        <button className="btn-primary inline-flex items-center">
          <Plus className="w-5 h-5 mr-2 icon-hover-bounce" />
          Generate Itinerary
        </button>
      </div>

      <div className="modern-card p-12 text-center border border-zinc-800">
        <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center mx-auto mb-4">
          <FileText className="w-8 h-8 text-black icon-hover-bounce" />
        </div>
        <h3 className="text-lg font-medium text-white mb-2">No itineraries yet</h3>
        <p className="text-neutral-400 mb-6">Create detailed day-by-day plans for your trips</p>
      </div>
    </div>
  );
}
