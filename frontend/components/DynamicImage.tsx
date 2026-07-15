'use client';

import { useState, useEffect } from 'react';
import { imageService } from '@/lib/image-service';

interface DynamicImageProps {
  /** Human-readable activity or place title */
  title: string;
  /** Trip destination used to build a more accurate search query */
  destination: string;
  alt?: string;
  className?: string;
  /** Width x Height hint passed to Unsplash Source URL when pre-resolving */
  size?: '400x300' | '800x500';
}

/**
 * Renders a contextually relevant image that is:
 * 1. Fetched via the backend /external/image endpoint
 * 2. Cached in MongoDB for 7 days (subsequent renders are instant)
 * 3. Gracefully falls back to a shimmer skeleton during loading
 */
export default function DynamicImage({
  title,
  destination,
  alt,
  className = '',
  size = '400x300',
}: DynamicImageProps) {
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrored(false);
    setImgUrl(null);

    const query = imageService.buildQuery(title, destination);

    imageService
      .getImage(query)
      .then((result) => {
        if (!cancelled) {
          setImgUrl(result.url);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          // Fallback: use deterministic Picsum seed if backend fails
          const seed = Math.abs(query.split('').reduce((a,b)=>{a=((a<<5)-a)+b.charCodeAt(0);return a&a},0)) % 1000;
          setImgUrl(`https://picsum.photos/seed/${seed}/800/500`);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [title, destination, size]);

  if (loading) {
    return (
      <div
        className={`animate-pulse bg-gradient-to-r from-neutral-200 via-neutral-100 to-neutral-200 bg-[length:200%_100%] ${className}`}
        style={{ backgroundSize: '200% 100%', animation: 'shimmer 1.5s infinite' }}
      />
    );
  }

  if (errored || !imgUrl) {
    return (
      <div className={`bg-neutral-100 flex items-center justify-center text-neutral-400 text-xs ${className}`}>
        No image
      </div>
    );
  }

  return (
    <img
      src={imgUrl}
      alt={alt ?? title}
      className={`object-cover ${className}`}
      onError={() => setErrored(true)}
    />
  );
}
