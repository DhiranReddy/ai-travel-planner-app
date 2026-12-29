import { OG_SIZE, siteCard } from '@/lib/og';

export const alt = 'WandrAI: plan less, wander more';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function Image() {
  return siteCard();
}
