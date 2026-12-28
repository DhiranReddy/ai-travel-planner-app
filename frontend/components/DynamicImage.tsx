'use client';

import { useQuery } from '@tanstack/react-query';
import Image from 'next/image';
import { BedDouble, Bus, Landmark, ShoppingBag, Trees, UtensilsCrossed } from 'lucide-react';
import { imageService, sizedImageUrl } from '@/lib/image-service';

const CATEGORY_ICONS = {
  food: UtensilsCrossed,
  stay: BedDouble,
  transport: Bus,
  shopping: ShoppingBag,
  nature: Trees,
  sight: Landmark,
};

/** The kind of stop, read from its itinerary category or title; picks the icon a stop without a photo shows. */
export function categoryKind(category: string): keyof typeof CATEGORY_ICONS {
  const c = category.toLowerCase();
  if (/food|breakfast|lunch|dinner|meal|cafe|restaurant|drink|snack/.test(c)) return 'food';
  if (/hotel|stay|accommodation|lodging|check.?in|\brest\b/.test(c)) return 'stay';
  if (/transport|transfer|drive|flight|train|\bbus\b|commute|airport/.test(c)) return 'transport';
  if (/shop|market/.test(c)) return 'shopping';
  if (/nature|park|outdoor|hike|garden|beach|zoo|lake|waterfall/.test(c)) return 'nature';
  return 'sight';
}

function CategoryIcon({ category }: { category: string }) {
  const Icon = CATEGORY_ICONS[categoryKind(category)];
  return <Icon className="h-6 w-6" strokeWidth={1.75} />;
}

interface DynamicImageProps {
  /** Human-readable activity or place title */
  title: string;
  /** Trip destination used to build a more accurate search query */
  destination: string;
  alt?: string;
  className?: string;
  /** Width x Height hint passed to Unsplash Source URL when pre-resolving */
  size?: '400x300' | '800x500';
  /** An itinerary stop's category: with it, a stop without a photo shows a matching icon. */
  category?: string;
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
  category,
}: DynamicImageProps) {
  const query = imageService.buildQuery(title, destination);
  // A stop in a plan (its title isn't the destination itself) needs a photo of that stop.
  const isStop = Boolean(destination) && title.trim().toLowerCase() !== destination.trim().toLowerCase();

  const { data: imgUrl, isLoading } = useQuery({
    queryKey: ['external-image', isStop ? 'stop' : 'place', query],
    queryFn: async () => {
      try {
        const stop = isStop ? { place: title, near: destination } : undefined;
        return (await imageService.getImage(query, stop))?.url ?? null;
      } catch {
        return null;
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

  if (!imgUrl) {
    // No photo found: a stop shows what kind of place it is; a trip cover keeps a quiet brand tint.
    // Either beats an unrelated random stock photo.
    if (category !== undefined) {
      return (
        <div aria-hidden className={`grid place-items-center bg-signal/10 text-signal ${className}`}>
          <CategoryIcon category={category} />
        </div>
      );
    }
    return <div aria-hidden className={`bg-gradient-to-br from-signal via-signal-hover to-neutral-800 ${className}`} />;
  }

  return (
    <Image
      src={sizedImageUrl(imgUrl, size === '800x500' ? 960 : 500)}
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
