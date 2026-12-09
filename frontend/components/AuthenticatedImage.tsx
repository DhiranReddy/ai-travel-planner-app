'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import apiClient from '@/lib/api-client';

interface AuthenticatedImageProps {
  /** API path of an image that needs the user's session, e.g. /files/{id}/download */
  src: string;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

export default function AuthenticatedImage({ src, alt, className, loading = 'lazy' }: AuthenticatedImageProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;

    const loadImage = async () => {
      try {
        const { data: blob } = await apiClient.get<Blob>(src, { responseType: 'blob' });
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
  }, [src]);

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
