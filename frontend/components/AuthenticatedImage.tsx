'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { fileService } from '@/lib/file-service';

interface AuthenticatedImageProps {
  fileId: string;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

export default function AuthenticatedImage({ fileId, alt, className, loading = 'lazy' }: AuthenticatedImageProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;

    const loadImage = async () => {
      try {
        const blob = await fileService.downloadFile(fileId);
        objectUrl = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setImageUrl(objectUrl);
      } catch (err) {
        if (cancelled) return;
        console.error('Failed to load image:', err);
        setError(true);
      }
    };

    loadImage();

    // Cleanup: revoke object URL when component unmounts
    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [fileId]);

  if (error) {
    return (
      <div className={`${className} flex items-center justify-center bg-neutral-900`}>
        <span className="text-neutral-600 text-sm">Failed to load</span>
      </div>
    );
  }

  if (!imageUrl) {
    return (
      <div className={`${className} flex items-center justify-center bg-neutral-900`}>
        <div className="w-6 h-6 border-2 border-neutral-700 border-t-neutral-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <Image
      src={imageUrl}
      alt={alt}
      width={800}
      height={600}
      unoptimized
      className={className}
      loading={loading}
    />
  );
}
