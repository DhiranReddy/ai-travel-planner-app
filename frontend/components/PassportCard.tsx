'use client';

import { type DigitalPassport, type PassportStamp } from '@/lib/passport-service';
import { Globe, MapPin, Stamp, Plane } from 'lucide-react';

interface PassportCardProps {
  passport: DigitalPassport;
  stamps: PassportStamp[];
}

/**
 * A premium, dark-gradient passport card designed to be exported as an image
 * for sharing on Instagram Stories (vertical), similar to Strava run summaries.
 */
export default function PassportCard({ passport, stamps }: PassportCardProps) {
  return (
    <div
      className="relative w-[400px] rounded-[32px] overflow-hidden select-none"
      style={{
        background: 'linear-gradient(165deg, #1A0F08 0%, #2E1E12 35%, #3D2A1A 65%, #1A0F08 100%)',
        aspectRatio: '9 / 16',
      }}
    >
      {/* Ambient glow effects */}
      <div className="absolute top-16 right-8 w-40 h-40 rounded-full bg-[#C05C38]/20 blur-[80px]" />
      <div className="absolute bottom-32 left-4 w-32 h-32 rounded-full bg-amber-500/10 blur-[60px]" />

      {/* Content */}
      <div className="relative z-10 flex flex-col h-full p-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#C05C38] flex items-center justify-center">
              <Plane className="w-4 h-4 text-white" />
            </div>
            <span className="text-white/50 text-[10px] font-bold tracking-[3px] uppercase">
              WandrAI
            </span>
          </div>
          <span className="text-white/30 text-[9px] font-mono tracking-wider uppercase">
            Digital Passport
          </span>
        </div>

        {/* User Info */}
        <div className="mt-6 mb-8">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#C05C38] to-amber-500 flex items-center justify-center text-lg font-bold text-white shadow-lg shadow-[#C05C38]/30">
              {passport.user_name?.charAt(0)?.toUpperCase() || 'W'}
            </div>
            <div>
              <h2 className="text-white font-bold text-lg leading-tight">{passport.user_name}</h2>
              <p className="text-white/40 text-[10px] font-semibold tracking-wider uppercase mt-0.5">
                World Traveler
              </p>
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3 mb-8">
          <StatBox
            value={passport.total_countries}
            label="Countries"
            icon={<Globe className="w-4 h-4" />}
            accent
          />
          <StatBox
            value={passport.total_cities}
            label="Cities"
            icon={<MapPin className="w-4 h-4" />}
          />
          <StatBox
            value={passport.total_trips}
            label="Trips"
            icon={<Plane className="w-4 h-4" />}
          />
          <StatBox
            value={passport.total_stamps}
            label="Stamps"
            icon={<Stamp className="w-4 h-4" />}
          />
        </div>

        {/* Countries List */}
        {passport.countries_visited.length > 0 && (
          <div className="mb-6">
            <p className="text-white/30 text-[9px] font-bold tracking-[2px] uppercase mb-2">
              Countries Visited
            </p>
            <div className="flex flex-wrap gap-1.5">
              {passport.countries_visited.slice(0, 8).map((country) => (
                <span
                  key={country}
                  className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-white/70 text-[10px] font-semibold"
                >
                  {country}
                </span>
              ))}
              {passport.countries_visited.length > 8 && (
                <span className="px-2.5 py-1 rounded-full bg-[#C05C38]/20 border border-[#C05C38]/30 text-[#C05C38] text-[10px] font-bold">
                  +{passport.countries_visited.length - 8} more
                </span>
              )}
            </div>
          </div>
        )}

        {/* Photo Grid — fills remaining space */}
        <div className="flex-1 flex flex-col justify-end">
          {stamps.length > 0 && (
            <div className="mb-4">
              <p className="text-white/30 text-[9px] font-bold tracking-[2px] uppercase mb-2">
                Recent Stamps
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {stamps.slice(0, 9).map((stamp) => (
                  <div
                    key={stamp.id}
                    className="relative aspect-square rounded-xl overflow-hidden"
                  >
                    <img
                      src={stamp.image_url.startsWith('http') ? stamp.image_url : `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'}${stamp.image_url}`}
                      alt={stamp.location_name || 'Stamp'}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                    <div className="absolute bottom-1 left-1.5 right-1">
                      <p className="text-white text-[7px] font-bold truncate">
                        {stamp.city || stamp.country || ''}
                      </p>
                    </div>
                  </div>
                ))}
                {/* Fill remaining grid cells with placeholder */}
                {stamps.length < 9 && Array.from({ length: Math.max(0, 6 - stamps.length) }).map((_, i) => (
                  <div
                    key={`empty-${i}`}
                    className="aspect-square rounded-xl bg-white/5 border border-white/5 flex items-center justify-center"
                  >
                    <Stamp className="w-3 h-3 text-white/10" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between pt-4 border-t border-white/5">
            <span className="text-white/20 text-[8px] font-mono tracking-wider">
              wandrai.com
            </span>
            <div className="flex items-center gap-1">
              <div className="w-1 h-1 rounded-full bg-emerald-400" />
              <span className="text-emerald-400/60 text-[8px] font-bold">
                GPS VERIFIED
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


function StatBox({
  value,
  label,
  icon,
  accent = false,
}: {
  value: number;
  label: string;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl p-4 ${
        accent
          ? 'bg-gradient-to-br from-[#C05C38]/20 to-[#C05C38]/5 border border-[#C05C38]/20'
          : 'bg-white/5 border border-white/5'
      }`}
    >
      <div className={`mb-2 ${accent ? 'text-[#C05C38]' : 'text-white/30'}`}>
        {icon}
      </div>
      <p className="text-white text-2xl font-bold leading-none mb-0.5">{value}</p>
      <p className={`text-[10px] font-semibold tracking-wider uppercase ${accent ? 'text-[#C05C38]/70' : 'text-white/30'}`}>
        {label}
      </p>
    </div>
  );
}
