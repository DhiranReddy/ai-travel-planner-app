import Link from 'next/link';
import { MapPin, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { Trip } from '@/lib/trip-service';

interface TripCardProps {
  trip: Trip;
}

const statusColors = {
  planning: 'bg-transparent text-neutral-500 border-neutral-700',
  confirmed: 'bg-white text-black border-white',
  completed: 'bg-transparent text-neutral-600 border-neutral-800',
  cancelled: 'bg-transparent text-neutral-600 border-neutral-800',
};

export function TripCard({ trip }: TripCardProps) {
  // Get the destination to display (support both old and new format)
  const displayDestination = trip.destinations?.[0] || trip.destination || 'Unknown';
  
  return (
    <Link
      href={`/trips/${trip.id}`}
      className="bg-neutral-900 rounded-2xl border border-neutral-800 hover:border-neutral-700 transition-all duration-300 overflow-hidden group"
    >
      <div className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1">
            <h3 className="text-lg font-medium text-white group-hover:text-neutral-200 transition-colors mb-1 line-clamp-1">
              {trip.name}
            </h3>
            <div className="flex items-center gap-1.5 text-sm text-neutral-600">
              <MapPin className="w-3.5 h-3.5" />
              <span className="truncate">{displayDestination}</span>
            </div>
          </div>
          <span className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ml-2 border ${statusColors[trip.status]}`}>
            {trip.status}
          </span>
        </div>
        
        <div className="flex items-center gap-1.5 text-sm text-neutral-600 mb-3">
          <Calendar className="w-3.5 h-3.5" />
          <span>
            {format(new Date(trip.start_date), 'MMM dd')} - {format(new Date(trip.end_date), 'MMM dd, yyyy')}
          </span>
        </div>
        
        {trip.description && (
          <p className="text-sm text-neutral-600 line-clamp-2 mb-3">{trip.description}</p>
        )}
        
        {trip.budget && (
          <div className="pt-3 border-t border-neutral-800">
            <span className="text-xs text-neutral-600">
              Budget: <span className="text-neutral-400 font-medium">${trip.budget.toLocaleString()}</span>
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}
