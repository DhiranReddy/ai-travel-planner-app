'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import {
  Bell,
  Compass,
  Plane,
  BedDouble,
  Ticket,
  FileDown,
  Share2,
  Pencil,
  Lock,
  ShieldCheck,
  Globe,
  CircleCheck,
  Tag,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { tripService } from '@/lib/trip-service';
import { formatCurrency } from '@/lib/currency';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Image from 'next/image';

export default function TripReviewPage() {
  const params = useParams();
  const tripId = params?.id as string;
  const [isInsured, setIsInsured] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    logger.componentMount('TripReviewPage', { tripId });
    return () => logger.componentUnmount('TripReviewPage');
  }, [tripId]);

  const { data: trip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  const handleApplyPromo = () => {
    logger.userAction('Apply promo code', 'Promo code button', {
      component: 'TripReviewPage',
      code: promoCode,
    });
    toast.success('Promo code applied!');
  };

  const handleConfirmPayment = async () => {
    setIsLoading(true);
    logger.userAction('Confirm payment', 'Payment button', {
      component: 'TripReviewPage',
      tripId,
      insurance: isInsured,
    });
    // TODO: Integrate with payment gateway
    toast.success('Payment processed successfully!');
    setIsLoading(false);
  };

  if (!trip) return null;

  const estimatedCost = trip.budget || 5572;
  const insuranceCost = 48;
  const taxesFees = Math.floor(estimatedCost * 0.06);
  const totalCost = estimatedCost + (isInsured ? insuranceCost : 0) + taxesFees;

  return (
    <div className="min-h-screen bg-neutral-50">
      {/* Navigation */}
      <nav className="bg-white text-neutral-900 flex px-8 justify-between items-center h-16">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-amber-700 flex justify-center items-center">
            <Compass className="w-5 h-5" />
          </div>
          <span className="font-semibold text-lg">WandrAI</span>
        </div>
        <div className="flex items-center gap-4">
          <Bell className="w-5 h-5 text-neutral-900/70" />
          <Image
            src="https://images.unsplash.com/photo-1740252117070-7aa2955b25f8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=100&q=80"
            alt="User"
            width={36}
            height={36}
            unoptimized
            loading="lazy"
            className="w-9 h-9 rounded-full ring-2 ring-amber-700 object-cover"
          />
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-8 py-10">
        <div className="flex items-start gap-8">
          {/* Main Content */}
          <div className="flex-1 space-y-6">
            <div>
              <h1 className="font-semibold text-neutral-900 text-3xl mb-1">Review & Confirm Your Trip</h1>
              <p className="text-neutral-600 text-sm">
                {trip.destination} · {new Date(trip.start_date).toLocaleDateString()} – {new Date(trip.end_date).toLocaleDateString()} · Travelers
              </p>
            </div>

            {/* Flights Card */}
            <Card className="border border-neutral-200 bg-white rounded-2xl">
              <CardHeader className="border-b border-neutral-200">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-neutral-100 flex justify-center items-center">
                      <Plane className="w-5 h-5 text-amber-700" />
                    </div>
                    <span className="font-semibold text-neutral-900 text-base">Flights</span>
                  </div>
                  <button className="font-medium text-amber-700 text-sm flex items-center gap-1 hover:text-amber-800">
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                </div>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                <div className="flex justify-between items-center">
                  <div className="flex flex-col gap-1">
                    <span className="font-semibold text-neutral-900 text-sm">TAP Air Portugal · TP204</span>
                    <div className="text-neutral-600 text-sm flex items-center gap-3">
                      <span className="font-medium text-neutral-900">NYC</span>
                      <span className="text-xs">08:45</span>
                      <span>→</span>
                      <span className="font-medium text-neutral-900">{trip.destination}</span>
                      <span className="text-xs">20:10</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="inline-flex font-medium rounded-full bg-white text-neutral-900 text-xs px-2.5 py-0.5 mb-2">
                      Business
                    </span>
                    <div className="font-semibold text-neutral-900 text-base">${(estimatedCost * 0.44).toFixed(0)}</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Hotel Card */}
            <Card className="border border-neutral-200 bg-white rounded-2xl">
              <CardHeader className="border-b border-neutral-200">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-neutral-100 flex justify-center items-center">
                      <BedDouble className="w-5 h-5 text-amber-700" />
                    </div>
                    <span className="font-semibold text-neutral-900 text-base">Hotel</span>
                  </div>
                  <button className="font-medium text-amber-700 text-sm flex items-center gap-1 hover:text-amber-800">
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="flex gap-4">
                  <Image
                    src="https://images.unsplash.com/photo-1590490360182-c33d57733427?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=200&q=80"
                    alt="Hotel"
                    width={96}
                    height={96}
                    unoptimized
                    loading="lazy"
                    className="w-24 h-24 rounded-xl object-cover"
                  />
                  <div className="flex-1 space-y-2">
                    <div className="font-semibold text-neutral-900 text-sm">Luxury Boutique Hotel</div>
                    <div className="flex items-center gap-0.5">
                      {[...Array(5)].map((_, i) => (
                        <span key={i} className="text-amber-700">★</span>
                      ))}
                    </div>
                    <div className="text-neutral-600 text-xs">7 nights · Deluxe Suite</div>
                    <div className="text-neutral-600 text-xs flex items-center gap-1">
                      <span>$340 / night</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-neutral-600 text-xs mb-2">{trip.budget ? '$' + (trip.budget * 0.42).toFixed(0) : '$2,380'}</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Experiences Card */}
            <Card className="border border-neutral-200 bg-white rounded-2xl">
              <CardHeader className="border-b border-neutral-200">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-neutral-100 flex justify-center items-center">
                      <Ticket className="w-5 h-5 text-amber-700" />
                    </div>
                    <span className="font-semibold text-neutral-900 text-base">Experiences</span>
                  </div>
                  <button className="font-medium text-amber-700 text-sm flex items-center gap-1 hover:text-amber-800">
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                </div>
              </CardHeader>
              <CardContent className="pt-4 space-y-3">
                <div className="flex items-center gap-3 pb-3 border-b border-neutral-200">
                  <div className="w-11 h-11 rounded-lg bg-neutral-100 flex justify-center items-center flex-shrink-0">🍷</div>
                  <div className="flex-1">
                    <p className="font-medium text-neutral-900 text-sm">Wine Tasting Tour</p>
                    <p className="text-neutral-600 text-xs">Full-day experience</p>
                  </div>
                  <span className="font-semibold text-neutral-900 text-sm">$185</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-lg bg-neutral-100 flex justify-center items-center flex-shrink-0">🥾</div>
                  <div className="flex-1">
                    <p className="font-medium text-neutral-900 text-sm">Guided Hiking Tour</p>
                    <p className="text-neutral-600 text-xs">Half-day adventure</p>
                  </div>
                  <span className="font-semibold text-neutral-900 text-sm">$95</span>
                </div>
              </CardContent>
            </Card>

            {/* Promo Code */}
            <div className="flex gap-4">
              <div className="flex pl-4 pr-2 py-2 items-center flex-1 gap-2 bg-white border border-neutral-200 rounded-xl">
                <Tag className="w-4 h-4 text-neutral-600" />
                <input
                  placeholder="Promo code"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  className="bg-transparent outline-none text-neutral-900 text-sm flex-1"
                />
                <Button
                  onClick={handleApplyPromo}
                  className="rounded-lg bg-white text-neutral-900 text-sm px-4 h-9 hover:bg-white"
                >
                  Apply
                </Button>
              </div>
            </div>

            {/* Insurance */}
            <Card className="border border-neutral-200 bg-white rounded-2xl">
              <CardContent className="p-6">
                <div className="flex justify-between items-start gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 flex-shrink-0 rounded-xl bg-neutral-100 flex justify-center items-center">
                      <ShieldCheck className="w-5 h-5 text-amber-700" />
                    </div>
                    <div className="flex-1 space-y-0.5">
                      <span className="font-semibold text-neutral-900 text-sm">Add Travel Insurance</span>
                      <span className="text-neutral-600 text-xs">Protect your trip against cancellations, delays & medical emergencies. Just ${insuranceCost} for full coverage.</span>
                    </div>
                  </div>
                  <Switch checked={isInsured} onCheckedChange={setIsInsured} />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar Summary */}
          <div className="sticky top-8 w-105 flex flex-col gap-4">
            <Card className="border border-neutral-200 bg-white rounded-2xl">
              <CardHeader>
                <h2 className="font-semibold text-neutral-900 text-lg">Order Summary</h2>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-neutral-600">Flights (Business)</span>
                    <span className="font-medium text-neutral-900">${(estimatedCost * 0.44).toFixed(0)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-neutral-600">Hotel · 7 nights</span>
                    <span className="font-medium text-neutral-900">${(estimatedCost * 0.42).toFixed(0)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-neutral-600">Experiences</span>
                    <span className="font-medium text-neutral-900">$280</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-neutral-600">Taxes & fees</span>
                    <span className="font-medium text-neutral-900">${taxesFees}</span>
                  </div>
                  {isInsured && (
                    <div className="flex justify-between text-sm">
                      <span className="text-neutral-600">Travel Insurance</span>
                      <span className="font-medium text-neutral-900">${insuranceCost}</span>
                    </div>
                  )}
                </div>

                <div className="bg-neutral-200 h-px" />

                <div className="flex justify-between items-end">
                  <span className="font-medium text-neutral-600 text-sm">Total</span>
                  <span className="font-semibold text-neutral-900 text-3xl">${totalCost.toLocaleString()}</span>
                </div>

                <Button
                  onClick={handleConfirmPayment}
                  disabled={isLoading}
                  className="w-full h-12 bg-amber-700 text-neutral-900 hover:bg-amber-800 rounded-xl font-semibold text-base flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  {isLoading ? 'Processing...' : 'Confirm & Pay'}
                </Button>

                <div className="pt-2 space-y-2">
                  <div className="text-neutral-600 text-xs flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-neutral-500" />
                    <span>Secure encrypted payment</span>
                  </div>
                  <div className="text-neutral-600 text-xs flex items-center gap-2">
                    <CircleCheck className="w-4 h-4 text-neutral-500" />
                    <span>Free cancellation up to 48h</span>
                  </div>
                  <div className="text-neutral-600 text-xs flex items-center gap-2">
                    <Globe className="w-4 h-4 text-neutral-500" />
                    <span>24/7 worldwide support</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="text-amber-700/70 text-xs flex justify-center items-center gap-1.5">
              <span>✨ Powered by WandrAI</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
