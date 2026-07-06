'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { participantService, type ParticipantCreate } from '@/lib/participant-service';
import { invitationService, type InvitationCreate } from '@/lib/invitation-service';
import { tripService } from '@/lib/trip-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { ArrowLeft, UserPlus, Mail, Trash2, Shield, User, Crown } from 'lucide-react';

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

  // Exclude the current user from the visible participants list
  const currentUserEmail: string = (() => {
    try { return JSON.parse(localStorage.getItem('user') || '{}').email ?? ''; } catch { return ''; }
  })();
  const participants = rawParticipants?.filter(
    (p) => p.email.toLowerCase() !== currentUserEmail.toLowerCase()
  );

  // Only owners can invite or remove participants
  const isOwner = !!trip && trip.owner_email?.toLowerCase() === currentUserEmail.toLowerCase();

  const inviteMutation = useMutation({
    mutationFn: (data: InvitationCreate) => invitationService.createInvitation(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['participants', tripId] });
      toast.success('Invitation sent successfully');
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
      toast.success('Participant removed successfully');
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
      toast.error('Please enter an email address');
      return;
    }
    if (!name.trim()) {
      toast.error('Please enter the participant\'s name');
      return;
    }
    logger.userAction('Invite participant', 'Invite form submit', { component: 'TripParticipantsPage', email });
    inviteMutation.mutate({ trip_id: tripId, email, name: name.trim(), role: 'member' });
  };

  const handleRemove = (participantId: string, participantEmail: string) => {
    if (confirm(`Remove ${participantEmail} from this trip?`)) {
      logger.userAction('Remove participant', 'Remove button', { component: 'TripParticipantsPage', participantId });
      removeMutation.mutate(participantId);
    }
  };

  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'owner':
        return <Crown className="w-4 h-4 text-yellow-400" />;
      case 'admin':
        return <Shield className="w-4 h-4 text-blue-400" />;
      default:
        return <User className="w-4 h-4 text-slate-400" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      accepted: 'bg-green-500/20 text-green-400 border border-green-500/30',
      pending: 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
      invited: 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
      declined: 'bg-red-500/20 text-red-400 border border-red-500/30',
    };
    const label = status === 'invited' ? 'pending' : status;
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-medium ${styles[status as keyof typeof styles] || 'bg-slate-500/20 text-slate-400 border border-slate-500/30'}`}>
        {label}
      </span>
    );
  };

  const canRemoveParticipant = (participantId: string, role: string) => {
    const isRealParticipantId = /^[a-fA-F0-9]{24}$/.test(participantId);
    return role !== 'owner' && isRealParticipantId;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <Link
          href={`/trips/${tripId}`}
          className="inline-flex items-center text-slate-400 hover:text-neutral-900 mb-4 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Trip
        </Link>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">Participants</h1>
            <p className="text-slate-400 mt-1">{trip?.name}</p>
          </div>
          {isOwner && (
            <button
              onClick={() => setShowInviteForm(!showInviteForm)}
              className="inline-flex items-center relative group"
            >
              <div className="absolute -inset-0.5 bg-gradient-to-r from-blue-600 via-purple-600 to-cyan-600 rounded-lg blur opacity-75 group-hover:opacity-100 transition duration-200"></div>
              <div className="relative px-4 py-2 bg-slate-900 rounded-lg flex items-center">
                <UserPlus className="w-4 h-4 mr-2 text-neutral-900" />
                <span className="text-neutral-900 font-medium">Invite Participant</span>
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Invite Form */}
      {isOwner && showInviteForm && (
        <div className="bg-white border border-neutral-100 rounded-2xl p-6 mb-6 animate-fade-in">
          <h2 className="text-xl font-semibold text-neutral-900 mb-4">Send Invitation</h2>
          <form onSubmit={handleInvite} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-neutral-500 mb-2">
                  Full Name
                </label>
                <input
                  type="text"
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Jane Doe"
                  className="w-full px-4 py-2.5 bg-white border border-neutral-200 rounded-xl text-neutral-900 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-neutral-500 transition-colors"
                  disabled={inviteMutation.isPending}
                />
              </div>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-neutral-500 mb-2">
                  Email Address
                </label>
                <input
                  type="email"
                  id="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="participant@example.com"
                  className="w-full px-4 py-2.5 bg-white border border-neutral-200 rounded-xl text-neutral-900 text-sm placeholder:text-neutral-600 focus:outline-none focus:border-neutral-500 transition-colors"
                  disabled={inviteMutation.isPending}
                />
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={inviteMutation.isPending}
                className="px-5 py-2.5 bg-white text-neutral-900 border border-neutral-200 text-sm font-medium rounded-xl hover:bg-neutral-200 transition-colors disabled:opacity-50"
              >
                {inviteMutation.isPending ? 'Sending...' : 'Send Invitation'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowInviteForm(false);
                  setEmail('');
                  setName('');
                }}
                className="px-5 py-2.5 bg-white text-neutral-600 text-sm rounded-xl hover:bg-neutral-100 border border-neutral-200 transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Participants List */}
      <div className="bg-white border border-neutral-100 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-100">
          <h2 className="text-lg font-semibold text-neutral-900">
            {participants?.length || 0} Participant{participants?.length !== 1 ? 's' : ''}
          </h2>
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
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center shadow-lg">
                      <span className="text-neutral-900 font-semibold text-sm">
                        {participant.email.charAt(0).toUpperCase()}
                      </span>
                    </div>
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-neutral-900">{participant.email}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex items-center gap-1">
                        {getRoleIcon(participant.role)}
                        <span className="text-xs text-neutral-500 capitalize">{participant.role}</span>
                      </div>
                      {getStatusBadge(participant.status)}
                    </div>
                  </div>
                </div>
                {isOwner && canRemoveParticipant(participant.id, participant.role) && (
                  <button
                    onClick={() => handleRemove(participant.id, participant.email)}
                    disabled={removeMutation.isPending}
                    className="p-2 text-red-400 hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-50"
                    title="Remove participant"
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
