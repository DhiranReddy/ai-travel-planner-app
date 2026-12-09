'use client';

import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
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
  const query = imageService.buildQuery(title, destination);
  const seed = Math.abs(query.split('').reduce((a, b) => { a = ((a << 5) - a) + b.charCodeAt(0); return a & a; }, 0)) % 1000;
  const fallbackUrl = `https://picsum.photos/seed/${seed}/800/500`;

  const { data: imgUrl, isLoading } = useQuery({
    queryKey: ['external-image', query],
    queryFn: async () => {
      try {
        return (await imageService.getImage(query))?.url || fallbackUrl;
      } catch {
        return fallbackUrl;
      }
    },
    staleTime: 7 * 24 * 60 * 60 * 1000,
    gcTime: 7 * 24 * 60 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div
        className={`animate-pulse bg-gradient-to-r from-neutral-200 via-neutral-100 to-neutral-200 bg-[length:200%_100%] ${className}`}
        style={{ backgroundSize: '200% 100%', animation: 'shimmer 1.5s infinite' }}
      />
    );
  }

  return (
    <Image
      src={imgUrl || fallbackUrl}
      alt={alt ?? title}
      width={800}
      height={500}
      unoptimized
      loading="lazy"
      decoding="async"
      className={`object-cover ${className}`}
    />
  );
}
