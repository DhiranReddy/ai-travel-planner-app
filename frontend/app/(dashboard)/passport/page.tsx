'use client';

import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { passportService } from '@/lib/passport-service';
import { tripService } from '@/lib/trip-service';
import PassportCard from '@/components/PassportCard';
import WorldMap from '@/components/WorldMap';
import { toast } from 'sonner';
import { Plus, Stamp, MapPin, Camera, Download, Share2, Trash2, AlertTriangle, X, Award, Ticket, Globe2, Sun, Compass, Lock } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { format } from 'date-fns';
import AuthenticatedImage from '@/components/AuthenticatedImage';

export default function PassportPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const passportCardRef = useRef<HTMLDivElement>(null);

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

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
      toast.success('Stamp added to your passport!');
      setUploadModalOpen(false);
    },
    onError: (error: any) => {
      const msg = error.response?.data?.detail || 'Failed to upload stamp';
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => passportService.deleteStamp(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['passport-card'] });
      queryClient.invalidateQueries({ queryKey: ['passport-stamps'] });
      toast.success('Stamp removed');
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedTripId) return;
    uploadMutation.mutate({ tripId: selectedTripId, file });
  };

  const handleDownloadCard = async () => {
    if (!passportCardRef.current) return;
    try {
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(passportCardRef.current, {
        scale: 2,
        backgroundColor: null,
        useCORS: true,
      });
      const link = document.createElement('a');
      link.download = 'wandrai-passport.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast.success('Passport card downloaded!');
    } catch {
      toast.error('Could not export card');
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
      toast.error('Could not revoke the passport share link');
    }
  };

  const passport = cardData?.passport;
  const stamps = allStamps?.items || [];

  if (cardLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-neutral-200 border-t-ink rounded-full animate-spin" />
      </div>
    );
  }

  // Dynamic achievements logic
  const totalCountries = passport?.total_countries || 0;
  const totalStampsCount = stamps.length;
  
  const achievements = [
    {
      id: 'first_stamp',
      title: 'First Stamp',
      description: 'Collect your first verified travel stamp',
      unlocked: totalStampsCount >= 1,
      icon: Ticket,
      badgeColor: 'from-amber-400 to-orange-500',
    },
    {
      id: 'globetrotter',
      title: 'Globetrotter',
      description: 'Visit 3 or more countries',
      unlocked: totalCountries >= 3,
      icon: Globe2,
      badgeColor: 'from-emerald-400 to-teal-500',
    },
    {
      id: 'desert_nomad',
      title: 'Desert Nomad',
      description: 'Collect a stamp from Dubai / Middle East',
      unlocked: stamps.some(s => s.city?.toLowerCase().includes('dubai') || s.country?.toLowerCase().includes('emirates') || s.country?.toLowerCase().includes('united arab')),
      icon: Sun,
      badgeColor: 'from-yellow-400 to-amber-600',
    },
    {
      id: 'explorer',
      title: 'Master Explorer',
      description: 'Collect 5 or more unique travel stamps',
      unlocked: totalStampsCount >= 5,
      icon: Compass,
      badgeColor: 'from-purple-400 to-indigo-500',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-8 px-4 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-4xl text-neutral-950 sm:text-5xl">Passport</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-500">
            Add a photo from a trip and its location becomes a stamp. Stamps unlock badges you can share.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {stamps.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setShareOpen(true);
                  // Already public: fetch the existing link to show it (the call is idempotent).
                  if (cardData?.share_enabled && !shareToken) void handleShare();
                }}
                className="flex items-center gap-1.5 rounded-full border border-line bg-white px-4 py-2.5 text-sm font-medium text-neutral-700 transition hover:bg-fog"
              >
                <Share2 className="h-4 w-4" /> Share
              </button>
              <button
                type="button"
                onClick={handleDownloadCard}
                className="flex items-center gap-1.5 rounded-full border border-line bg-white px-4 py-2.5 text-sm font-medium text-neutral-700 transition hover:bg-fog"
              >
                <Download className="h-4 w-4" /> Export card
              </button>
            </>
          )}
          <button
            onClick={() => setUploadModalOpen(true)}
            className="flex items-center gap-1.5 rounded-full bg-signal px-5 py-2.5 text-sm font-medium text-white transition hover:bg-signal-hover"
          >
            <Plus className="h-4 w-4" /> Add stamp
          </button>
        </div>
      </div>

      {/* Traveler Desk Area (full-width) */}
      <div className="bg-gradient-to-b from-ink to-ink rounded-[40px] p-6 sm:p-10 border border-ink-soft/40 flex flex-col items-center justify-center relative overflow-hidden shadow-2xl min-h-[580px]">
        {/* Glow backdrop blobs */}
        <div className="absolute top-12 left-1/4 w-80 h-80 rounded-full bg-signal/10 blur-[100px] pointer-events-none" />
        <div className="absolute bottom-12 right-1/4 w-80 h-80 rounded-full bg-amber-500/5 blur-[100px] pointer-events-none" />
        
        <p className="text-[10px] font-bold text-mint/60 tracking-[6px] uppercase mb-4 z-10">TRAVELER DESK WORKSPACE</p>
        
        <div ref={passportCardRef} className="w-full flex justify-center z-10">
          <PassportCard
            passport={passport!}
            stamps={cardData?.stamps || []}
          />
        </div>
        
        <div className="text-center max-w-sm mt-4 z-10">
          <p className="text-[11px] text-fog/50 italic">
            Click on the passport cover to open the booklet and view travel credentials and visa stamps. Hover to tilt.
          </p>
        </div>
      </div>

      {/* World Map */}
      <WorldMap visitedCountries={passport?.countries_visited || []} />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_2fr] gap-8 items-start">
        
        {/* Left Side: Achievements Section */}
        <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_25px_rgba(0,0,0,0.02)] p-6">
          <h2 className="text-lg font-bold text-neutral-900 mb-6 flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" /> Travel Achievements
          </h2>
          <div className="flex flex-col gap-4">
            {achievements.map((ach) => (
              <div
                key={ach.id}
                className={`flex items-center gap-4 p-4 rounded-2xl border transition-all duration-300 ${
                  ach.unlocked
                    ? 'bg-neutral-50/50 border-neutral-200/60 shadow-sm hover:translate-x-1'
                    : 'bg-white border-neutral-100 opacity-60'
                }`}
              >
                {/* Stitch-style vintage patch */}
                <div
                  className={`w-14 h-14 rounded-full flex items-center justify-center text-2xl relative border-2 border-dashed flex-shrink-0 ${
                    ach.unlocked
                      ? `bg-gradient-to-br ${ach.badgeColor} border-white/30 shadow-md text-white`
                      : 'bg-neutral-100 border-neutral-300 text-neutral-400'
                  }`}
                >
                  {/* Outer stitching guide ring */}
                  {ach.unlocked && (
                    <div className="absolute inset-[2px] rounded-full border border-white/10 pointer-events-none" />
                  )}
                  {ach.unlocked ? <ach.icon className="h-6 w-6" aria-hidden /> : <Lock className="h-5 w-5" aria-hidden />}
                </div>
                <div>
                  <h3 className="font-bold text-sm text-neutral-905 flex flex-wrap items-center gap-1.5 leading-tight">
                    {ach.title}
                    {ach.unlocked && (
                      <span className="text-[8px] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded font-mono font-bold uppercase tracking-wider">
                        Earned
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-neutral-500 mt-1 leading-normal font-medium">
                    {ach.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Side: Stamps Photo Gallery */}
        <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_25px_rgba(0,0,0,0.02)] p-6 sm:p-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <Stamp className="w-5 h-5 text-ink" /> Collected Stamps ({stamps.length})
            </h2>
          </div>

          {stamps.length === 0 ? (
            <div className="text-center py-16 bg-neutral-50/50 rounded-2xl border border-dashed border-neutral-200">
              <Camera className="w-12 h-12 text-neutral-300 mx-auto mb-4" />
              <h3 className="text-base font-semibold text-neutral-900 mb-2">No stamps collected yet</h3>
              <p className="text-sm text-neutral-500 mb-5 max-w-sm mx-auto">
                Upload a photo from your trip with active GPS/EXIF data. We will verify the coordinates and stamp your digital passport cover.
              </p>
              <button
                onClick={() => setUploadModalOpen(true)}
                className="inline-flex items-center gap-1.5 bg-signal text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-signal-hover shadow-md transition"
              >
                <Plus className="w-4 h-4" /> Add Your First Stamp
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-8 justify-items-center bg-neutral-50/50 border border-neutral-100/50 rounded-3xl p-6 sm:p-8">
              {stamps.map((stamp, index) => {
                const rotation = ((index % 3) - 1) * 2; // Stagger rotation: -2deg, 0deg, 2deg
                return (
                  <div
                    key={stamp.id}
                    style={{ transform: `rotate(${rotation}deg)` }}
                    className="group relative bg-white border border-neutral-200/70 p-3 pb-8 rounded-sm shadow-[0_12px_24px_rgba(0,0,0,0.05)] hover:shadow-[0_20px_35px_rgba(0,0,0,0.12)] hover:rotate-0 hover:scale-[1.04] hover:z-30 transition-all duration-300 max-w-[260px] w-full"
                  >
                    {/* Polaroid Photo Container */}
                    <div className="relative aspect-square overflow-hidden bg-neutral-50 border border-neutral-100 mb-4 rounded-sm">
                      <AuthenticatedImage
                        src={stamp.image_url ?? `/passport/stamps/${stamp.id}/image`}
                        alt={stamp.location_name || 'Stamp'}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/10 via-transparent to-transparent pointer-events-none" />
                      
                      {/* Custom SVG Rubber Ink Customs Stamp */}
                      {stamp.verified && (
                        <div className="absolute -top-1 -right-1 w-14 h-14 border-2 border-double border-emerald-600/70 rounded-full flex flex-col items-center justify-center rotate-[15deg] pointer-events-none select-none font-mono text-[7px] text-emerald-600/70 leading-none bg-white/10 backdrop-blur-[0.5px]">
                          <span className="font-extrabold text-[5px] tracking-widest">WNDR</span>
                          <span className="my-0.5 border-y border-emerald-600/40 px-1 py-0.5 font-bold">VERIFIED</span>
                          <span>GPS DATA</span>
                        </div>
                      )}
                    </div>

                    {/* Polaroid Handwriting Description */}
                    <div className="space-y-1">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-ink" />
                          <span className="font-serif italic text-neutral-800 font-bold text-sm tracking-wide">
                            {stamp.city || stamp.location_name || 'Unknown'}
                          </span>
                        </div>
                        <button
                          onClick={() => deleteMutation.mutate(stamp.id)}
                          className="p-1 rounded-md text-neutral-300 hover:text-red-500 hover:bg-red-50 transition opacity-0 group-hover:opacity-100"
                          title="Remove stamp"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {stamp.country && (
                        <p className="text-[10px] text-neutral-500 font-medium pl-4.5">{stamp.country}</p>
                      )}
                      {stamp.date_taken && (
                        <p className="text-[9px] text-neutral-500 font-serif italic pl-4.5">
                          {format(new Date(stamp.date_taken), 'MMMM d, yyyy')}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </div>

      {/* Upload Modal */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex animate-overlay-in items-center justify-center bg-forest/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full mx-4 shadow-2xl animate-pop-in">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-neutral-900">Add Passport Stamp</h3>
              <button onClick={() => setUploadModalOpen(false)} className="p-1.5 rounded-lg hover:bg-neutral-100 transition">
                <X className="w-5 h-5 text-neutral-500" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Info */}
              <div className="flex items-start gap-3 p-3 rounded-xl bg-amber-50 border border-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-amber-800 leading-relaxed">
                  Only photos with GPS location data (EXIF) will be accepted. 
                  Use photos taken directly with your phone camera — screenshots 
                  and edited images won&apos;t work.
                </p>
              </div>

              {/* Trip selector */}
              <div>
                <label className="text-sm font-semibold text-neutral-700 mb-1.5 block">
                  Which trip is this from?
                </label>
                <select
                  value={selectedTripId}
                  onChange={(e) => setSelectedTripId(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-neutral-200 text-sm bg-white focus:outline-none focus:border-ink focus:ring-1 focus:ring-signal/30 transition"
                >
                  <option value="">Select a trip...</option>
                  {(trips || []).map((trip) => (
                    <option key={trip.id} value={trip.id}>
                      {trip.name} — {trip.destinations.join(', ')}
                    </option>
                  ))}
                </select>
              </div>

              {/* Upload */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileSelect}
              />
              <button
                onClick={() => {
                  if (!selectedTripId) { toast.error('Please select a trip first'); return; }
                  fileInputRef.current?.click();
                }}
                disabled={uploadMutation.isPending}
                className="w-full flex items-center justify-center gap-2 py-4 border-2 border-dashed border-neutral-200 rounded-2xl text-neutral-500 hover:border-ink hover:text-ink transition disabled:opacity-50"
              >
                {uploadMutation.isPending ? (
                  <>
                    <div className="w-4 h-4 border-2 border-neutral-300 border-t-ink rounded-full animate-spin" />
                    <span className="text-sm font-semibold">Processing EXIF data...</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-5 h-5" />
                    <span className="text-sm font-semibold">Choose Photo</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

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
