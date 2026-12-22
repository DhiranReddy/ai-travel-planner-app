'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import {
  Trophy,
  Vote,
  Plus,
  Loader2,
  Sparkles,
  Crown,
  Calendar,
  MapPin,
  Activity,
  RotateCcw,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { tripService } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { groupVotingService, type GroupVotePoll, type VoteCategory } from '@/lib/group-voting-service';
import { parseTimestamp } from '@/lib/utils';
import { useConfirm } from '@/components/ui/confirm-dialog';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

interface ApiError {
  response?: { data?: { detail?: string } };
  message?: string;
}

const CATEGORY_META: Record<VoteCategory, { label: string; icon: LucideIcon; hint: string }> = {
  destination: {
    label: 'Destination',
    icon: MapPin,
    hint: 'Vote on where the group should go.',
  },
  activity: {
    label: 'Activity',
    icon: Activity,
    hint: 'Vote on what the group should do.',
  },
  date: {
    label: 'Date',
    icon: Calendar,
    hint: 'Vote on preferred dates or schedule windows.',
  },
};

const CATEGORY_ORDER: VoteCategory[] = ['destination', 'activity', 'date'];

const OPTION_EXAMPLES: Record<VoteCategory, string> = {
  destination: 'Old Town\nBeach district\nMountain village',
  activity: 'Food tour\nSnorkelling\nMuseum day',
  date: 'First weekend\nSecond weekend',
};

const parseOptionsInput = (input: string): string[] => {
  return input
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
};

const getMaxVotes = (poll: GroupVotePoll): number => {
  if (!poll.options.length) return 0;
  return Math.max(...poll.options.map((option) => option.vote_count));
};

export default function TripVotingPage() {
  const params = useParams();
  const tripId = params.id as string;
  const queryClient = useQueryClient();

  const [category, setCategory] = useState<VoteCategory>('destination');
  const [title, setTitle] = useState('');
  const [optionsInput, setOptionsInput] = useState('');

  const { data: trip, isLoading: tripLoading } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  const { data: polls = [], isLoading: pollsLoading } = useQuery({
    queryKey: ['group-votes', tripId],
    queryFn: () => groupVotingService.getTripPolls(tripId),
    enabled: !!tripId,
  });

  const storedUser = authService.getStoredUser();
  const isOwner = !!trip && storedUser?.email?.toLowerCase() === trip.owner_email?.toLowerCase();

  const latestWinners = useMemo(() => {
    const winners: Partial<Record<VoteCategory, GroupVotePoll>> = {};

    for (const poll of polls) {
      if (poll.is_closed && poll.winner_label && !winners[poll.category]) {
        winners[poll.category] = poll;
      }
    }

    return winners;
  }, [polls]);

  const createPollMutation = useMutation({
    mutationFn: () =>
      groupVotingService.createPoll(tripId, {
        category,
        title: title.trim() || undefined,
        options: parseOptionsInput(optionsInput),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['group-votes', tripId] });
      toast.success('Poll created');
      setTitle('');
    },
    onError: (error: ApiError) => {
      toast.error(error?.response?.data?.detail || 'Failed to create poll');
    },
  });

  const castVoteMutation = useMutation({
    mutationFn: ({ pollId, optionId }: { pollId: string; optionId: string }) =>
      groupVotingService.castVote(pollId, optionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['group-votes', tripId] });
      toast.success('Vote recorded');
    },
    onError: (error: ApiError) => {
      toast.error(error?.response?.data?.detail || 'Failed to cast vote');
    },
  });

  const autoPickPollMutation = useMutation({
    mutationFn: (pollId: string) => groupVotingService.autoPickWinner(pollId),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['group-votes', tripId] });
      toast.success(`Winner: ${result.winner_label}`);
    },
    onError: (error: ApiError) => {
      toast.error(error?.response?.data?.detail || 'Failed to auto-pick winner');
    },
  });

  const askConfirm = useConfirm();
  const reopenMutation = useMutation({
    mutationFn: (pollId: string) => groupVotingService.reopenPoll(pollId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['group-votes', tripId] });
      toast.success('Poll reopened');
    },
    onError: (error: ApiError) => toast.error(error?.response?.data?.detail || "Couldn't reopen the poll"),
  });
  const deleteMutation = useMutation({
    mutationFn: (pollId: string) => groupVotingService.deletePoll(pollId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['group-votes', tripId] });
      toast.success('Poll deleted');
    },
    onError: (error: ApiError) => toast.error(error?.response?.data?.detail || "Couldn't delete the poll"),
  });
  const deletePoll = async (poll: GroupVotePoll) => {
    const ok = await askConfirm({
      title: 'Delete this poll?',
      description: `“${poll.title}” and its ${plural(poll.total_votes, 'vote')} will be removed. This can't be undone.`,
      confirmLabel: 'Delete poll',
      destructive: true,
    });
    if (ok) deleteMutation.mutate(poll.id);
  };

  const autoPickTripMutation = useMutation({
    mutationFn: () => groupVotingService.autoPickTripWinners(tripId),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['group-votes', tripId] });
      const skipped = result.skipped ?? 0;
      if (!result.processed_polls && skipped) toast.info(`No winners yet: ${plural(skipped, 'open poll')} ${skipped === 1 ? 'has' : 'have'} no votes or a tie.`);
      else toast.success(`Picked ${plural(result.processed_polls, 'winner')}${skipped ? `. ${plural(skipped, 'poll')} left open (no votes or a tie).` : ''}`);
    },
    onError: (error: ApiError) => {
      toast.error(error?.response?.data?.detail || 'Failed to auto-pick winners');
    },
  });


  const handleCreatePoll = () => {
    const options = parseOptionsInput(optionsInput);
    if (options.length < 2) {
      toast.error('Add at least 2 options');
      return;
    }
    createPollMutation.mutate();
  };

  if (tripLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-neutral-500" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-medium text-neutral-950">Voting</h2>
          <p className="mt-2 text-sm text-neutral-500">
            Let participants vote on destinations, activities, and dates, then pick the winners.
          </p>
        </div>

        {isOwner && (
          <button
            onClick={() => autoPickTripMutation.mutate()}
            disabled={autoPickTripMutation.isPending || !polls.some((poll) => !poll.is_closed && poll.total_votes > 0)}
            title={polls.some((poll) => !poll.is_closed && poll.total_votes > 0) ? undefined : 'No open poll has votes yet'}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-neutral-200 px-4 py-2 text-sm text-neutral-900 transition-colors hover:bg-white disabled:opacity-60"
          >
            {autoPickTripMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Pick all winners
          </button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {CATEGORY_ORDER.map((voteCategory) => {
          const winner = latestWinners[voteCategory];
          const Icon = CATEGORY_META[voteCategory].icon;
          return (
            <div key={voteCategory} className="rounded-3xl border border-line bg-white p-5">
              <div className="flex items-center gap-2 text-sm font-medium text-neutral-900">
                <Icon className="h-4 w-4 text-neutral-500" />
                {CATEGORY_META[voteCategory].label}
              </div>
              <p className="mt-2 text-xs text-neutral-500">{CATEGORY_META[voteCategory].hint}</p>
              {winner ? (
                <div className="mt-4 rounded-xl border border-mint/30 bg-mint-soft p-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-signal">
                    <Trophy className="h-3.5 w-3.5" />
                    Winner
                  </div>
                  <p className="mt-1 text-sm text-neutral-900">{winner.winner_label}</p>
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-neutral-100 bg-fog/40 p-3 text-xs text-neutral-500">
                  No winner picked yet.
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-3xl border border-line bg-white p-6">
        <h2 className="text-lg font-semibold text-neutral-900">Create poll</h2>
        <p className="mt-1 text-sm text-neutral-500">Create a poll for destination, activity, or date decisions.</p>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {CATEGORY_ORDER.map((voteCategory) => {
            const Icon = CATEGORY_META[voteCategory].icon;
            const active = category === voteCategory;
            return (
              <button
                key={voteCategory}
                onClick={() => setCategory(voteCategory)}
                aria-pressed={active}
                className={`rounded-xl border px-4 py-3 text-left transition-colors ${
                  active
                    ? 'border-ink bg-signal/8 text-neutral-900 ring-1 ring-signal/20'
                    : 'border-neutral-100 bg-fog text-neutral-500 hover:border-neutral-300 hover:text-neutral-900'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Icon className="h-4 w-4" />
                  {CATEGORY_META[voteCategory].label}
                </div>
                <p className="mt-1 text-xs text-neutral-500">{active ? 'Selected' : 'Choose'}</p>
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid items-start gap-4 md:grid-cols-2">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Poll title (optional)"
            className="w-full rounded-xl border border-neutral-100 bg-fog px-4 py-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-signal/30"
          />
          <textarea
            value={optionsInput}
            onChange={(event) => setOptionsInput(event.target.value)}
            rows={5}
            placeholder={`One option per line, e.g.\n${OPTION_EXAMPLES[category]}`}
            className="w-full rounded-xl border border-neutral-100 bg-fog px-4 py-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-signal/30"
          />
        </div>

        <button
          onClick={handleCreatePoll}
          disabled={createPollMutation.isPending}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-signal px-5 py-2.5 text-sm font-semibold text-white hover:bg-signal-hover shadow-sm transition-colors disabled:opacity-60"
        >
          {createPollMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Create poll
        </button>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-neutral-900">Active and past polls</h2>

        {pollsLoading ? (
          <div className="rounded-3xl border border-line bg-white p-8 flex items-center justify-center gap-3 text-neutral-500">
            <Loader2 className="h-5 w-5 animate-spin text-ink" />
            <span className="text-sm">Loading polls…</span>
          </div>
        ) : polls.length === 0 ? (
          <div className="rounded-3xl border border-line bg-white p-6 text-sm text-neutral-500">
            No polls yet. Create one above to start collecting votes.
          </div>
        ) : (
          polls.map((poll) => {
            const maxVotes = getMaxVotes(poll);
            const CategoryIcon = CATEGORY_META[poll.category].icon;

            return (
              <div key={poll.id} className="rounded-3xl border border-line bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-neutral-500">
                      <CategoryIcon className="h-3.5 w-3.5" />
                      {CATEGORY_META[poll.category].label}
                      {poll.is_closed ? (
                        <span className="rounded-full border border-line bg-fog px-2 py-0.5 font-medium text-neutral-600">Closed</span>
                      ) : (
                        <span className="rounded-full border border-mint/30 bg-mint-soft px-2 py-0.5 text-signal font-medium">Open</span>
                      )}
                    </div>
                    <h3 className="mt-2 text-lg font-medium text-neutral-900">{poll.title}</h3>
                    <p className="mt-1 text-xs text-neutral-500">
                      {plural(poll.total_votes, 'vote')} · Created {formatDistanceToNow(parseTimestamp(poll.created_at), { addSuffix: true })}
                    </p>
                  </div>

                  {isOwner && (
                    <div className="flex flex-wrap items-center gap-2">
                      {poll.is_closed ? (
                        <button
                          onClick={() => reopenMutation.mutate(poll.id)}
                          disabled={reopenMutation.isPending}
                          className="inline-flex items-center gap-2 rounded-full border border-neutral-200 px-4 py-2 text-xs text-neutral-900 transition-colors hover:bg-fog disabled:opacity-60"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Reopen
                        </button>
                      ) : (
                        <button
                          onClick={() => autoPickPollMutation.mutate(poll.id)}
                          disabled={autoPickPollMutation.isPending || poll.total_votes === 0}
                          title={poll.total_votes === 0 ? 'Needs at least one vote' : undefined}
                          className="inline-flex items-center gap-2 rounded-full border border-neutral-200 px-4 py-2 text-xs text-neutral-900 transition-colors hover:bg-fog disabled:opacity-60"
                        >
                          {autoPickPollMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Crown className="h-3.5 w-3.5" />}
                          Pick winner
                        </button>
                      )}
                      <button
                        onClick={() => deletePoll(poll)}
                        aria-label={`Delete poll ${poll.title}`}
                        className="grid h-8 w-8 place-items-center rounded-full text-neutral-500 transition-colors hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {poll.winner_label && (
                  <div className="mt-4 rounded-xl border border-mint/30 bg-mint-soft p-3 text-sm text-signal">
                    <span className="inline-flex items-center gap-2 font-medium">
                      <Trophy className="h-4 w-4" />
                      Winner: {poll.winner_label}
                    </span>
                  </div>
                )}

                <div className="mt-5 space-y-3">
                  {poll.options.map((option) => {
                    const percent = maxVotes > 0 ? (option.vote_count / maxVotes) * 100 : 0;
                    const isUserVote = poll.user_vote_option_id === option.option_id;

                    return (
                      <div key={option.option_id} className="rounded-xl border border-neutral-100 bg-fog/50 p-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm text-neutral-900">{option.label}</p>
                            <p className="mt-0.5 text-xs text-neutral-500">{plural(option.vote_count, 'vote')}</p>
                          </div>

                          {!poll.is_closed && (
                            <button
                              onClick={() => castVoteMutation.mutate({ pollId: poll.id, optionId: option.option_id })}
                              disabled={castVoteMutation.isPending}
                              aria-pressed={isUserVote}
                              aria-label={`Vote for ${option.label}`}
                              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition-colors ${
                                isUserVote
                                  ? 'border-signal bg-signal text-white'
                                  : 'border-neutral-200 text-neutral-700 hover:bg-white'
                              }`}
                            >
                              <Vote className="h-3 w-3" />
                              {isUserVote ? 'Voted' : 'Vote'}
                            </button>
                          )}
                        </div>

                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
                          <div className="h-full rounded-full bg-signal transition-all duration-300" style={{ width: `${percent}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
