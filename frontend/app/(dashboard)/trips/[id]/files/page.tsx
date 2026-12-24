'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fileService } from '@/lib/file-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import { Upload, Download, Trash2, FileText, Image as ImageIcon, File, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { parseTimestamp } from '@/lib/utils';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { Modal } from '@/components/ui/modal';

// Matches the API's allow-list and MAX_FILE_SIZE (backend/services/file_storage_service.py).
const ACCEPTED_FILES = '.jpg,.jpeg,.png,.gif,.webp,.heic,.heif,.pdf,.doc,.docx,.txt,.xlsx,.xls,.zip,.rar';
const MAX_FILE_BYTES = 10 * 1024 * 1024;

export default function TripFilesPage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('document');
  const [uploadOpen, setUploadOpen] = useState(false);

  useEffect(() => {
    logger.componentMount('TripFilesPage', { tripId });
    return () => logger.componentUnmount('TripFilesPage');
  }, [tripId]);

  const { data: files, isLoading } = useQuery({
    queryKey: ['files', tripId],
    queryFn: () => fileService.getTripFiles(tripId),
    enabled: !!tripId,
  });

  const uploadMutation = useMutation({
    mutationFn: ({ file, description, category }: { file: File; description?: string; category?: string }) =>
      fileService.uploadFile(tripId, file, description, category),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['files', tripId] });
      toast.success('File uploaded');
      logger.success('File uploaded', { component: 'TripFilesPage' });
      setSelectedFile(null);
      setDescription('');
      setCategory('document');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setUploadOpen(false);
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to upload file';
      toast.error(errorMessage);
      logger.error('File upload failed', { component: 'TripFilesPage' }, error);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (fileId: string) => fileService.deleteFile(fileId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['files', tripId] });
      toast.success('File deleted');
      logger.success('File deleted', { component: 'TripFilesPage' });
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to delete file';
      toast.error(errorMessage);
      logger.error('File deletion failed', { component: 'TripFilesPage' }, error);
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast.error(`${file.name} is ${formatFileSize(file.size)}. Files can be up to 10 MB.`);
      e.target.value = '';
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error('Choose a file to upload');
      return;
    }
    logger.userAction('Upload file', 'Upload form submit', { component: 'TripFilesPage', filename: selectedFile.name });
    uploadMutation.mutate({ file: selectedFile, description, category });
  };

  const handleDownload = async (fileId: string, filename: string) => {
    try {
      logger.userAction('Download file', 'Download button', { component: 'TripFilesPage', fileId });
      const blob = await fileService.downloadFile(fileId);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('File downloaded');
    } catch (error) {
      toast.error('Failed to download file');
      logger.error('File download failed', { component: 'TripFilesPage', fileId }, error);
    }
  };

  const askConfirm = useConfirm();
  const handleDelete = async (fileId: string, filename: string) => {
    if (await askConfirm({
      title: 'Delete this file?',
      description: `${filename} will be deleted for everyone on the trip. This can't be undone.`,
      confirmLabel: 'Delete file',
      destructive: true,
    })) {
      logger.userAction('Delete file', 'Delete button', { component: 'TripFilesPage', fileId });
      deleteMutation.mutate(fileId);
    }
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) return <ImageIcon className="w-4 h-4 text-signal" />;
    if (fileType.includes('pdf')) return <FileText className="w-4 h-4 text-red-600" />;
    return <File className="w-4 h-4 text-neutral-500" />;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-ink" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="w-full space-y-6">

        {/* ── Header ──────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[22px] font-semibold leading-tight text-neutral-950 md:text-2xl md:font-medium">Files</h2>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-signal px-4 text-sm font-medium text-white transition-colors hover:bg-signal-hover"
          >
            <Upload className="h-4 w-4" aria-hidden="true" /> Upload
          </button>
        </div>

        {/* ── Upload sheet ─────────────────────────────────────────────────── */}
        <Modal
          open={uploadOpen}
          onClose={() => { if (!uploadMutation.isPending) setUploadOpen(false); }}
          title="Upload a file"
          description="Tickets, bookings and documents for everyone on the trip. PDF, Word, Excel, images, text, ZIP or RAR, up to 10 MB."
        >
          <form onSubmit={handleUpload} className="space-y-4">
            {/* File picker */}
            <div>
              <span className="mb-2 block text-sm font-medium text-neutral-800">File</span>
              <label className="flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl border border-dashed border-neutral-300 bg-fog px-4 py-3 transition-colors hover:border-neutral-600">
                <Upload className="w-4 h-4 text-neutral-500 flex-shrink-0" />
                <span className="text-sm text-neutral-600 truncate">
                  {selectedFile ? selectedFile.name : 'Choose a file'}
                </span>
                {selectedFile && (
                  <span className="ml-auto text-xs text-neutral-500 flex-shrink-0">
                    {formatFileSize(selectedFile.size)}
                  </span>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_FILES}
                  onChange={handleFileSelect}
                  className="sr-only"
                  disabled={uploadMutation.isPending}
                />
              </label>
            </div>

            {/* Category */}
            <div>
              <label htmlFor="category" className="mb-2 block text-sm font-medium text-neutral-800">
                Category
              </label>
              <select
                id="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="corporate-input disabled:opacity-50"
                disabled={uploadMutation.isPending}
              >
                <option value="document">Document</option>
                <option value="image">Image</option>
                <option value="itinerary">Itinerary</option>
                <option value="booking">Booking</option>
                <option value="other">Other</option>
              </select>
            </div>

            {/* Description */}
            <div>
              <label htmlFor="description" className="mb-2 block text-sm font-medium text-neutral-800">
                Description <span className="normal-case font-normal text-neutral-600">(optional)</span>
              </label>
              <input
                type="text"
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add a description…"
                className="corporate-input disabled:opacity-50"
                disabled={uploadMutation.isPending}
              />
            </div>

            <button
              type="submit"
              disabled={!selectedFile || uploadMutation.isPending}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-signal px-5 text-sm font-medium text-white transition-colors hover:bg-signal-hover disabled:cursor-not-allowed disabled:opacity-40 sm:h-11"
            >
              {uploadMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Uploading…
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Upload file
                </>
              )}
            </button>
          </form>
        </Modal>

        {/* ── Files List ───────────────────────────────────────────────────── */}
        <div className="surface overflow-hidden">
          <div className={`items-center justify-between border-b border-neutral-100 px-[18px] py-4 md:px-6 ${files?.length ? "flex" : "hidden"}`}>
            <h2 className="text-sm font-semibold text-neutral-900">
              {files?.length || 0} {files?.length === 1 ? 'file' : 'files'}
            </h2>
          </div>

          {files && files.length > 0 ? (
            <ul className="divide-y divide-neutral-100">
              {files.map((file) => (
                <li
                  key={file.id}
                  className="flex items-center gap-4 px-6 py-4 hover:bg-white/40 transition-colors"
                >
                  {/* Icon */}
                  <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center flex-shrink-0">
                    {getFileIcon(file.mime_type)}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-neutral-900 truncate">{file.original_filename || file.filename}</p>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      {file.category && (
                        <span className="text-xs text-neutral-500 capitalize bg-white px-2 py-0.5 rounded-full">
                          {file.category}
                        </span>
                      )}
                      <span className="text-xs text-neutral-600">{formatFileSize(file.file_size)}</span>
                      <span className="text-xs text-neutral-600">
                        {format(parseTimestamp(file.created_at), 'd MMM yyyy')}
                      </span>
                    </div>
                    {file.description && (
                      <p className="text-xs text-neutral-500 mt-1 truncate">{file.description}</p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={() => handleDownload(file.id, file.original_filename || file.filename)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(file.id, file.original_filename || file.filename)}
                      disabled={deleteMutation.isPending}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-500 hover:text-red-600 hover:bg-red-400/10 transition-colors disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-3 py-14 text-neutral-500">
              <div className="w-14 h-14 rounded-2xl bg-white border border-neutral-200 flex items-center justify-center">
                <FileText className="w-7 h-7 text-neutral-600" />
              </div>
              <div className="text-center">
                <p className="text-neutral-900 font-medium mb-1">No files yet</p>
                <p className="text-sm text-neutral-500">Upload documents, images, or booking confirmations.</p>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
