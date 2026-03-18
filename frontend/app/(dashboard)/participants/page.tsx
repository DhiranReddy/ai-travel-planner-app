'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueries } from '@tanstack/react-query';
import { tripService, Trip } from '@/lib/trip-service';
import { participantService, Participant } from '@/lib/participant-service';
import { logger } from '@/lib/logger';
import { Users as UsersIcon, UserPlus, MapPin, Search, ArrowRight, Crown, Shield, User } from 'lucide-react';

const roleBadge: Record<string, string> = {
  owner: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  admin: 'bg-blue-500/10 text-blue-400 border border-blue-500/20',
  member: 'bg-neutral-700 text-neutral-400 border border-neutral-600',
};

const statusBadge: Record<string, string> = {
  accepted: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  pending: 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20',
  invited: 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20',
  declined: 'bg-red-500/10 text-red-400 border border-red-500/20',
};

const statusLabel = (status: string): string => {
  if (status === 'invited') return 'pending';
  return status;
};

const roleIcon: Record<string, React.ReactNode> = {
  owner: <Crown className="w-3 h-3" />,
  admin: <Shield className="w-3 h-3" />,
  member: <User className="w-3 h-3" />,
};

export default function ParticipantsPage() {
  const [search, setSearch] = useState('');

  useEffect(() => {
    logger.componentMount('ParticipantsPage');
    return () => logger.componentUnmount('ParticipantsPage');
  }, []);

  const { data: trips = [], isLoading: tripsLoading } = useQuery({
    queryKey: ['trips'],
    queryFn: () => tripService.getTrips(),
  });

  const participantQueries = useQueries({
    queries: trips.map((trip) => ({
      queryKey: ['participants', trip.id],
      queryFn: () => participantService.getTripParticipants(trip.id),
      enabled: trips.length > 0,
    })),
  });

  const isLoading = tripsLoading || participantQueries.some((q) => q.isLoading);

  // Current user — exclude them from all participant lists
  const currentUserEmail: string = (() => {
    try { return JSON.parse(localStorage.getItem('user') || '{}').email ?? ''; } catch { return ''; }
  })();

  // Build grouped list: { trip, participants[] } — only trips with participants
  const groups: { trip: Trip; participants: Participant[] }[] = trips
    .map((trip, i) => ({
      trip,
      participants: (participantQueries[i]?.data ?? []).filter(
        (p) => p.email.toLowerCase() !== currentUserEmail.toLowerCase()
      ),
    }))
    .filter((g) => g.participants.length > 0);

  // Apply search filter across all groups
  const filtered = groups
    .map((g) => ({
      ...g,
      participants: g.participants.filter(
        (p) =>
          p.name.toLowerCase().includes(search.toLowerCase()) ||
          p.email.toLowerCase().includes(search.toLowerCase()) ||
          g.trip.name.toLowerCase().includes(search.toLowerCase())
      ),
    }))
    .filter((g) => g.participants.length > 0);

  const totalParticipants = groups.reduce((sum, g) => sum + g.participants.length, 0);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-white">Participants</h1>
          <p className="text-neutral-500 text-sm mt-1">All travelers across your trips</p>
        </div>
        <Link
          href="/trips"
          className="inline-flex items-center gap-2 bg-white text-black px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-200 transition-all"
        >
          <UserPlus className="w-4 h-4" />
          Invite via Trip
        </Link>
      </div>

      {/* Search */}
      <div className="bg-neutral-900 rounded-2xl p-4 border border-neutral-800">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-600 w-4 h-4" />
          <input
            type="text"
            placeholder="Search by name, email, or trip…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-neutral-800 border border-neutral-700 rounded-xl text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-neutral-500 transition-colors"
          />
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-4">
          {[...Array(2)].map((_, i) => (
            <div key={i} className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 animate-pulse space-y-3">
              <div className="h-4 bg-neutral-800 rounded w-1/4" />
              <div className="h-3 bg-neutral-800 rounded w-1/2" />
              <div className="h-3 bg-neutral-800 rounded w-1/3" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-16 text-center">
          <div className="w-16 h-16 bg-neutral-800 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <UsersIcon className="w-8 h-8 text-neutral-600" />
          </div>
          <h3 className="text-lg font-medium text-white mb-2">No participants yet</h3>
          <p className="text-neutral-500 text-sm mb-6">
            {search ? 'No matches found.' : 'Invite friends and family to collaborate on your trips.'}
          </p>
          {!search && (
            <Link
              href="/trips"
              className="inline-flex items-center gap-2 bg-white text-black px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-200 transition-all"
            >
              View Trips <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {filtered.map(({ trip, participants }) => (
            <div key={trip.id} className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
              {/* Trip header */}
              <div className="px-5 py-4 border-b border-neutral-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-neutral-800 rounded-lg flex items-center justify-center">
                    <MapPin className="w-4 h-4 text-neutral-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">{trip.name}</p>
                    <p className="text-xs text-neutral-500">{trip.destinations?.[0] ?? ''}</p>
                  </div>
                </div>
                <Link
                  href={`/trips/${trip.id}/participants`}
                  className="text-xs text-neutral-500 hover:text-white flex items-center gap-1 transition-colors"
                >
                  Manage <ArrowRight className="w-3 h-3" />
                </Link>
              </div>

              {/* Participants list */}
              <div className="divide-y divide-neutral-800">
                {participants.map((p) => {
                  const initials = p.name
                    .split(' ')
                    .map((n) => n[0] ?? '')
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                  return (
                    <div key={p.id} className="flex items-center justify-between px-5 py-3.5 hover:bg-neutral-800/40 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-neutral-700 flex items-center justify-center text-xs font-medium text-white">
                          {initials}
                        </div>
                        <div>
                          <p className="text-sm text-white">{p.name}</p>
                          <p className="text-xs text-neutral-500">{p.email}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full ${roleBadge[p.role] ?? roleBadge.member}`}>
                          {roleIcon[p.role]} {p.role}
                        </span>
                        <span className={`text-xs px-2.5 py-1 rounded-full ${statusBadge[p.status] ?? statusBadge.invited}`}>
                          {statusLabel(p.status)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Summary */}
      {!isLoading && totalParticipants > 0 && (
        <p className="text-xs text-neutral-600 text-center">
          {totalParticipants} participant{totalParticipants === 1 ? '' : 's'} across {groups.length} trip{groups.length === 1 ? '' : 's'}
        </p>
      )}
    </div>
  );
}
