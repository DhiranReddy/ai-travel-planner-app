'use client';

import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PHOTO_ACCEPT, canAddTripPhotos, isHeic, isImageFile, photosOpenOn } from '@/lib/image-files';
import { tripService } from '@/lib/trip-service';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fileService, type TripFile } from '@/lib/file-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import AuthenticatedImage from '@/components/AuthenticatedImage';
import { Upload, X, ChevronLeft, ChevronRight, Image as ImageIcon, Edit2, MapPin, Calendar, Download, Trash2, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import Image from 'next/image';
import { parseTimestamp } from '@/lib/utils';
import { useConfirm } from '@/components/ui/confirm-dialog';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function TripPhotosPage() {
  const MAX_PHOTOS_PER_TRIP = 5;
  const MAX_PHOTOS_TOTAL = 50;

  const params = useParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  // Photos belong to the trip itself, so uploads open a few days before it starts.
  const { data: trip } = useQuery({ queryKey: ['trip', tripId], queryFn: () => tripService.getTrip(tripId), enabled: !!tripId });
  const photosOpen = canAddTripPhotos(trip?.start_date);
  const opensOn = trip?.start_date ? format(photosOpenOn(trip.start_date), 'd MMM yyyy') : '';
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  
  // Lightbox state
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);
  
  // Caption editing state
  const [editingCaption, setEditingCaption] = useState(false);
  const [captionText, setCaptionText] = useState('');
  const [locationText, setLocationText] = useState('');

  useEffect(() => {
    logger.componentMount('TripPhotosPage', { tripId });
    return () => logger.componentUnmount('TripPhotosPage');
  }, [tripId]);

  const selectedFilePreviews = useMemo(
    // Only Safari can draw HEIC, so those show the placeholder until they are uploaded (as JPEG).
    () => selectedFiles.map((file) => (isHeic(file) ? '' : URL.createObjectURL(file))),
    [selectedFiles],
  );
  useEffect(() => () => selectedFilePreviews.forEach((url) => url && URL.revokeObjectURL(url)), [selectedFilePreviews]);

  const { data: photos = [], isLoading } = useQuery({
    queryKey: ['photos', tripId],
    queryFn: () => fileService.getTripPhotos(tripId),
    enabled: !!tripId,
  });

  const uploadMutation = useMutation({
    // Upload each photo on its own: one from the wrong dates shouldn't sink the rest.
    mutationFn: async (files: File[]) => {
      const results = await Promise.allSettled(files.map((file) => fileService.uploadFile(tripId, file, undefined, 'photo')));
      const failed = files
        .map((file, i) => ({ file, result: results[i] }))
        .filter((x): x is { file: File; result: PromiseRejectedResult } => x.result.status === 'rejected');
      if (failed.length === files.length) throw failed[0].result.reason;
      return { uploaded: files.length - failed.length, failed };
    },
    onSuccess: ({ uploaded, failed }) => {
      queryClient.invalidateQueries({ queryKey: ['photos', tripId] });
      toast.success(`${plural(uploaded, 'photo')} uploaded`);
      for (const { file, result } of failed) {
        const detail = (result.reason as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
        toast.error(`${file.name} wasn't added. ${typeof detail === 'string' ? detail : 'Try again.'}`);
      }
      logger.success('Photos uploaded', { component: 'TripPhotosPage', count: uploaded });
      setSelectedFiles(failed.map((f) => f.file));
      if (failed.length === 0) setUploadModalOpen(false);
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to upload photos';
      toast.error(errorMessage);
      logger.error('Photo upload failed', { component: 'TripPhotosPage' }, error);
    },
  });

  const updateCaptionMutation = useMutation({
    mutationFn: ({ fileId, caption, location }: { fileId: string; caption: string; location?: string }) =>
      fileService.updatePhotoCaption(fileId, caption, location),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['photos', tripId] });
      toast.success('Caption updated');
      setEditingCaption(false);
    },
    onError: (error: any) => {
      toast.error('Failed to update caption');
      logger.error('Caption update failed', { component: 'TripPhotosPage' }, error);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (fileId: string) => fileService.deleteFile(fileId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['photos', tripId] });
      toast.success('Photo deleted');
      setLightboxOpen(false);
    },
    onError: (error: any) => {
      toast.error('Failed to delete photo');
      logger.error('Photo deletion failed', { component: 'TripPhotosPage' }, error);
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files).filter(isImageFile);

      // Limit: max 5 photos per trip
      const currentPhotoCount = photos.length;
      if (currentPhotoCount + selectedFiles.length + newFiles.length > MAX_PHOTOS_PER_TRIP) {
        toast.error(`Photo limit reached. You can add ${plural(Math.max(0, MAX_PHOTOS_PER_TRIP - currentPhotoCount - selectedFiles.length), 'more photo')} to this trip.`);
        return;
      }

      // Limit: max 50 selected in one gallery interaction
      if (selectedFiles.length + newFiles.length > MAX_PHOTOS_TOTAL) {
        toast.error(`Maximum ${MAX_PHOTOS_TOTAL} photos can be selected at once.`);
        return;
      }
      
      setSelectedFiles(prev => [...prev, ...newFiles]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const droppedFiles = Array.from(e.dataTransfer.files).filter(isImageFile);

    // Limit: max 5 photos per trip
    const currentPhotoCount = photos.length;
    if (currentPhotoCount + selectedFiles.length + droppedFiles.length > MAX_PHOTOS_PER_TRIP) {
      toast.error(`Photo limit reached. You can add ${plural(Math.max(0, MAX_PHOTOS_PER_TRIP - currentPhotoCount - selectedFiles.length), 'more photo')} to this trip.`);
      return;
    }

    // Limit: max 50 selected in one gallery interaction
    if (selectedFiles.length + droppedFiles.length > MAX_PHOTOS_TOTAL) {
      toast.error(`Maximum ${MAX_PHOTOS_TOTAL} photos can be selected at once.`);
      return;
    }
    
    setSelectedFiles(prev => [...prev, ...droppedFiles]);
  };

  const removeSelectedFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleUpload = () => {
    if (selectedFiles.length === 0) {
      toast.error('Select at least one photo');
      return;
    }
    uploadMutation.mutate(selectedFiles);
  };

  const openLightbox = (index: number) => {
    setCurrentPhotoIndex(index);
    setLightboxOpen(true);
    const photo = photos[index];
    setCaptionText(photo.caption || '');
    setLocationText(photo.location || '');
    setEditingCaption(false);
  };

  const closeLightbox = () => {
    setLightboxOpen(false);
    setEditingCaption(false);
  };

  const nextPhoto = () => {
    const newIndex = (currentPhotoIndex + 1) % photos.length;
    setCurrentPhotoIndex(newIndex);
    const photo = photos[newIndex];
    setCaptionText(photo.caption || '');
    setLocationText(photo.location || '');
    setEditingCaption(false);
  };

  const prevPhoto = () => {
    const newIndex = (currentPhotoIndex - 1 + photos.length) % photos.length;
    setCurrentPhotoIndex(newIndex);
    const photo = photos[newIndex];
    setCaptionText(photo.caption || '');
    setLocationText(photo.location || '');
    setEditingCaption(false);
  };

  const saveCaption = () => {
    const photo = photos[currentPhotoIndex];
    updateCaptionMutation.mutate({
      fileId: photo.id,
      caption: captionText,
      location: locationText || undefined,
    });
  };

  const handleDownload = async (photo: TripFile) => {
    try {
      const blob = await fileService.downloadFile(photo.id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = photo.original_filename || photo.filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('Photo downloaded');
    } catch (error) {
      toast.error('Failed to download photo');
    }
  };

  const askConfirm = useConfirm();
  const handleDeletePhoto = async (photoId: string) => {
    if (await askConfirm({
      title: 'Delete this photo?',
      description: "It will be removed for everyone on the trip. This can't be undone.",
      confirmLabel: 'Delete photo',
      destructive: true,
    })) {
      deleteMutation.mutate(photoId);
    }
  };

  // Keyboard navigation
  const handleLightboxKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') prevPhoto();
    if (e.key === 'ArrowRight') nextPhoto();
    if (e.key === 'Escape') closeLightbox();
  });

  // Escape closes the upload dialog like every other dialog (not mid-upload).
  useEffect(() => {
    if (!uploadModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !uploadMutation.isPending) setUploadModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [uploadModalOpen, uploadMutation.isPending]);

  useEffect(() => {
    if (!lightboxOpen) return;
    window.addEventListener('keydown', handleLightboxKey);
    return () => window.removeEventListener('keydown', handleLightboxKey);
  }, [lightboxOpen]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-ink" />
      </div>
    );
  }

  const currentPhoto = lightboxOpen ? photos[currentPhotoIndex] : null;

  return (
    <div className="space-y-6">
      <div className="w-full space-y-6">

        {/* ── Header ──────────────────────────────────────────────────────── */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[22px] font-semibold leading-tight text-neutral-950 md:text-2xl md:font-medium">Photos</h2>
              </div>
              <p className="text-[13px] text-neutral-500 md:text-sm">
                {photos.length} of {MAX_PHOTOS_PER_TRIP} photos<span className="hidden md:inline">. Each trip keeps up to {MAX_PHOTOS_PER_TRIP}; delete one to add another.</span>
              </p>
            </div>
          </div>

          <button
            onClick={() => setUploadModalOpen(true)}
            disabled={photos.length >= MAX_PHOTOS_PER_TRIP || !photosOpen}
            className="flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-signal px-4 text-sm font-medium text-white transition-colors hover:bg-signal-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            {!photosOpen ? `Opens ${opensOn}` : photos.length >= MAX_PHOTOS_PER_TRIP ? 'Trip is full' : 'Add photos'}
          </button>
        </div>

        {/* ── Photo Grid ─────────────────────────────────────────────────── */}
        {photos.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center mb-4">
              <ImageIcon className="w-8 h-8 text-neutral-600" />
            </div>
            <h3 className="text-lg font-medium text-neutral-500 mb-2">No photos yet</h3>
            <p className="mb-6 max-w-sm text-sm text-neutral-600">
              {photosOpen
                ? 'Add photos you took on this trip.'
                : `Photos are for moments from the trip, so you can add them from ${opensOn}, three days before it starts.`}
            </p>
            {photosOpen && <button
              onClick={() => setUploadModalOpen(true)}
              className="px-4 py-2 bg-white text-neutral-900 border border-neutral-200 rounded-lg hover:bg-neutral-200 transition-colors font-medium"
            >
              Upload photos
            </button>}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {photos.map((photo, index) => (
              <div
                key={photo.id}
                onClick={() => openLightbox(index)}
                className="group relative aspect-square rounded-xl overflow-hidden cursor-pointer bg-white border border-neutral-100 hover:border-neutral-200 transition-all"
              >
                <AuthenticatedImage
                  src={`/files/${photo.id}/download`}
                  alt={photo.caption || photo.filename}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/0 to-black/0 opacity-0 group-hover:opacity-100 transition-opacity">
                  <div className="absolute bottom-0 left-0 right-0 p-3">
                    {photo.caption && (
                      <p className="text-sm font-medium line-clamp-2">{photo.caption}</p>
                    )}
                    {photo.location && (
                      <div className="flex items-center gap-1 mt-1 text-xs text-neutral-500">
                        <MapPin className="w-3 h-3" />
                        <span>{photo.location}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

      </div>

      {/* ── Upload Modal ────────────────────────────────────────────────── */}
      {/* Both overlays render into <body> so nothing on the page can clip or offset them. */}
      {uploadModalOpen && createPortal(
        <div
          className="fixed inset-0 z-[60] flex animate-overlay-in items-end justify-center bg-neutral-900/60 backdrop-blur-sm sm:items-center sm:p-4"
          onMouseDown={(e) => e.target === e.currentTarget && !uploadMutation.isPending && setUploadModalOpen(false)}
        >
          <div role="dialog" aria-modal="true" className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] animate-sheet-in sm:rounded-2xl sm:border sm:border-neutral-100 sm:pb-0 sm:animate-pop-in">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4 sm:p-6">
              <h2 className="text-lg font-semibold">Upload photos</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setUploadModalOpen(false)}
                className="grid h-10 w-10 place-items-center rounded-full bg-fog transition-colors hover:bg-neutral-100 sm:h-8 sm:w-8 sm:rounded-lg sm:bg-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              
              {/* Drag & Drop Zone */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-xl p-12 text-center transition-colors ${
                  isDragging
                    ? 'border-white bg-white/5'
                    : 'border-neutral-200 hover:border-neutral-600'
                }`}
              >
                <Upload className="w-12 h-12 text-neutral-500 mx-auto mb-4" />
                <p className="text-neutral-500 mb-2">Drag and drop photos here</p>
                <p className="text-sm text-neutral-600 mb-1">or</p>
                <p className="text-xs text-neutral-600 mb-4">{MAX_PHOTOS_PER_TRIP - photos.length} of {MAX_PHOTOS_PER_TRIP} left on this trip. Photos taken during the trip; JPG, PNG, WebP or iPhone HEIC, up to 10 MB each.</p>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 bg-white hover:bg-neutral-100 rounded-lg transition-colors font-medium"
                >
                  Browse files
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={PHOTO_ACCEPT}
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </div>

              {/* Selected Files Preview */}
              {selectedFiles.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-neutral-500">
                      {plural(selectedFiles.length, 'photo')} selected
                    </p>
                    <button
                      onClick={() => setSelectedFiles([])}
                      className="text-sm text-neutral-500 hover:text-neutral-900 transition-colors"
                    >
                      Clear all
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-3 max-h-60 overflow-y-auto">
                    {selectedFiles.map((file, index) => (
                      <div key={index} className="relative group aspect-square rounded-lg overflow-hidden bg-white">
                        {selectedFilePreviews[index] ? (
                          <Image
                            src={selectedFilePreviews[index]}
                            alt={file.name}
                            width={160}
                            height={160}
                            unoptimized
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        ) : isHeic(file) ? (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-fog p-2 text-center">
                            <span className="text-xs font-medium text-neutral-700">HEIC photo</span>
                            <span className="w-full truncate text-[11px] text-neutral-500">{file.name}</span>
                          </div>
                        ) : (
                          <div className="h-full w-full animate-pulse bg-neutral-100" aria-hidden="true" />
                        )}
                        <button
                          onClick={() => removeSelectedFile(index)}
                          className="absolute top-1 right-1 w-6 h-6 bg-neutral-900/80 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-6 border-t border-neutral-100 flex justify-end gap-3">
              <button
                onClick={() => setUploadModalOpen(false)}
                className="px-4 py-2 bg-white hover:bg-neutral-100 rounded-lg transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleUpload}
                disabled={selectedFiles.length === 0 || uploadMutation.isPending}
                className="px-4 py-2 bg-white text-neutral-900 border border-neutral-200 rounded-lg hover:bg-neutral-200 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {uploadMutation.isPending ? 'Uploading...' : `Upload ${selectedFiles.length} ${selectedFiles.length === 1 ? 'photo' : 'photos'}`}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* ── Lightbox Viewer ─────────────────────────────────────────────── */}
      {lightboxOpen && currentPhoto && createPortal(
        <div className="fixed inset-0 bg-neutral-900 z-50 flex flex-col animate-overlay-in">
          
          {/* Lightbox Header */}
          <div className="flex items-center justify-between p-4 border-b border-neutral-900">
            <div className="flex items-center gap-3">
              <button
                onClick={closeLightbox}
                className="w-9 h-9 rounded-lg bg-white hover:bg-fog flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
              <span className="text-sm text-neutral-500">
                {currentPhotoIndex + 1} of {photos.length}
              </span>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleDownload(currentPhoto)}
                className="w-9 h-9 rounded-lg bg-white hover:bg-fog flex items-center justify-center transition-colors"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                onClick={() => handleDeletePhoto(currentPhoto.id)}
                className="w-9 h-9 rounded-lg bg-white hover:bg-red-100 flex items-center justify-center transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Lightbox Main Content */}
          <div className="flex-1 flex items-center justify-center relative p-4">
            
            {/* Navigation Arrows */}
            {photos.length > 1 && (
              <>
                <button
                  onClick={prevPhoto}
                  className="absolute left-4 w-12 h-12 rounded-full bg-neutral-900/50 backdrop-blur-sm hover:bg-neutral-900/70 flex items-center justify-center transition-colors z-10"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  onClick={nextPhoto}
                  className="absolute right-4 w-12 h-12 rounded-full bg-neutral-900/50 backdrop-blur-sm hover:bg-neutral-900/70 flex items-center justify-center transition-colors z-10"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}

            {/* Photo */}
            <AuthenticatedImage
              src={`/files/${currentPhoto.id}/download`}
              alt={currentPhoto.caption || currentPhoto.filename}
              className="max-w-full max-h-full object-contain"
              loading="eager"
            />
          </div>

          {/* Lightbox Footer - Caption & Info */}
          <div className="border-t border-neutral-900 p-6 bg-fog/50 backdrop-blur-sm">
            {editingCaption ? (
              <div className="space-y-3 max-w-2xl mx-auto">
                <input
                  type="text"
                  value={captionText}
                  onChange={(e) => setCaptionText(e.target.value)}
                  placeholder="Add a caption..."
                  className="w-full px-4 py-2 bg-white border border-neutral-100 rounded-lg focus:border-white focus:outline-none transition-colors"
                />
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-neutral-500" />
                  <input
                    type="text"
                    value={locationText}
                    onChange={(e) => setLocationText(e.target.value)}
                    placeholder="Add location..."
                    className="flex-1 px-4 py-2 bg-white border border-neutral-100 rounded-lg focus:border-white focus:outline-none transition-colors"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => {
                      setEditingCaption(false);
                      setCaptionText(currentPhoto.caption || '');
                      setLocationText(currentPhoto.location || '');
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-neutral-100 rounded-lg transition-colors text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveCaption}
                    disabled={updateCaptionMutation.isPending}
                    className="px-3 py-1.5 bg-white text-neutral-900 border border-neutral-200 rounded-lg hover:bg-neutral-200 transition-colors text-sm font-medium disabled:opacity-50"
                  >
                    {updateCaptionMutation.isPending ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="max-w-2xl mx-auto">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 space-y-2">
                    {currentPhoto.caption ? (
                      <p className="text-lg">{currentPhoto.caption}</p>
                    ) : (
                      <p className="text-neutral-600 italic">No caption</p>
                    )}
                    
                    <div className="flex items-center gap-4 text-sm text-neutral-500">
                      {currentPhoto.location && (
                        <div className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          <span>{currentPhoto.location}</span>
                        </div>
                      )}
                      {currentPhoto.created_at && (
                        <div className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          <span>{format(parseTimestamp(currentPhoto.created_at), 'd MMM yyyy')}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  <button
                    onClick={() => setEditingCaption(true)}
                    className="w-9 h-9 rounded-lg bg-white hover:bg-fog flex items-center justify-center transition-colors flex-shrink-0"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
