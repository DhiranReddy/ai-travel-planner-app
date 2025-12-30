import Link from 'next/link';
import { MapPin, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { Trip } from '@/lib/trip-service';

interface TripCardProps {
  trip: Trip;
}

const statusColors = {
  planning: 'bg-yellow-100 text-yellow-700',
  confirmed: 'bg-green-100 text-green-700',
  completed: 'bg-gray-100 text-gray-700',
  cancelled: 'bg-red-100 text-red-700',
};

const gradients = [
  'from-blue-500 to-cyan-500',
  'from-purple-500 to-pink-500',
  'from-orange-500 to-red-500',
  'from-green-500 to-teal-500',
  'from-indigo-500 to-purple-500',
  'from-pink-500 to-rose-500',
];

export function TripCard({ trip }: TripCardProps) {
  const gradient = gradients[trip.id.charCodeAt(0) % gradients.length];

  return (
    <Link
      href={`/trips/${trip.id}`}
      className="bg-white rounded-xl shadow-md hover:shadow-xl transition-all duration-300 border border-gray-100 overflow-hidden group transform hover:-translate-y-1"
    >
      <div className={`h-48 bg-gradient-to-br ${gradient} flex items-center justify-center relative overflow-hidden`}>
        <div className="absolute inset-0 bg-black/10 group-hover:bg-black/20 transition-colors"></div>
        <MapPin className="w-16 h-16 text-white opacity-40 group-hover:opacity-60 transition-opacity" />
        <div className="absolute bottom-4 left-4 right-4">
          <p className="text-white text-sm font-medium truncate drop-shadow-lg">
            {trip.destination}
          </p>
        </div>
      </div>
      <div className="p-6">
        <div className="flex items-start justify-between mb-2">
          <h3 className="text-xl font-bold text-gray-900 group-hover:text-blue-600 transition-colors line-clamp-1">
            {trip.name}
          </h3>
          <span className={`px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap ml-2 ${statusColors[trip.status]}`}>
            {trip.status}
          </span>
        </div>
        <div className="space-y-2 text-sm text-gray-600">
          <div className="flex items-center">
            <Calendar className="w-4 h-4 mr-2 flex-shrink-0" />
            <span className="truncate">
              {format(new Date(trip.start_date), 'MMM dd')} - {format(new Date(trip.end_date), 'MMM dd, yyyy')}
            </span>
          </div>
        </div>
        {trip.description && (
          <p className="mt-3 text-sm text-gray-600 line-clamp-2">{trip.description}</p>
        )}
        {trip.budget && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <span className="text-sm font-medium text-gray-700">
              Budget: <span className="text-blue-600">${trip.budget.toLocaleString()}</span>
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}
