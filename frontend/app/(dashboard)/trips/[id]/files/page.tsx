'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fileService, type FileUpdateData } from '@/lib/file-service';
import { tripService } from '@/lib/trip-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { ArrowLeft, Upload, Download, Trash2, FileText, Image as ImageIcon, File, Share2 } from 'lucide-react';
import { format } from 'date-fns';

export default function TripFilesPage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>('document');

  useEffect(() => {
    logger.componentMount('TripFilesPage', { tripId });
    return () => logger.componentUnmount('TripFilesPage');
  }, [tripId]);

  const { data: trip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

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
      toast.success('File uploaded successfully');
      logger.success('File uploaded', { component: 'TripFilesPage' });
      setSelectedFile(null);
      setDescription('');
      setCategory('document');
      if (fileInputRef.current) fileInputRef.current.value = '';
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
      toast.success('File deleted successfully');
      logger.success('File deleted', { component: 'TripFilesPage' });
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to delete file';
      toast.error(errorMessage);
      logger.error('File deletion failed', { component: 'TripFilesPage' }, error);
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error('Please select a file');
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

  const handleDelete = (fileId: string, filename: string) => {
    if (confirm(`Delete ${filename}? This cannot be undone.`)) {
      logger.userAction('Delete file', 'Delete button', { component: 'TripFilesPage', fileId });
      deleteMutation.mutate(fileId);
    }
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) return <ImageIcon className="w-5 h-5 text-blue-600" />;
    if (fileType.includes('pdf')) return <FileText className="w-5 h-5 text-red-600" />;
    return <File className="w-5 h-5 text-gray-600" />;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <Link
          href={`/trips/${tripId}`}
          className="inline-flex items-center text-gray-600 hover:text-gray-900 mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Trip
        </Link>
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Files & Documents</h1>
          <p className="text-gray-600 mt-1">{trip?.name}</p>
        </div>
      </div>

      {/* Upload Form */}
      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">Upload File</h2>
        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Select File
            </label>
            <input
              ref={fileInputRef}
              type="file"
              onChange={handleFileSelect}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900 bg-white"
              disabled={uploadMutation.isPending}
            />
            {selectedFile && (
              <p className="text-sm text-gray-600 mt-2">
                Selected: {selectedFile.name} ({formatFileSize(selectedFile.size)})
              </p>
            )}
          </div>
          <div>
            <label htmlFor="category" className="block text-sm font-medium text-gray-700 mb-2">
              Category
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900 bg-white"
              disabled={uploadMutation.isPending}
            >
              <option value="document">Document</option>
              <option value="image">Image</option>
              <option value="itinerary">Itinerary</option>
              <option value="booking">Booking</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-2">
              Description (Optional)
            </label>
            <input
              type="text"
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add a description..."
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900 bg-white"
              disabled={uploadMutation.isPending}
            />
          </div>
          <button
            type="submit"
            disabled={!selectedFile || uploadMutation.isPending}
            className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            <Upload className="w-4 h-4 mr-2" />
            {uploadMutation.isPending ? 'Uploading...' : 'Upload File'}
          </button>
        </form>
      </div>

      {/* Files List */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            {files?.length || 0} File{files?.length !== 1 ? 's' : ''}
          </h2>
        </div>
        <div className="divide-y divide-gray-200">
          {files && files.length > 0 ? (
            files.map((file) => (
              <div
                key={file.id}
                className="px-6 py-4 flex items-center justify-between hover:bg-gray-50"
              >
                <div className="flex items-center space-x-4 flex-1">
                  <div className="flex-shrink-0">
                    {getFileIcon(file.file_type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{file.filename}</p>
                    <div className="flex items-center gap-3 mt-1">
                      {file.category && (
                        <span className="text-xs text-gray-600 capitalize">{file.category}</span>
                      )}
                      <span className="text-xs text-gray-500">{formatFileSize(file.file_size)}</span>
                      <span className="text-xs text-gray-500">
                        {format(new Date(file.uploaded_at), 'MMM d, yyyy')}
                      </span>
                    </div>
                    {file.description && (
                      <p className="text-xs text-gray-600 mt-1">{file.description}</p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleDownload(file.id, file.filename)}
                    className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    title="Download"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(file.id, file.filename)}
                    disabled={deleteMutation.isPending}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="px-6 py-12 text-center">
              <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No files yet</h3>
              <p className="text-gray-600">Upload documents, images, or booking confirmations.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
