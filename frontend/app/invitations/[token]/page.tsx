'use client';

import { useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { invitationService } from '@/lib/invitation-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { MapPin, Calendar, Mail, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { format } from 'date-fns';

export default function InvitationPage() {
  const router = useRouter();
  const params = useParams();
  const token = params?.token as string;

  useEffect(() => {
    logger.componentMount('InvitationPage', { token });
    return () => logger.componentUnmount('InvitationPage');
  }, [token]);

  const { data: invitation, isLoading } = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => invitationService.getInvitation(token),
    enabled: !!token,
  });

  const acceptMutation = useMutation({
    mutationFn: (token: string) => invitationService.acceptInvitation(token),
    onSuccess: () => {
      toast.success('Invitation accepted! Redirecting to trip...');
      logger.success('Invitation accepted', { component: 'InvitationPage', token });
      setTimeout(() => {
        if (invitation?.trip) {
          router.push(`/trips/${invitation.trip.id}`);
        } else {
          router.push('/trips');
        }
      }, 1500);
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to accept invitation';
      toast.error(errorMessage);
      logger.error('Invitation acceptance failed', { component: 'InvitationPage', token }, error);
    },
  });

  const declineMutation = useMutation({
    mutationFn: (token: string) => invitationService.declineInvitation(token),
    onSuccess: () => {
      toast.success('Invitation declined');
      logger.success('Invitation declined', { component: 'InvitationPage', token });
      setTimeout(() => {
        router.push('/trips');
      }, 1500);
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to decline invitation';
      toast.error(errorMessage);
      logger.error('Invitation decline failed', { component: 'InvitationPage', token }, error);
    },
  });

  const handleAccept = () => {
    logger.userAction('Accept invitation', 'Accept button', { component: 'InvitationPage', token });
    acceptMutation.mutate(token);
  };

  const handleDecline = () => {
    if (confirm('Are you sure you want to decline this invitation?')) {
      logger.userAction('Decline invitation', 'Decline button', { component: 'InvitationPage', token });
      declineMutation.mutate(token);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading invitation...</p>
        </div>
      </div>
    );
  }

  if (!invitation) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 text-center">
          <XCircle className="w-16 h-16 text-red-600 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Invalid Invitation</h2>
          <p className="text-gray-600 mb-6">
            This invitation link is invalid, expired, or has already been used.
          </p>
          <Link
            href="/trips"
            className="inline-block px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Go to Trips
          </Link>
        </div>
      </div>
    );
  }

  if (invitation.status === 'accepted') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 text-center">
          <CheckCircle className="w-16 h-16 text-green-600 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Already Accepted</h2>
          <p className="text-gray-600 mb-6">
            You've already accepted this invitation.
          </p>
          <Link
            href={`/trips/${invitation.trip?.id}`}
            className="inline-block px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            View Trip
          </Link>
        </div>
      </div>
    );
  }

  if (invitation.status === 'declined') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
        <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 text-center">
          <XCircle className="w-16 h-16 text-gray-600 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Invitation Declined</h2>
          <p className="text-gray-600 mb-6">
            You've declined this invitation.
          </p>
          <Link
            href="/trips"
            className="inline-block px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Go to Trips
          </Link>
        </div>
      </div>
    );
  }

  const trip = invitation.trip;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 via-white to-purple-50 px-4">
      <div className="max-w-2xl w-full bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white px-8 py-6">
          <Mail className="w-12 h-12 mb-3" />
          <h1 className="text-3xl font-bold mb-2">You're Invited!</h1>
          <p className="text-blue-100">Join this exciting trip</p>
        </div>

        {/* Content */}
        <div className="p-8">
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">{trip?.name}</h2>
            <p className="text-gray-600">
              Invited by <span className="font-medium text-gray-900">{invitation.email}</span>
            </p>
          </div>

          {trip && (
            <div className="space-y-4 mb-8 bg-gray-50 rounded-xl p-6">
              <div className="flex items-start">
                <MapPin className="w-5 h-5 text-gray-400 mt-0.5 mr-3 flex-shrink-0" />
                <div>
                  <p className="text-sm text-gray-600">Destination</p>
                  <p className="text-lg font-medium text-gray-900">{trip.destinations?.[0] || trip.destination || 'Unknown'}</p>
                </div>
              </div>
              <div className="flex items-start">
                <Calendar className="w-5 h-5 text-gray-400 mt-0.5 mr-3 flex-shrink-0" />
                <div>
                  <p className="text-sm text-gray-600">Dates</p>
                  <p className="text-lg font-medium text-gray-900">
                    {format(new Date(trip.start_date), 'MMM dd, yyyy')} -{' '}
                    {format(new Date(trip.end_date), 'MMM dd, yyyy')}
                  </p>
                </div>
              </div>
              {trip.description && (
                <div className="pt-4 border-t border-gray-200">
                  <p className="text-sm text-gray-600 mb-2">Description</p>
                  <p className="text-gray-900">{trip.description}</p>
                </div>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-4">
            <button
              onClick={handleAccept}
              disabled={acceptMutation.isPending || declineMutation.isPending}
              className="flex-1 inline-flex items-center justify-center px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 font-semibold"
            >
              {acceptMutation.isPending ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Accepting...
                </>
              ) : (
                <>
                  <CheckCircle className="w-5 h-5 mr-2" />
                  Accept Invitation
                </>
              )}
            </button>
            <button
              onClick={handleDecline}
              disabled={acceptMutation.isPending || declineMutation.isPending}
              className="flex-1 inline-flex items-center justify-center px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors disabled:opacity-50 font-semibold"
            >
              {declineMutation.isPending ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Declining...
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 mr-2" />
                  Decline
                </>
              )}
            </button>
          </div>

          <p className="text-sm text-gray-500 text-center mt-6">
            By accepting, you'll be added as a participant to this trip.
          </p>
        </div>
      </div>
    </div>
  );
}
