'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueries } from '@tanstack/react-query';
import { tripService, Trip } from '@/lib/trip-service';
import { participantService, Participant } from '@/lib/participant-service';
import { logger } from '@/lib/logger';
import { Users as UsersIcon, UserPlus, MapPin, Search, ArrowRight, Crown, Shield, User } from 'lucide-react';

const roleBadge: Record<string, string> = {
  owner: 'bg-amber-50 text-amber-800 border border-amber-100',
  admin: 'bg-sky-50 text-sky-700 border border-sky-100',
  member: 'bg-neutral-100 text-neutral-700 border border-neutral-200',
};

const statusBadge: Record<string, string> = {
  accepted: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
  pending: 'bg-amber-50 text-amber-800 border border-amber-100',
  invited: 'bg-amber-50 text-amber-800 border border-amber-100',
  declined: 'bg-red-50 text-red-700 border border-red-100',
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
          <h1 className="text-3xl font-semibold text-neutral-950">Participants</h1>
          <p className="text-neutral-500 text-sm mt-1">All travelers across your trips</p>
        </div>
        <Link
          href="/trips"
          className="inline-flex items-center gap-2 bg-neutral-950 text-fog px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-800 transition-all shadow-sm"
        >
          <UserPlus className="w-4 h-4" />
          Invite via Trip
        </Link>
      </div>

      {/* Search */}
      <div className="bg-fog rounded-2xl p-4 border border-neutral-200 shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 w-4 h-4" />
          <input
            type="text"
            placeholder="Search by name, email, or trip…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white/80 border border-neutral-200 rounded-xl text-sm text-neutral-950 placeholder-neutral-400 focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-colors"
          />
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-4">
          {[...Array(2)].map((_, i) => (
            <div key={i} className="bg-fog border border-neutral-200 rounded-2xl p-6 animate-pulse space-y-3">
              <div className="h-4 bg-neutral-200 rounded w-1/4" />
              <div className="h-3 bg-neutral-200 rounded w-1/2" />
              <div className="h-3 bg-neutral-200 rounded w-1/3" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-fog border border-neutral-200 rounded-2xl p-16 text-center shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
          <div className="w-16 h-16 bg-neutral-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <UsersIcon className="w-8 h-8 text-neutral-500" />
          </div>
          <h3 className="text-lg font-semibold text-neutral-950 mb-2">No participants yet</h3>
          <p className="text-neutral-500 text-sm mb-6">
            {search ? 'No matches found.' : 'Invite friends and family to collaborate on your trips.'}
          </p>
          {!search && (
            <Link
              href="/trips"
              className="inline-flex items-center gap-2 bg-neutral-950 text-fog px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-800 transition-all"
            >
              View Trips <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {filtered.map(({ trip, participants }) => (
            <div key={trip.id} className="bg-fog border border-neutral-200 rounded-2xl overflow-hidden shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
              {/* Trip header */}
              <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-neutral-100 rounded-lg flex items-center justify-center">
                    <MapPin className="w-4 h-4 text-neutral-500" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-neutral-950">{trip.name}</p>
                    <p className="text-xs text-neutral-500">{trip.destinations?.[0] ?? ''}</p>
                  </div>
                </div>
                <Link
                  href={`/trips/${trip.id}/participants`}
                  className="text-xs text-neutral-500 hover:text-neutral-950 flex items-center gap-1 transition-colors"
                >
                  Manage <ArrowRight className="w-3 h-3" />
                </Link>
              </div>

              {/* Participants list */}
              <div className="divide-y divide-neutral-200">
                {participants.map((p) => {
                  const initials = p.name
                    .split(' ')
                    .map((n) => n[0] ?? '')
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                  return (
                    <div key={p.id} className="flex items-center justify-between px-5 py-3.5 hover:bg-white/70 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-neutral-950 flex items-center justify-center text-xs font-medium text-fog">
                          {initials}
                        </div>
                        <div>
                          <p className="text-sm text-neutral-950">{p.name}</p>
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
        <p className="text-xs text-neutral-500 text-center">
          {totalParticipants} participant{totalParticipants === 1 ? '' : 's'} across {groups.length} trip{groups.length === 1 ? '' : 's'}
        </p>
      )}
    </div>
  );
}
