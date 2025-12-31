'use client';

import { useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tripService } from '@/lib/trip-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { format } from 'date-fns';
import {
  ArrowLeft,
  MapPin,
  Calendar,
  DollarSign,
  Users,
  Edit,
  Trash2,
  CheckCircle,
  Clock,
  XCircle,
  Sparkles,
  FileText,
  ClipboardList,
  Compass,
} from 'lucide-react';

export default function TripDetailPage() {
  const router = useRouter();
  const params = useParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;

  useEffect(() => {
    logger.componentMount('TripDetailPage', { tripId });
    return () => logger.componentUnmount('TripDetailPage');
  }, [tripId]);

  const { data: trip, isLoading } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tripService.deleteTrip(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Trip deleted successfully');
      logger.success('Trip deleted', { component: 'TripDetailPage', tripId });
      router.push('/trips');
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to delete trip';
      toast.error(errorMessage);
      logger.error('Trip deletion failed', { component: 'TripDetailPage', tripId }, error);
    },
  });

  const handleDelete = () => {
    if (confirm('Are you sure you want to delete this trip? This action cannot be undone.')) {
      logger.userAction('Delete trip', 'Trip detail delete button', { component: 'TripDetailPage', tripId });
      deleteMutation.mutate(tripId);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Trip Not Found</h2>
        <p className="text-gray-600 mb-4">The trip you're looking for doesn't exist.</p>
        <Link href="/trips" className="text-blue-600 hover:text-blue-700 font-medium">
          ← Back to Trips
        </Link>
      </div>
    );
  }

  const getStatusIcon = () => {
    switch (trip.status) {
      case 'confirmed':
        return <CheckCircle className="w-5 h-5 text-green-600" />;
      case 'completed':
        return <CheckCircle className="w-5 h-5 text-gray-600" />;
      case 'cancelled':
        return <XCircle className="w-5 h-5 text-red-600" />;
      default:
        return <Clock className="w-5 h-5 text-yellow-600" />;
    }
  };

  const getStatusColor = () => {
    switch (trip.status) {
      case 'confirmed':
        return 'bg-green-100 text-green-700';
      case 'completed':
        return 'bg-gray-100 text-gray-700';
      case 'cancelled':
        return 'bg-red-100 text-red-700';
      default:
        return 'bg-yellow-100 text-yellow-700';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-4">
          <Link href="/trips" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </Link>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">{trip.name}</h1>
            <div className="flex items-center gap-2 mt-2">
              {getStatusIcon()}
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor()}`}>
                {trip.status}
              </span>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => router.push(`/trips/${tripId}/edit`)}
            className="inline-flex items-center px-4 py-2 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors"
          >
            <Edit className="w-4 h-4 mr-2" />
            Edit
          </button>
          <button
            onClick={handleDelete}
            disabled={deleteMutation.isPending}
            className="inline-flex items-center px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4 mr-2" />
            {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>

      {/* Quick Access Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <Link
          href={`/trips/${tripId}/itinerary`}
          className="bg-gradient-to-br from-blue-50 to-purple-50 border border-blue-200 rounded-xl p-6 hover:shadow-lg transition-shadow group"
        >
          <Sparkles className="w-8 h-8 text-blue-600 mb-3 group-hover:scale-110 transition-transform" />
          <h3 className="font-semibold text-gray-900 mb-1">AI Itinerary</h3>
          <p className="text-sm text-gray-600">Generate day-by-day plans</p>
        </Link>

        <Link
          href={`/trips/${tripId}/participants`}
          className="bg-white border border-gray-200 rounded-xl p-6 hover:shadow-lg transition-shadow group"
        >
          <Users className="w-8 h-8 text-green-600 mb-3 group-hover:scale-110 transition-transform" />
          <h3 className="font-semibold text-gray-900 mb-1">Participants</h3>
          <p className="text-sm text-gray-600">Manage trip members</p>
        </Link>

        <Link
          href={`/trips/${tripId}/planning-tools`}
          className="bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-200 rounded-xl p-6 hover:shadow-lg transition-shadow group"
        >
          <Compass className="w-8 h-8 text-indigo-600 mb-3 group-hover:scale-110 transition-transform" />
          <h3 className="font-semibold text-gray-900 mb-1">Planning Tools</h3>
          <p className="text-sm text-gray-600">Weather, maps & pricing</p>
        </Link>

        <Link
          href={`/trips/${tripId}/files`}
          className="bg-white border border-gray-200 rounded-xl p-6 hover:shadow-lg transition-shadow group"
        >
          <FileText className="w-8 h-8 text-orange-600 mb-3 group-hover:scale-110 transition-transform" />
          <h3 className="font-semibold text-gray-900 mb-1">Files</h3>
          <p className="text-sm text-gray-600">Documents & bookings</p>
        </Link>

        <Link
          href={`/trips/${tripId}/questionnaires`}
          className="bg-white border border-gray-200 rounded-xl p-6 hover:shadow-lg transition-shadow group"
        >
          <ClipboardList className="w-8 h-8 text-purple-600 mb-3 group-hover:scale-110 transition-transform" />
          <h3 className="font-semibold text-gray-900 mb-1">Polls</h3>
          <p className="text-sm text-gray-600">Group decisions</p>
        </Link>
      </div>

      {/* Trip Details */}
      <div className="grid md:grid-cols-3 gap-6">
        {/* Main Info */}
        <div className="md:col-span-2 space-y-6">
          <div className="bg-white rounded-xl shadow-md p-6 border border-gray-100">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Trip Information</h2>
            <div className="space-y-4">
              <div className="flex items-start">
                <MapPin className="w-5 h-5 text-gray-400 mt-0.5 mr-3" />
                <div>
                  <p className="text-sm text-gray-600">Destination</p>
                  <p className="text-lg font-medium text-gray-900">{trip.destination}</p>
                </div>
              </div>
              <div className="flex items-start">
                <Calendar className="w-5 h-5 text-gray-400 mt-0.5 mr-3" />
                <div>
                  <p className="text-sm text-gray-600">Dates</p>
                  <p className="text-lg font-medium text-gray-900">
                    {format(new Date(trip.start_date), 'MMM dd, yyyy')} -{' '}
                    {format(new Date(trip.end_date), 'MMM dd, yyyy')}
                  </p>
                </div>
              </div>
              {trip.budget && (
                <div className="flex items-start">
                  <DollarSign className="w-5 h-5 text-gray-400 mt-0.5 mr-3" />
                  <div>
                    <p className="text-sm text-gray-600">Budget</p>
                    <p className="text-lg font-medium text-gray-900">${trip.budget.toLocaleString()}</p>
                  </div>
                </div>
              )}
              {trip.description && (
                <div className="pt-4 border-t border-gray-100">
                  <p className="text-sm text-gray-600 mb-2">Description</p>
                  <p className="text-gray-900">{trip.description}</p>
                </div>
              )}
            </div>
          </div>

          {/* Placeholder for Itinerary */}
          <div className="bg-white rounded-xl shadow-md p-6 border border-gray-100">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">Itinerary</h2>
              <button className="text-blue-600 hover:text-blue-700 font-medium text-sm">
                Generate with AI
              </button>
            </div>
            <div className="text-center py-12">
              <Calendar className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-600">No itinerary yet</p>
              <p className="text-sm text-gray-500 mt-1">Create a day-by-day plan for your trip</p>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Participants */}
          <div className="bg-white rounded-xl shadow-md p-6 border border-gray-100">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-gray-900">Participants</h2>
              <button className="text-blue-600 hover:text-blue-700 font-medium text-sm">
                Invite
              </button>
            </div>
            <div className="text-center py-8">
              <Users className="w-10 h-10 text-gray-300 mx-auto mb-3" />
              <p className="text-sm text-gray-600">No participants yet</p>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="bg-gradient-to-br from-blue-50 to-purple-50 rounded-xl p-6 border border-blue-100">
            <h3 className="font-bold text-gray-900 mb-4">Quick Stats</h3>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">Duration</span>
                <span className="font-medium text-gray-900">
                  {Math.ceil(
                    (new Date(trip.end_date).getTime() - new Date(trip.start_date).getTime()) /
                      (1000 * 60 * 60 * 24)
                  )}{' '}
                  days
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600">Created</span>
                <span className="font-medium text-gray-900">
                  {format(new Date(trip.created_at), 'MMM dd, yyyy')}
                </span>
              </div>
              {trip.updated_at && trip.updated_at !== trip.created_at && (
                <div className="flex justify-between items-center">
                  <span className="text-sm text-gray-600">Last Updated</span>
                  <span className="font-medium text-gray-900">
                    {format(new Date(trip.updated_at), 'MMM dd, yyyy')}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
