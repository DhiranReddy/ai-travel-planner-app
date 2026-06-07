'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { logger } from '@/lib/logger';

const TRAVEL_STYLES = [
  { id: 'beach', emoji: '🏖', title: 'Beach & Coast', subtitle: 'Sun, sand & shores', icon: '🏖' },
  { id: 'mountains', emoji: '🏔', title: 'Mountains & Hiking', subtitle: 'Peaks & trails', icon: '🏔' },
  { id: 'culture', emoji: '🏛', title: 'Culture & History', subtitle: 'Museums & heritage', icon: '🏛' },
  { id: 'food', emoji: '🍽', title: 'Food & Culinary', subtitle: 'Flavors & tastings', icon: '🍽' },
  { id: 'shopping', emoji: '🛍', title: 'Shopping & City Life', subtitle: 'Boutiques & buzz', icon: '🛍' },
  { id: 'wellness', emoji: '🧘', title: 'Wellness & Retreats', subtitle: 'Spa & serenity', icon: '🧘' },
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

  const [selectedStyles, setSelectedStyles] = useState<string[]>(['culture']);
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
    // TODO: Save preferences to backend
    router.push(`/trips/${tripId}/questionnaires`);
  };

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-950">
      {/* Progress bar */}
      <div className="bg-neutral-200 w-full h-1.5">
        <div className="w-2/3 rounded-r-full bg-amber-700 h-full" />
      </div>

      <div className="flex flex-col justify-center items-center flex-1 w-full py-12">
        <div className="max-w-3xl w-full px-6 space-y-6">
          {/* Header */}
          <div className="flex justify-between items-center">
            <div className="font-medium text-neutral-600 text-sm flex items-center gap-2">
              <Compass className="w-4 h-4 text-amber-700" />
              <span>Step 2 of 3</span>
            </div>
            <span className="font-medium text-neutral-600 text-sm">Tell us how you travel</span>
          </div>

          {/* Main Card */}
          <Card className="shadow-lg rounded-3xl border-0 bg-white">
            <CardHeader className="text-center gap-2">
              <CardTitle className="font-serif text-neutral-900 text-4xl leading-10 tracking-tight">
                How do you love to travel?
              </CardTitle>
              <CardDescription className="text-neutral-600 text-base">
                We'll use this to craft itineraries that feel made for you.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-8">
              {/* Travel Styles Grid */}
              <div className="grid grid-cols-3 gap-4">
                {TRAVEL_STYLES.map(style => (
                  <button
                    key={style.id}
                    onClick={() => toggleStyle(style.id)}
                    className={`rounded-2xl border-2 p-6 text-left transition-all ${
                      selectedStyles.includes(style.id)
                        ? 'bg-amber-700/8 border-amber-700'
                        : 'bg-transparent border-neutral-200 hover:border-neutral-300'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="text-3xl mb-2">{style.emoji}</div>
                        <div className="font-semibold text-neutral-900 text-base">{style.title}</div>
                        <div className="text-neutral-600 text-xs">{style.subtitle}</div>
                      </div>
                      {selectedStyles.includes(style.id) && (
                        <Check className="w-5 h-5 text-amber-700" />
                      )}
                    </div>
                  </button>
                ))}
              </div>

              {/* Pace Selection */}
              <div className="space-y-3">
                <span className="font-semibold text-neutral-900 text-sm">Your ideal trip pace</span>
                <div className="rounded-full bg-neutral-100 flex p-1 items-center gap-2 w-fit">
                  {PACE_OPTIONS.map(pace => (
                    <button
                      key={pace.id}
                      onClick={() => setSelectedPace(pace.id)}
                      className={`transition-colors font-medium rounded-full text-sm px-6 py-2.5 ${
                        selectedPace === pace.id
                          ? 'bg-amber-700 text-white'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      {pace.label}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Footer Actions */}
          <div className="flex justify-between items-center gap-4 pt-2">
            <Link
              href={`/trips/${tripId}`}
              className="transition-colors font-medium text-neutral-600 text-sm flex items-center gap-2 hover:text-neutral-900"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </Link>
            <Button
              onClick={handleContinue}
              disabled={isLoading}
              className="shadow-md font-semibold rounded-full bg-amber-700 text-white hover:bg-amber-800 px-8 h-12 flex items-center gap-2"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>

          {/* Progress dots */}
          <div className="flex justify-center items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-neutral-300" />
            <span className="w-6 h-2 rounded-full bg-amber-700" />
            <span className="w-2 h-2 rounded-full bg-neutral-300" />
          </div>
        </div>
      </div>
    </div>
  );
}
