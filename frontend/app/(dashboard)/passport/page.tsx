'use client';

import { useState, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { passportService } from '@/lib/passport-service';
import { tripService } from '@/lib/trip-service';
import Link from 'next/link';
import PassportCard from '@/components/PassportCard';
import { HometownBadge } from '@/components/HometownPanel';
import { toast } from 'sonner';
import { Plus, Stamp, MapPin, Camera, Download, Share2, Trash2, Globe2, Compass, Plane, ShieldCheck, CalendarDays } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { format } from 'date-fns';
import AuthenticatedImage from '@/components/AuthenticatedImage';
import type { Trip } from '@/lib/trip-service';
import { PHOTO_ACCEPT, canAddTripPhotos, photosOpenOn } from '@/lib/image-files';
import { PassportSkeleton } from '@/components/LoadingSkeleton';

const TripLocationsMap = dynamic(() => import('@/components/TripLocationsMap'), {
  ssr: false,
  loading: () => <div className="h-[340px] animate-pulse rounded-3xl bg-fog" />,
});

function formatDay(value?: string, pattern = 'd MMM yyyy') {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : format(date, pattern);
}

function errorDetail(error: unknown, fallback: string) {
  const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof detail === 'string' ? detail : fallback;
}

export default function PassportPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const passportCardRef = useRef<HTMLDivElement>(null);

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const confirm = useConfirm();

  const { data: cardData, isLoading: cardLoading } = useQuery({
    queryKey: ['passport-card'],
    queryFn: () => passportService.getPassportCard(),
  });

  const { data: allStamps } = useQuery({
    queryKey: ['passport-stamps'],
    queryFn: () => passportService.getStamps(undefined, 1, 50),
  });

  const { data: trips } = useQuery({
    queryKey: ['trips'],
    queryFn: () => tripService.getTrips(),
  });

  const uploadMutation = useMutation({
    mutationFn: ({ tripId, file }: { tripId: string; file: File }) =>
      passportService.uploadStamp(tripId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['passport-card'] });
      queryClient.invalidateQueries({ queryKey: ['passport-stamps'] });
      toast.success('Stamp added to your passport');
      setUploadModalOpen(false);
      setBookOpen(true);
    },
    onError: (error: unknown) => {
      toast.error(errorDetail(error, 'Could not add the stamp. Try another photo.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => passportService.deleteStamp(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['passport-card'] });
      queryClient.invalidateQueries({ queryKey: ['passport-stamps'] });
      toast.success('Stamp removed');
    },
    onError: () => toast.error('Could not remove the stamp. Try again.'),
  });

  const openUpload = (tripId = '') => {
    setSelectedTripId(tripId);
    setUploadModalOpen(true);
  };

  const removeStamp = async (id: string, place: string) => {
    const ok = await confirm({
      title: `Remove the ${place} stamp?`,
      description: 'The stamp and its photo leave your passport. Your trip stays as it is.',
      confirmLabel: 'Remove stamp',
      destructive: true,
    });
    if (ok) deleteMutation.mutate(id);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // lets the same photo be picked again after an error
    if (!file || !selectedTripId) return;
    uploadMutation.mutate({ tripId: selectedTripId, file });
  };

  const handleDownloadCard = async () => {
    if (!passportCardRef.current) return;
    try {
      // Export the open spread: open the booklet and let its entrance finish first.
      if (!bookOpen) {
        setBookOpen(true);
        await new Promise((resolve) => setTimeout(resolve, 950));
      }
      if (!passportCardRef.current) return;
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(passportCardRef.current, {
        scale: 3, // the card is drawn smaller on phones; keep the saved image sharp
        backgroundColor: null,
        useCORS: true,
      });
      const link = document.createElement('a');
      link.download = 'wandrai-passport.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast.success('Passport saved as an image');
    } catch {
      toast.error('Could not save the image. Try again.');
    }
  };

  // Publishing happens only after the person confirms in the dialog, which then shows the URL.
  const handleShare = async () => {
    try {
      const { share_token } = await passportService.createShareLink();
      setShareToken(share_token);
    } catch {
      toast.error('Could not create the public link. Try again.');
    }
  };

  const shareUrl = shareToken && typeof window !== 'undefined' ? `${window.location.origin}/passport/share/${shareToken}` : '';
  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy. Select the link and copy it instead.');
    }
  };

  const handleRevokeShare = async () => {
    try {
      await passportService.revokeShareLink();
      setShareToken(null);
      setShareOpen(false);
      toast.success('Public link turned off');
    } catch {
      toast.error('Could not turn off the link. Try again.');
    }
  };

  const passport = cardData?.passport;
  const stamps = allStamps?.items || [];
  const tripList: Trip[] = trips || [];

  if (cardLoading || !passport) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        {cardLoading ? (
          <div className="w-full self-start"><PassportSkeleton /></div>
        ) : (
          <p className="text-sm text-muted">Your passport could not be loaded. Refresh the page to try again.</p>
        )}
      </div>
    );
  }

  const stampedTripIds = new Set(stamps.map((s) => s.trip_id).filter(Boolean));
  const waitingTrips = [...tripList]
    .filter((t) => !stampedTripIds.has(t.id))
    .sort((a, b) => (a.start_date < b.start_date ? 1 : -1));
  // Same count as the passport summary: home photos and the home country don't count.
  const countries = passport.total_countries;
  const today = new Date().toISOString().slice(0, 10);

  const badges = [
    { id: 'first', title: 'First stamp', detail: 'Add a stamp from any trip', value: stamps.length, goal: 1, icon: Stamp },
    { id: 'countries', title: 'Three countries', detail: 'Stamps from three countries away from home', value: countries, goal: 3, icon: Globe2 },
    { id: 'five', title: 'Five stamps', detail: 'Five places stamped in your passport', value: stamps.length, goal: 5, icon: Compass },
    ...(tripList.length > 0
      ? [{ id: 'every', title: 'Every trip stamped', detail: 'A stamp from each of your trips', value: stampedTripIds.size, goal: tripList.length, icon: Plane }]
      : []),
  ];
  const earned = badges.filter((b) => b.value >= b.goal).length;

  const mapPoints = stamps
    .filter((s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude))
    .map((s) => ({
      name: s.city || s.location_name || 'Stamp',
      kind: 'stamp',
      latitude: s.latitude,
      longitude: s.longitude,
      detail: [s.country, formatDay(s.date_taken)].filter(Boolean).join(', ') || null,
    }));

  // Icon-only on phones so all three header actions fit on one row.
  const actionBtn = 'flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border border-line bg-white px-3 text-sm font-medium text-neutral-700 hover:bg-fog sm:px-4';

  return (
    <div className="mx-auto max-w-7xl space-y-5 md:space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-3 md:gap-4 md:border-b md:border-line md:pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="hidden font-serif text-4xl text-neutral-950 sm:text-5xl md:block">Passport</h1>
          <p className="max-w-2xl text-[15px] leading-6 text-neutral-600 md:mt-2 md:text-sm md:text-neutral-500">
            <span className="sm:hidden">Photos from your trips become stamps, and stamps earn badges.</span>
            <span className="max-sm:hidden">Add a photo you took on a trip and the place it was taken becomes a stamp. Stamps fill your passport and earn badges you can share.</span>
          </p>
          {cardData?.hometown && (
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-neutral-600 sm:mt-3 sm:gap-y-2">
              Home: {cardData.hometown.label}
              {cardData.hometown.verified
                ? <HometownBadge />
                : <Link href="/settings" className="inline-flex min-h-10 items-center font-medium text-signal hover:underline">Verify your hometown</Link>}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {stamps.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setShareOpen(true);
                  // Already public: fetch the existing link to show it (the call is idempotent).
                  if (cardData?.share_enabled && !shareToken) void handleShare();
                }}
                aria-label="Share passport"
                className={actionBtn}
              >
                <Share2 className="h-4 w-4" /> <span className="hidden sm:inline">Share</span>
              </button>
              <button type="button" onClick={handleDownloadCard} aria-label="Save passport as image" className={actionBtn}>
                <Download className="h-4 w-4" /> <span className="hidden sm:inline">Save as image</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => openUpload()}
            className="flex h-11 items-center gap-1.5 rounded-full bg-signal px-5 text-sm font-medium text-white hover:bg-signal-hover"
          >
            <Plus className="h-4 w-4" /> Add stamp
          </button>
        </div>
      </div>

      {/* The booklet */}
      <section aria-label="Your passport" className="landing-sky--soft flex flex-col items-center rounded-[28px] border border-line px-3 py-6 sm:rounded-[32px] sm:px-8 sm:py-14">
        <div ref={passportCardRef} className="flex w-full justify-center">
          <PassportCard
            passport={passport}
            stamps={cardData?.stamps || stamps}
            open={bookOpen}
            onToggle={() => setBookOpen(true)}
          />
        </div>
        <button
          type="button"
          onClick={() => setBookOpen((v) => !v)}
          aria-expanded={bookOpen}
          className="mt-4 h-10 rounded-full border border-line bg-white px-5 sm:mt-6 sm:h-11 text-sm font-medium text-neutral-700 hover:bg-fog"
        >
          {bookOpen ? 'Close passport' : 'Open passport'}
        </button>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 md:gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Stamps and trips waiting for one */}
        <section aria-labelledby="stamps-heading" className="space-y-5">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="stamps-heading" className="font-serif text-2xl text-neutral-950">Stamps</h2>
            <p className="text-sm text-muted">{stamps.length === 1 ? '1 stamp' : `${stamps.length} stamps`}</p>
          </div>

          {stamps.length > 0 && (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {stamps.map((stamp) => {
                const place = stamp.city || stamp.location_name || 'Unknown place';
                const date = formatDay(stamp.date_taken);
                return (
                  <li key={stamp.id} className="group overflow-hidden surface transition-[box-shadow,transform] duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-24px_rgba(11,46,40,0.45)]">
                    <div className="relative aspect-[4/3] overflow-hidden bg-fog">
                      <AuthenticatedImage
                        src={stamp.image_url ?? `/passport/stamps/${stamp.id}/image`}
                        alt={`Photo taken in ${place}`}
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                      {stamp.verified && (
                        <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-signal backdrop-blur">
                          <ShieldCheck className="h-3.5 w-3.5" /> Location verified
                        </span>
                      )}
                    </div>
                    <div className="flex items-start justify-between gap-3 p-4">
                      <div className="min-w-0">
                        <p className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-serif text-lg text-neutral-950">{place}</span>
                          {stamp.is_home && (
                            <span title="Photos from home don’t count as countries or cities visited" className="shrink-0 rounded-full bg-[#fbf6ee] px-2 py-0.5 text-xs font-medium text-brass">Home</span>
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-sm text-muted">{[stamp.country, date].filter(Boolean).join(', ')}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeStamp(stamp.id, place)}
                        aria-label={`Remove the ${place} stamp`}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-neutral-500 hover:bg-red-50 hover:text-red-700 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {waitingTrips.length > 0 ? (
            <div>
              <p className="text-sm text-neutral-700">
                {stamps.length > 0 ? 'Trips without a stamp yet' : 'Your trips are waiting for their first stamps'}
              </p>
              <ul className="surface mt-3 divide-y divide-line overflow-hidden md:grid md:gap-3 md:divide-y-0 md:overflow-visible md:rounded-none md:bg-transparent sm:grid-cols-2">
                {waitingTrips.slice(0, 6).map((trip) => {
                  const upcoming = trip.start_date > today;
                  // No year for the coming months ("Starts 21 Jan"); only a date a year or more away needs one.
                  const soon = (Date.parse(trip.start_date) - Date.parse(today)) / 86_400_000 < 300;
                  const when = formatDay(trip.start_date, soon ? 'd MMM' : 'd MMM yyyy');
                  // Stamps come from photos taken on the trip, so a future trip can't take one yet.
                  const open = canAddTripPhotos(trip.start_date);
                  return (
                    <li key={trip.id}>
                      <button
                        type="button"
                        onClick={() => openUpload(trip.id)}
                        disabled={!open}
                        className="group flex min-h-16 w-full items-center gap-3 bg-white px-4 py-3 text-left active:bg-fog md:gap-4 md:rounded-3xl md:border md:border-dashed md:border-line md:p-4 md:hover:border-signal/50 hover:bg-mint-soft/40 disabled:cursor-default disabled:hover:border-line disabled:hover:bg-white"
                      >
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-dashed border-brass/60 text-brass md:h-12 md:w-12 transition-transform duration-300 ease-out group-hover:rotate-[-8deg]">
                          <Stamp className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-neutral-900">{trip.name}</span>
                          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm text-muted">
                            {upcoming && when
                              ? <><CalendarDays className="h-3.5 w-3.5 shrink-0" /><span className="truncate">Starts {when}</span></>
                              : <><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{trip.destinations.join(', ')}</span></>}
                          </span>
                        </span>
                        <span className={`shrink-0 whitespace-nowrap text-[13px] md:text-sm ${open ? 'font-medium text-signal' : 'text-muted'}`}>
                          {open ? 'Add photo' : `Opens ${format(photosOpenOn(trip.start_date), 'd MMM')}`}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {waitingTrips.length > 6 && <p className="mt-3 text-sm text-muted">And {waitingTrips.length - 6} more. Pick any trip when you add a stamp.</p>}
            </div>
          ) : (
            stamps.length === 0 && (
              <div className="rounded-3xl border border-dashed border-line bg-white px-6 py-12 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-mint-soft text-signal"><Camera className="h-5 w-5" /></span>
                <p className="mt-4 font-serif text-xl text-neutral-950">Stamps come from your trips</p>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted">Plan a trip, then add a photo you took there. The place it was taken becomes your first stamp.</p>
              </div>
            )
          )}
        </section>

        {/* Badges */}
        <aside aria-labelledby="badges-heading" className="surface p-6">
          <div className="flex items-baseline justify-between">
            <h2 id="badges-heading" className="font-serif text-2xl text-neutral-950">Badges</h2>
            <p className="text-sm text-muted">{earned} of {badges.length}</p>
          </div>
          <ul className="mt-5 space-y-4">
            {badges.map((b) => {
              const done = b.value >= b.goal;
              const pct = Math.min(100, Math.round((b.value / b.goal) * 100));
              return (
                <li key={b.id} className="flex items-center gap-4">
                  <span
                    className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${
                      done ? 'bg-forest text-[#e3cfa6] shadow-[inset_0_0_0_3px_#0b2e28,inset_0_0_0_4px_rgb(176_138_82/.6)]' : 'border border-dashed border-neutral-300 text-neutral-400'
                    }`}
                  >
                    <b.icon className="h-5 w-5" strokeWidth={1.6} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center justify-between gap-2 text-sm font-medium text-neutral-900">
                      {b.title}
                      <span className={`shrink-0 text-xs font-normal ${done ? 'text-signal' : 'text-muted'}`}>
                        {done ? 'Earned' : `${Math.min(b.value, b.goal)} of ${b.goal}`}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs leading-5 text-muted">{b.detail}</p>
                    {!done && (
                      <span className="mt-2 block h-1 overflow-hidden rounded-full bg-fog" aria-hidden>
                        <span className="block h-full rounded-full bg-signal/70" style={{ width: `${pct}%` }} />
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>

      {mapPoints.length > 0 && (
        <section aria-labelledby="map-heading" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="map-heading" className="font-serif text-2xl text-neutral-950">Where your stamps were taken</h2>
            <p className="text-sm text-muted">
              {passport.total_countries === 1 ? '1 country' : `${passport.total_countries} countries`}, {passport.total_cities === 1 ? '1 city' : `${passport.total_cities} cities`}
            </p>
          </div>
          <TripLocationsMap locations={mapPoints} heightClass="h-[340px]" legend={false} />
        </section>
      )}

      <Modal
        open={uploadModalOpen}
        onClose={() => { if (!uploadMutation.isPending) setUploadModalOpen(false); }}
        title="Add a stamp"
        description="Choose a photo you took on the trip. Its location becomes the stamp."
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="stamp-trip" className="mb-1.5 block text-sm font-medium text-neutral-700">Which trip is this from?</label>
            <select
              id="stamp-trip"
              value={selectedTripId}
              onChange={(e) => setSelectedTripId(e.target.value)}
              className="corporate-input"
            >
              <option value="">Select a trip</option>
              {tripList.map((trip) => {
                const open = canAddTripPhotos(trip.start_date);
                return (
                  <option key={trip.id} value={trip.id} disabled={!open}>
                    {trip.name}, {trip.destinations.join(', ')}
                    {open ? '' : ` (opens ${format(photosOpenOn(trip.start_date), 'd MMM')})`}
                  </option>
                );
              })}
            </select>
          </div>

          <input ref={fileInputRef} type="file" accept={PHOTO_ACCEPT} className="hidden" onChange={handleFileSelect} />
          <button
            type="button"
            onClick={() => {
              if (!selectedTripId) { toast.error('Select the trip this photo is from first'); return; }
              fileInputRef.current?.click();
            }}
            disabled={uploadMutation.isPending}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line py-6 text-neutral-600 hover:border-signal/60 hover:bg-mint-soft/40 hover:text-signal disabled:opacity-60"
          >
            {uploadMutation.isPending ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-signal" />
                <span className="text-sm font-medium">Reading where the photo was taken…</span>
              </>
            ) : (
              <>
                <Camera className="h-5 w-5" />
                <span className="text-sm font-medium">Choose a photo</span>
              </>
            )}
          </button>

          <p className="text-xs leading-5 text-muted">
            Use the original photo from your phone camera, taken during the trip with location turned on. JPEG, PNG, WebP and iPhone HEIC photos all work. Screenshots and edited copies lose the location and date, so they can&apos;t become stamps.
          </p>
        </div>
      </Modal>

      <Modal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={shareUrl ? 'Your public passport link' : 'Make your passport public?'}
        size="sm"
        description={shareUrl
          ? 'Anyone with this link can see your stamps, places and badges. Turn it off at any time.'
          : 'Anyone with the link will see your stamps, the places they were taken and your badges. Your photos stay private.'}
        footer={shareUrl ? (
          <>
            <button type="button" onClick={handleRevokeShare} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50">Turn off link</button>
            <button type="button" onClick={copyShareUrl} className="rounded-full bg-signal px-4 py-2 text-sm font-medium text-white hover:bg-signal-hover">Copy link</button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setShareOpen(false)} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-fog">Cancel</button>
            <button type="button" onClick={handleShare} className="rounded-full bg-signal px-4 py-2 text-sm font-medium text-white hover:bg-signal-hover">Create public link</button>
          </>
        )}
      >
        {shareUrl && (
          <input readOnly value={shareUrl} aria-label="Public passport link" onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded-xl border border-line bg-fog px-3 py-2.5 text-sm text-neutral-700" />
        )}
      </Modal>
    </div>
  );
}
