'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { logger } from '@/lib/logger';

const TRAVEL_STYLES = [
  { id: 'beach', emoji: '🏖️', title: 'Beach & Coast', subtitle: 'Sun, sand & shores' },
  { id: 'mountains', emoji: '🏔️', title: 'Mountains & Hiking', subtitle: 'Peaks & trails' },
  { id: 'culture', emoji: '🏛️', title: 'Culture & History', subtitle: 'Museums & heritage' },
  { id: 'food', emoji: '🍽️', title: 'Food & Culinary', subtitle: 'Flavors & tastings' },
  { id: 'shopping', emoji: '🛍️', title: 'Shopping & City Life', subtitle: 'Boutiques & buzz' },
  { id: 'wellness', emoji: '🧘‍♀️', title: 'Wellness & Retreats', subtitle: 'Spa & serenity' },
];

const PACE_OPTIONS = [
  { id: 'relaxed', label: 'Relaxed' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'active', label: 'Action-Packed' },
];

export default function TravelPreferencesPage() {
  const router = useRouter();
  const params = useParams();
  const tripId = params?.id as string;

  // Pre-select 'beach' and 'culture' to exactly match Image 1 preview
  const [selectedStyles, setSelectedStyles] = useState<string[]>(['beach', 'culture']);
  const [selectedPace, setSelectedPace] = useState('balanced');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    logger.componentMount('TravelPreferencesPage');
    return () => logger.componentUnmount('TravelPreferencesPage');
  }, []);

  const toggleStyle = (styleId: string) => {
    setSelectedStyles(prev =>
      prev.includes(styleId)
        ? prev.filter(id => id !== styleId)
        : [...prev, styleId]
    );
  };

  const handleContinue = async () => {
    setIsLoading(true);
    logger.userAction('Travel preferences submitted', 'Preferences form', {
      component: 'TravelPreferencesPage',
      styles: selectedStyles,
      pace: selectedPace,
    });
    
    // Simulate updating trip preferences and navigate to questionnaires
    try {
      router.push(`/trips/${tripId}/questionnaires`);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-neutral-950 font-sans flex flex-col justify-start items-center">
      {/* Step Progress line at the very top */}
      <div className="bg-neutral-200/60 w-full h-1.5">
        <div className="w-2/3 bg-[#C05C38] h-full transition-all duration-300" />
      </div>

      <div className="max-w-3xl w-full px-6 py-12 space-y-6">
        {/* Header Metadata */}
        <div className="flex justify-between items-center text-sm font-medium text-neutral-500">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#C05C38]" />
            <span>Step 2 of 3</span>
          </div>
          <span>Tell us how you travel</span>
        </div>

        {/* Form Card */}
        <Card className="shadow-[0_20px_60px_rgba(87,72,53,0.06)] rounded-3xl border-0 bg-white p-4">
          <CardHeader className="text-center gap-1.5 pt-8">
            <CardTitle className="font-serif text-neutral-900 text-[2.5rem] leading-[2.75rem] font-semibold tracking-tight">
              How do you love to travel?
            </CardTitle>
            <CardDescription className="text-neutral-500 text-base">
              We&apos;ll use this to craft itineraries that feel made for you.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-10 pt-4 pb-8">
            {/* Travel Styles Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {TRAVEL_STYLES.map(style => {
                const isSelected = selectedStyles.includes(style.id);
                return (
                  <button
                    key={style.id}
                    onClick={() => toggleStyle(style.id)}
                    className={`rounded-2xl border-2 p-5 text-left transition-all duration-200 ${
                      isSelected
                        ? 'bg-[#C05C38]/5 border-[#C05C38] shadow-sm'
                        : 'bg-transparent border-neutral-100 hover:border-neutral-200'
                    }`}
                  >
                    <div className="flex justify-between items-center gap-3">
                      <div className="space-y-1">
                        <div className="text-3xl mb-3">{style.emoji}</div>
                        <div className="font-semibold text-neutral-900 text-[1.05rem]">{style.title}</div>
                        <div className="text-neutral-500 text-xs font-normal">{style.subtitle}</div>
                      </div>
                      {isSelected && (
                        <Check className="w-5 h-5 text-[#C05C38] flex-shrink-0 self-center" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Pace Selection */}
            <div className="space-y-4 pt-4 border-t border-neutral-100/60">
              <div className="font-semibold text-neutral-900 text-sm">Your ideal trip pace</div>
              
              <div className="rounded-full bg-neutral-100/80 flex p-1 items-center gap-1 w-fit border border-neutral-200/20">
                {PACE_OPTIONS.map(pace => {
                  const isSelected = selectedPace === pace.id;
                  return (
                    <button
                      key={pace.id}
                      onClick={() => setSelectedPace(pace.id)}
                      className={`transition-all duration-200 font-medium rounded-full text-sm px-6 py-2.5 ${
                        isSelected
                          ? 'bg-[#C05C38] text-neutral-900 shadow-md'
                          : 'text-neutral-500 hover:text-neutral-800'
                      }`}
                    >
                      {pace.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Navigation Actions */}
        <div className="flex justify-between items-center pt-2">
          <Link
            href={`/trips/${tripId}`}
            className="transition-colors font-semibold text-neutral-500 text-sm flex items-center gap-2 hover:text-neutral-900"
          >
            <ArrowLeft className="w-4 h-4 text-neutral-500" />
            Back
          </Link>
          
          <Button
            onClick={handleContinue}
            disabled={isLoading}
            className="shadow-lg shadow-orange-700/10 font-semibold rounded-full bg-[#C05C38] text-neutral-900 hover:bg-[#A84A28] px-8 h-12 flex items-center gap-2 transition"
          >
            Continue
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>

        {/* Progress dots at the very bottom */}
        <div className="flex justify-center items-center gap-2 pt-4">
          <span className="w-2 h-2 rounded-full bg-neutral-300" />
          <span className="w-6 h-2 rounded-full bg-[#C05C38] transition-all" />
          <span className="w-2 h-2 rounded-full bg-neutral-300" />
        </div>
      </div>
    </div>
  );
}
