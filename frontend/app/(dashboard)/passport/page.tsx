'use client';

import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { passportService, type PassportStamp } from '@/lib/passport-service';
import { tripService } from '@/lib/trip-service';
import PassportCard from '@/components/PassportCard';
import { toast } from 'sonner';
import {
  Plus, Stamp, Globe, MapPin, Camera, Download, Share2, Trash2,
  Calendar, ChevronDown, ImageIcon, AlertTriangle, X,
} from 'lucide-react';
import { format } from 'date-fns';

export default function PassportPage() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const passportCardRef = useRef<HTMLDivElement>(null);

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState<string>('');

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

  const handleShare = async () => {
    const url = `${window.location.origin}/passport/share/${cardData?.passport?.user_id}`;
    if (navigator.share) {
      await navigator.share({ title: 'My WandrAI Passport', url });
    } else {
      await navigator.clipboard.writeText(url);
      toast.success('Share link copied!');
    }
  };

  const passport = cardData?.passport;
  const stamps = allStamps?.items || [];

  if (cardLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-neutral-200 border-t-[#C05C38] rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Stamp className="w-5 h-5 text-[#C05C38]" />
            <h1 className="text-2xl font-serif font-bold text-neutral-900">Digital Passport</h1>
          </div>
          <p className="text-sm text-neutral-500">
            Your travel story, verified by GPS. Upload photos from your trips to collect stamps.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleShare}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-neutral-200 text-sm font-semibold text-neutral-600 hover:bg-neutral-50 transition"
          >
            <Share2 className="w-4 h-4" /> Share
          </button>
          <button
            onClick={handleDownloadCard}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-neutral-200 text-sm font-semibold text-neutral-600 hover:bg-neutral-50 transition"
          >
            <Download className="w-4 h-4" /> Export
          </button>
          <button
            onClick={() => setUploadModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C05C38] text-white text-sm font-bold hover:bg-[#A84A28] shadow-md transition"
          >
            <Plus className="w-4 h-4" /> Add Stamp
          </button>
        </div>
      </div>

      {/* Passport Card */}
      <div className="flex justify-center">
        <div ref={passportCardRef}>
          <PassportCard
            passport={passport!}
            stamps={cardData?.stamps || []}
          />
        </div>
      </div>

      {/* Stamps Timeline */}
      <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-7">
        <h2 className="text-lg font-semibold text-neutral-900 mb-6">
          All Stamps ({stamps.length})
        </h2>

        {stamps.length === 0 ? (
          <div className="text-center py-12">
            <Camera className="w-12 h-12 text-neutral-300 mx-auto mb-4" />
            <h3 className="text-base font-semibold text-neutral-900 mb-2">No stamps yet</h3>
            <p className="text-sm text-neutral-500 mb-4 max-w-md mx-auto">
              Upload a photo from your trip with GPS location data enabled. 
              We&apos;ll verify the coordinates and add a stamp to your passport.
            </p>
            <button
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-1.5 bg-[#C05C38] text-white px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-[#A84A28] transition"
            >
              <Plus className="w-4 h-4" /> Add Your First Stamp
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {stamps.map((stamp) => (
              <div
                key={stamp.id}
                className="group relative bg-neutral-50 rounded-2xl border border-neutral-100 overflow-hidden hover:border-neutral-200 hover:shadow-sm transition-all"
              >
                <div className="h-36 overflow-hidden">
                  <img
                    src={stamp.image_url.startsWith('http') ? stamp.image_url : `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'}${stamp.image_url}`}
                    alt={stamp.location_name || 'Stamp'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 mb-1">
                        <MapPin className="w-3.5 h-3.5 text-[#C05C38]" />
                        <span className="text-sm font-bold text-neutral-900">
                          {stamp.city || stamp.location_name || 'Unknown'}
                        </span>
                      </div>
                      {stamp.country && (
                        <p className="text-xs text-neutral-500 font-medium">{stamp.country}</p>
                      )}
                      {stamp.date_taken && (
                        <p className="text-[10px] text-neutral-400 mt-1 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {format(new Date(stamp.date_taken), 'MMM d, yyyy')}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => deleteMutation.mutate(stamp.id)}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-red-50 transition opacity-0 group-hover:opacity-100"
                      title="Remove stamp"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {stamp.verified && (
                    <div className="mt-2 flex items-center gap-1 text-emerald-600 text-[10px] font-bold">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      GPS Verified
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Upload Modal */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full mx-4 shadow-2xl">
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
                  className="w-full px-4 py-3 rounded-xl border border-neutral-200 text-sm bg-white focus:outline-none focus:border-[#C05C38] focus:ring-1 focus:ring-[#C05C38]/30 transition"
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
                className="w-full flex items-center justify-center gap-2 py-4 border-2 border-dashed border-neutral-200 rounded-2xl text-neutral-500 hover:border-[#C05C38] hover:text-[#C05C38] transition disabled:opacity-50"
              >
                {uploadMutation.isPending ? (
                  <>
                    <div className="w-4 h-4 border-2 border-neutral-300 border-t-[#C05C38] rounded-full animate-spin" />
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
    </div>
  );
}
