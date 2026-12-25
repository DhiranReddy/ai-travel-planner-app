'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { participantService } from '@/lib/participant-service';
import { invitationService, type InvitationCreate } from '@/lib/invitation-service';
import { tripService } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import { UserPlus, Mail, Trash2, Shield, User, Crown } from 'lucide-react';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { Modal } from '@/components/ui/modal';

export default function TripParticipantsPage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [showInviteForm, setShowInviteForm] = useState(false);

  useEffect(() => {
    logger.componentMount('TripParticipantsPage', { tripId });
    return () => logger.componentUnmount('TripParticipantsPage');
  }, [tripId]);

  const { data: trip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  const { data: rawParticipants, isLoading } = useQuery({
    queryKey: ['participants', tripId],
    queryFn: () => participantService.getTripParticipants(tripId),
    enabled: !!tripId,
  });

  // Everyone on the trip, owner first; the current user is marked "(you)".
  const currentUserEmail = authService.getStoredUser()?.email ?? '';
  const participants = rawParticipants && [...rawParticipants].sort(
    (a, b) => Number(b.role === 'owner') - Number(a.role === 'owner')
  );

  // Only owners can invite or remove participants
  const isOwner = !!trip && trip.owner_email?.toLowerCase() === currentUserEmail.toLowerCase();

  const inviteMutation = useMutation({
    mutationFn: (data: InvitationCreate) => invitationService.createInvitation(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['participants', tripId] });
      toast.success(`Invite sent to ${email}`);
      logger.success('Invitation sent', { component: 'TripParticipantsPage', email });
      setEmail('');
      setName('');
      setShowInviteForm(false);
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to send invitation';
      toast.error(errorMessage);
      logger.error('Invitation failed', { component: 'TripParticipantsPage', email }, error);
    },
  });

  const removeMutation = useMutation({
    mutationFn: (participantId: string) => participantService.removeParticipant(participantId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['participants', tripId] });
      toast.success('Participant removed');
      logger.success('Participant removed', { component: 'TripParticipantsPage' });
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to remove participant';
      toast.error(errorMessage);
      logger.error('Participant removal failed', { component: 'TripParticipantsPage' }, error);
    },
  });

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error('Enter an email address');
      return;
    }
    if (!name.trim()) {
      toast.error('Enter the participant\'s name');
      return;
    }
    logger.userAction('Invite participant', 'Invite form submit', { component: 'TripParticipantsPage', email });
    inviteMutation.mutate({ trip_id: tripId, email, name: name.trim(), role: 'member' });
  };

  const askConfirm = useConfirm();
  const handleRemove = async (participantId: string, participantEmail: string) => {
    if (await askConfirm({
      title: 'Remove this person?',
      description: `${participantEmail} will lose access to this trip. You can invite them again later.`,
      confirmLabel: 'Remove',
      destructive: true,
    })) {
      logger.userAction('Remove participant', 'Remove button', { component: 'TripParticipantsPage', participantId });
      removeMutation.mutate(participantId);
    }
  };

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'owner':
        return <Crown className="w-4 h-4 text-brass-deep" />;
      case 'admin':
        return <Shield className="w-4 h-4 text-signal" />;
      default:
        return <User className="w-4 h-4 text-neutral-400" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      accepted: 'bg-mint-soft text-signal border border-mint/30',
      pending: 'bg-brass-soft text-brass-deep border border-brass/30',
      invited: 'bg-brass-soft text-brass-deep border border-brass/30',
      declined: 'bg-red-50 text-red-700 border border-red-200',
    };
    const label = status === 'invited' ? 'pending' : status;
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[status as keyof typeof styles] || 'bg-neutral-500/20 text-neutral-400 border border-neutral-500/30'}`}>
        {label}
      </span>
    );
  };

  const canRemoveParticipant = (participantId: string, role: string) => {
    const isRealParticipantId = /^(invitation-)?[a-fA-F0-9]{24}$/.test(participantId); // pending invites are 'invitation-<id>'
    return role !== 'owner' && isRealParticipantId;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-signal"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-4 md:mb-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-[22px] font-semibold leading-tight text-neutral-950 md:text-2xl md:font-medium">People</h2>
            <p className="mt-1 hidden text-sm text-neutral-500 md:block">Everyone planning this trip together.</p>
          </div>
          {isOwner && (
            <button
              onClick={() => setShowInviteForm(true)}
              className="inline-flex h-10 items-center gap-2 bg-signal text-white px-4 rounded-full text-sm font-semibold md:px-5 hover:bg-signal-hover shadow-sm transition-colors flex-shrink-0"
            >
              <UserPlus className="w-4 h-4 text-white" />
              <span><span className="md:hidden">Invite</span><span className="hidden md:inline">Invite people</span></span>
            </button>
          )}
        </div>
      </div>

      {/* Invite Form */}
      {isOwner && (
        <Modal
          open={showInviteForm}
          onClose={() => { if (!inviteMutation.isPending) setShowInviteForm(false); }}
          title="Invite someone"
          description="They get an email with a link to join this trip."
        >
          <form onSubmit={handleInvite} className="space-y-4">
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-neutral-500 mb-2">
                  Name
                </label>
                <input
                  type="text"
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Jane Doe"
                  className="corporate-input"
                  disabled={inviteMutation.isPending}
                />
              </div>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-neutral-500 mb-2">
                  Email
                </label>
                <input
                  type="email"
                  id="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="participant@example.com"
                  className="corporate-input"
                  disabled={inviteMutation.isPending}
                />
              </div>
            </div>
            <div className="flex flex-row-reverse gap-3 pt-2 sm:flex-row">
              <button
                type="submit"
                disabled={inviteMutation.isPending}
                className="h-12 flex-1 rounded-full bg-signal px-5 text-sm font-medium text-white transition-colors hover:bg-signal-hover disabled:opacity-50 sm:h-11 sm:flex-none"
              >
                {inviteMutation.isPending ? 'Sending…' : 'Send invite'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowInviteForm(false);
                  setEmail('');
                  setName('');
                }}
                className="h-12 flex-1 rounded-full border border-line bg-white px-5 text-sm text-neutral-700 transition-colors hover:bg-fog sm:h-11 sm:flex-none"
              >
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Participants List */}
      <div className="overflow-hidden surface">
        <div className="px-6 py-4 border-b border-neutral-100">
          <h3 className="text-base font-medium text-neutral-950">
            {participants?.length || 0} {participants?.length === 1 ? 'person' : 'people'}
          </h3>
        </div>
        <div className="divide-y divide-neutral-100">
          {participants && participants.length > 0 ? (
            participants.map((participant) => (
              <div
                key={participant.id}
                className="px-6 py-4 flex items-center justify-between hover:bg-white/50 transition-colors"
              >
                <div className="flex items-center space-x-4 flex-1">
                  <div className="flex-shrink-0">
                    <div className="w-10 h-10 bg-signal rounded-full flex items-center justify-center">
                      <span className="text-white font-semibold text-sm">
                        {(participant.name || participant.email).charAt(0).toUpperCase()}
                      </span>
                    </div>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-neutral-900">
                      {participant.name || participant.email}
                      {participant.email.toLowerCase() === currentUserEmail.toLowerCase() && <span className="font-normal text-neutral-500"> (you)</span>}
                    </p>
                    {participant.name && <p className="text-xs text-neutral-500">{participant.email}</p>}
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex items-center gap-1">
                        {getRoleIcon(participant.role)}
                        <span className="text-xs text-neutral-500 capitalize">{participant.role}</span>
                      </div>
                      {participant.role !== 'owner' && getStatusBadge(participant.status)}
                    </div>
                  </div>
                </div>
                {isOwner && canRemoveParticipant(participant.id, participant.role) && (
                  <button
                    onClick={() => handleRemove(participant.id, participant.email)}
                    disabled={removeMutation.isPending}
                    className="p-2 text-red-600 hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-50"
                    title="Remove from trip"
                    aria-label={`Remove ${participant.name || participant.email} from the trip`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))
          ) : (
            <div className="px-6 py-12 text-center">
              <Mail className="w-12 h-12 text-neutral-600 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-neutral-900 mb-2">No participants yet</h3>
              <p className="text-neutral-500 mb-4">Start inviting people to collaborate on this trip.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
