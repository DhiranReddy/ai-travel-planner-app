'use client';

import { useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { invitationService } from '@/lib/invitation-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { MapPin, Calendar, Mail, CheckCircle, XCircle, Loader2, Plane } from 'lucide-react';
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
    staleTime: 0,        // always fetch fresh â€” invitation state changes
    gcTime: 0,           // don&apos;t cache after unmount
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
      setTimeout(() => router.push('/trips'), 1500);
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
      <div className="min-h-screen flex items-center justify-center bg-black">
        <div className="text-center">
          <Loader2 className="w-10 h-10 text-neutral-500 animate-spin mx-auto mb-4" />
          <p className="text-neutral-500 text-sm">Loading invitationâ€¦</p>
        </div>
      </div>
    );
  }

  if (!invitation) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black px-4">
        <div className="max-w-md w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-10 text-center">
          <div className="w-14 h-14 bg-red-500/10 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <XCircle className="w-7 h-7 text-red-400" />
          </div>
          <h2 className="text-xl font-semibold text-white mb-2">Invalid Invitation</h2>
          <p className="text-neutral-500 text-sm mb-6">
            This invitation link is invalid, expired, or has already been used.
          </p>
          <Link
            href="/trips"
            className="inline-flex items-center gap-2 bg-white text-black px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-200 transition-all"
          >
            Go to Trips
          </Link>
        </div>
      </div>
    );
  }

  if (invitation.status === 'accepted') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black px-4">
        <div className="max-w-md w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-10 text-center">
          <div className="w-14 h-14 bg-emerald-500/10 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <CheckCircle className="w-7 h-7 text-emerald-400" />
          </div>
          <h2 className="text-xl font-semibold text-white mb-2">Already Accepted</h2>
          <p className="text-neutral-500 text-sm mb-6">You&apos;ve already accepted this invitation.</p>
          <Link
            href={`/trips/${invitation.trip?.id}`}
            className="inline-flex items-center gap-2 bg-white text-black px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-200 transition-all"
          >
            View Trip
          </Link>
        </div>
      </div>
    );
  }

  if (invitation.status === 'declined') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black px-4">
        <div className="max-w-md w-full bg-neutral-900 border border-neutral-800 rounded-2xl p-10 text-center">
          <div className="w-14 h-14 bg-neutral-800 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <XCircle className="w-7 h-7 text-neutral-500" />
          </div>
          <h2 className="text-xl font-semibold text-white mb-2">Invitation Declined</h2>
          <p className="text-neutral-500 text-sm mb-6">You&apos;ve declined this invitation.</p>
          <Link
            href="/trips"
            className="inline-flex items-center gap-2 bg-white text-black px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-200 transition-all"
          >
            Go to Trips
          </Link>
        </div>
      </div>
    );
  }

  const trip = invitation.trip;
  const dest = trip?.destinations?.[0] ?? trip?.destination ?? 'Unknown';

  return (
    <div className="min-h-screen flex items-center justify-center bg-black px-4">
      <div className="max-w-lg w-full">
        {/* Logo / brand */}
        <div className="flex items-center justify-center gap-2 mb-8">
          <Plane className="w-5 h-5 text-white" />
          <span className="text-white font-semibold tracking-wide text-lg">WandrAI</span>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
          {/* Card header */}
          <div className="px-8 pt-8 pb-6 border-b border-neutral-800">
            <div className="w-12 h-12 bg-neutral-800 rounded-xl flex items-center justify-center mb-5">
              <Mail className="w-6 h-6 text-neutral-300" />
            </div>
            <h1 className="text-2xl font-semibold text-white mb-1">You&apos;re Invited</h1>
            <p className="text-neutral-500 text-sm">
              You&apos;ve been invited to join a trip on WandrAI.
            </p>
          </div>

          {/* Trip details */}
          <div className="px-8 py-6 border-b border-neutral-800 space-y-4">
            <div>
              <p className="text-xs text-neutral-500 uppercase tracking-wider mb-1">Trip</p>
              <p className="text-white font-medium text-lg">{trip?.name}</p>
              {invitation.invited_by_name && (
                <p className="text-neutral-500 text-sm mt-1">Invited by {invitation.invited_by_name}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-neutral-800 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-1">
                  <MapPin className="w-3.5 h-3.5 text-neutral-500" />
                  <p className="text-xs text-neutral-500">Destination</p>
                </div>
                <p className="text-sm text-white font-medium">{dest}</p>
              </div>
              {trip && (
                <div className="bg-neutral-800 rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Calendar className="w-3.5 h-3.5 text-neutral-500" />
                    <p className="text-xs text-neutral-500">Dates</p>
                  </div>
                  <p className="text-sm text-white font-medium">
                    {format(new Date(trip.start_date), 'MMM d')} â€“ {format(new Date(trip.end_date), 'MMM d, yyyy')}
                  </p>
                </div>
              )}
            </div>

            {trip?.description && (
              <div className="bg-neutral-800 rounded-xl p-4">
                <p className="text-xs text-neutral-500 mb-1">Description</p>
                <p className="text-sm text-neutral-300">{trip.description}</p>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="px-8 py-6 space-y-3">
            <button
              onClick={handleAccept}
              disabled={acceptMutation.isPending || declineMutation.isPending}
              className="w-full inline-flex items-center justify-center gap-2 bg-white text-black px-6 py-3 rounded-full text-sm font-medium hover:bg-neutral-200 transition-all disabled:opacity-40"
            >
              {acceptMutation.isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Acceptingâ€¦</>
              ) : (
                <><CheckCircle className="w-4 h-4" /> Accept Invitation</>
              )}
            </button>
            <button
              onClick={handleDecline}
              disabled={acceptMutation.isPending || declineMutation.isPending}
              className="w-full inline-flex items-center justify-center gap-2 bg-transparent text-neutral-400 border border-neutral-700 px-6 py-3 rounded-full text-sm font-medium hover:border-neutral-500 hover:text-white transition-all disabled:opacity-40"
            >
              {declineMutation.isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Decliningâ€¦</>
              ) : (
                <><XCircle className="w-4 h-4" /> Decline</>
              )}
            </button>

            <p className="text-xs text-neutral-600 text-center pt-1">
              By accepting, you&apos;ll be added as a participant to this trip.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}


