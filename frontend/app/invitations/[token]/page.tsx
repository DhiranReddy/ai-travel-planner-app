'use client';

import { useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { invitationService } from '@/lib/invitation-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { MapPin, Calendar, Mail, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { format, parseISO } from 'date-fns';
import { useConfirm } from '@/components/ui/confirm-dialog';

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
    staleTime: 0,        // always fetch fresh — invitation state changes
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

  const askConfirm = useConfirm();
  const handleDecline = async () => {
    if (await askConfirm({
      title: 'Decline this invitation?',
      description: 'You won’t join the trip. The organiser can invite you again.',
      confirmLabel: 'Decline',
      cancelLabel: 'Go back',
    })) {
      logger.userAction('Decline invitation', 'Decline button', { component: 'InvitationPage', token });
      declineMutation.mutate(token);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center landing-sky">
        <div className="text-center">
          <Loader2 className="w-10 h-10 text-neutral-500 animate-spin mx-auto mb-4" />
          <p className="text-neutral-500 text-sm">Loading invitation…</p>
        </div>
      </div>
    );
  }

  if (!invitation) {
    return (
      <div className="min-h-screen flex items-center justify-center landing-sky px-4">
        <div className="max-w-md w-full bg-white border border-black/10 shadow-sm rounded-2xl p-10 text-center">
          <div className="w-14 h-14 bg-red-500/10 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <XCircle className="w-7 h-7 text-red-600" />
          </div>
          <h2 className="text-xl font-semibold text-ink mb-2">Invalid Invitation</h2>
          <p className="text-neutral-500 text-sm mb-6">
            This invitation link is invalid, expired, or has already been used.
          </p>
          <Link
            href="/trips"
            className="inline-flex items-center gap-2 bg-signal text-white px-5 py-2.5 rounded-full text-sm font-medium hover:bg-signal-hover transition-all"
          >
            Go to Trips
          </Link>
        </div>
      </div>
    );
  }

  if (invitation.status === 'accepted') {
    return (
      <div className="min-h-screen flex items-center justify-center landing-sky px-4">
        <div className="max-w-md w-full bg-white border border-black/10 shadow-sm rounded-2xl p-10 text-center">
          <div className="w-14 h-14 bg-emerald-500/10 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <CheckCircle className="w-7 h-7 text-emerald-600" />
          </div>
          <h2 className="text-xl font-semibold text-ink mb-2">Already Accepted</h2>
          <p className="text-neutral-500 text-sm mb-6">You&apos;ve already accepted this invitation.</p>
          <Link
            href={`/trips/${invitation.trip?.id}`}
            className="inline-flex items-center gap-2 bg-signal text-white px-5 py-2.5 rounded-full text-sm font-medium hover:bg-signal-hover transition-all"
          >
            View Trip
          </Link>
        </div>
      </div>
    );
  }

  if (invitation.status === 'declined') {
    return (
      <div className="min-h-screen flex items-center justify-center landing-sky px-4">
        <div className="max-w-md w-full bg-white border border-black/10 shadow-sm rounded-2xl p-10 text-center">
          <div className="w-14 h-14 bg-fog rounded-2xl flex items-center justify-center mx-auto mb-5">
            <XCircle className="w-7 h-7 text-neutral-500" />
          </div>
          <h2 className="text-xl font-semibold text-ink mb-2">Invitation Declined</h2>
          <p className="text-neutral-500 text-sm mb-6">You&apos;ve declined this invitation.</p>
          <Link
            href="/trips"
            className="inline-flex items-center gap-2 bg-signal text-white px-5 py-2.5 rounded-full text-sm font-medium hover:bg-signal-hover transition-all"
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
    <div className="min-h-screen flex items-center justify-center landing-sky px-4">
      <div className="max-w-lg w-full">
        {/* Logo / brand */}
        <div className="flex justify-center mb-8">
          <Logo />
        </div>

        <div className="bg-white border border-black/10 shadow-sm rounded-2xl overflow-hidden">
          {/* Card header */}
          <div className="px-8 pt-8 pb-6 border-b border-black/10">
            <div className="w-12 h-12 bg-fog rounded-xl flex items-center justify-center mb-5">
              <Mail className="w-6 h-6 text-neutral-700" />
            </div>
            <h1 className="text-2xl font-semibold text-ink mb-1">You&apos;re Invited</h1>
            <p className="text-neutral-500 text-sm">
              You&apos;ve been invited to join a trip on WandrAI.
            </p>
          </div>

          {/* Trip details */}
          <div className="px-8 py-6 border-b border-black/10 space-y-4">
            <div>
              <p className="text-xs text-neutral-500 mb-1">Trip</p>
              <p className="text-ink font-medium text-lg">{trip?.name}</p>
              {invitation.invited_by_name && (
                <p className="text-neutral-500 text-sm mt-1">Invited by {invitation.invited_by_name}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-fog rounded-xl p-4">
                <div className="flex items-center gap-2 mb-1">
                  <MapPin className="w-3.5 h-3.5 text-neutral-500" />
                  <p className="text-xs text-neutral-500">Destination</p>
                </div>
                <p className="text-sm text-ink font-medium">{dest}</p>
              </div>
              {trip && (
                <div className="bg-fog rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Calendar className="w-3.5 h-3.5 text-neutral-500" />
                    <p className="text-xs text-neutral-500">Dates</p>
                  </div>
                  <p className="text-sm text-ink font-medium">
                    {format(parseISO(trip.start_date), 'MMM d')} – {format(parseISO(trip.end_date), 'MMM d, yyyy')}
                  </p>
                </div>
              )}
            </div>

            {trip?.description && (
              <div className="bg-fog rounded-xl p-4">
                <p className="text-xs text-neutral-500 mb-1">Description</p>
                <p className="text-sm text-neutral-700">{trip.description}</p>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="px-8 py-6 space-y-3">
            <button
              onClick={handleAccept}
              disabled={acceptMutation.isPending || declineMutation.isPending}
              className="w-full inline-flex items-center justify-center gap-2 bg-signal text-white px-6 py-3 rounded-full text-sm font-medium hover:bg-signal-hover transition-all disabled:opacity-40"
            >
              {acceptMutation.isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Accepting…</>
              ) : (
                <><CheckCircle className="w-4 h-4" /> Accept Invitation</>
              )}
            </button>
            <button
              onClick={handleDecline}
              disabled={acceptMutation.isPending || declineMutation.isPending}
              className="w-full inline-flex items-center justify-center gap-2 bg-white text-neutral-600 border border-black/15 px-6 py-3 rounded-full text-sm font-medium hover:border-ink hover:text-ink transition-all disabled:opacity-40"
            >
              {declineMutation.isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Declining…</>
              ) : (
                <><XCircle className="w-4 h-4" /> Decline</>
              )}
            </button>

            <p className="text-xs text-neutral-500 text-center pt-1">
              By accepting, you&apos;ll be added as a participant to this trip.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}


