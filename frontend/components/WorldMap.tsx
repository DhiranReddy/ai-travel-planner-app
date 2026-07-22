'use client';

import { useMemo } from 'react';

// Simple SVG world map with key country paths
// Countries highlighted based on visited list (matched by ISO-3166 alpha-2 names or common names)

interface WorldMapProps {
  visitedCountries: string[];
}

// Mapping from common country names to their ISO code keys
const COUNTRY_NAME_MAP: Record<string, string> = {
  'united states': 'US', 'usa': 'US', 'america': 'US',
  'united kingdom': 'GB', 'uk': 'GB', 'england': 'GB',
  'france': 'FR', 'germany': 'DE', 'italy': 'IT', 'spain': 'ES',
  'portugal': 'PT', 'netherlands': 'NL', 'belgium': 'BE', 'switzerland': 'CH',
  'austria': 'AT', 'sweden': 'SE', 'norway': 'NO', 'denmark': 'DK',
  'finland': 'FI', 'poland': 'PL', 'czech republic': 'CZ', 'hungary': 'HU',
  'greece': 'GR', 'turkey': 'TR', 'russia': 'RU',
  'china': 'CN', 'japan': 'JP', 'south korea': 'KR', 'india': 'IN',
  'thailand': 'TH', 'vietnam': 'VN', 'indonesia': 'ID', 'malaysia': 'MY',
  'singapore': 'SG', 'philippines': 'PH', 'australia': 'AU', 'new zealand': 'NZ',
  'canada': 'CA', 'mexico': 'MX', 'brazil': 'BR', 'argentina': 'AR',
  'chile': 'CL', 'colombia': 'CO', 'peru': 'PE',
  'south africa': 'ZA', 'egypt': 'EG', 'nigeria': 'NG', 'kenya': 'KE',
  'morocco': 'MA', 'ethiopia': 'ET', 'tanzania': 'TZ', 'ghana': 'GH',
  'united arab emirates': 'AE', 'uae': 'AE', 'dubai': 'AE',
  'saudi arabia': 'SA', 'qatar': 'QA', 'kuwait': 'KW', 'bahrain': 'BH',
  'jordan': 'JO', 'israel': 'IL', 'iran': 'IR', 'iraq': 'IQ',
  'pakistan': 'PK', 'bangladesh': 'BD', 'sri lanka': 'LK', 'nepal': 'NP',
  'myanmar': 'MM', 'cambodia': 'KH', 'laos': 'LA',
  'bali': 'ID', 'tokyo': 'JP', 'paris': 'FR', 'london': 'GB',
  'dubai city': 'AE', 'rome': 'IT', 'barcelona': 'ES', 'amsterdam': 'NL',
};

// SVG paths for countries (simplified world map)
// Using a simplified Mercator-like projection
const COUNTRY_PATHS: Record<string, { path: string; label: string; cx: number; cy: number }> = {
  US:  { path: 'M 85 85 L 195 85 L 195 145 L 85 145 Z', label: 'USA', cx: 140, cy: 115 },
  CA:  { path: 'M 85 45 L 195 45 L 195 85 L 85 85 Z', label: 'Canada', cx: 140, cy: 65 },
  MX:  { path: 'M 100 145 L 175 145 L 155 175 L 115 175 Z', label: 'Mexico', cx: 137, cy: 160 },
  BR:  { path: 'M 155 175 L 215 175 L 215 240 L 160 245 L 145 215 Z', label: 'Brazil', cx: 185, cy: 210 },
  AR:  { path: 'M 155 240 L 200 240 L 195 285 L 165 285 Z', label: 'Argentina', cx: 177, cy: 262 },
  CO:  { path: 'M 140 170 L 165 170 L 165 195 L 140 195 Z', label: 'Colombia', cx: 152, cy: 182 },
  CL:  { path: 'M 155 240 L 170 240 L 165 290 L 152 290 Z', label: 'Chile', cx: 160, cy: 265 },
  PE:  { path: 'M 140 195 L 165 195 L 170 230 L 148 230 Z', label: 'Peru', cx: 155, cy: 212 },
  GB:  { path: 'M 268 65 L 280 65 L 280 90 L 268 90 Z', label: 'UK', cx: 274, cy: 77 },
  FR:  { path: 'M 278 88 L 298 88 L 298 108 L 278 108 Z', label: 'France', cx: 288, cy: 98 },
  ES:  { path: 'M 266 100 L 288 100 L 288 120 L 266 120 Z', label: 'Spain', cx: 277, cy: 110 },
  PT:  { path: 'M 260 100 L 270 100 L 270 120 L 260 120 Z', label: 'Portugal', cx: 265, cy: 110 },
  DE:  { path: 'M 295 75 L 315 75 L 315 100 L 295 100 Z', label: 'Germany', cx: 305, cy: 87 },
  IT:  { path: 'M 298 100 L 316 100 L 316 135 L 298 135 Z', label: 'Italy', cx: 307, cy: 117 },
  NL:  { path: 'M 288 68 L 300 68 L 300 80 L 288 80 Z', label: 'Netherlands', cx: 294, cy: 74 },
  BE:  { path: 'M 284 78 L 296 78 L 296 88 L 284 88 Z', label: 'Belgium', cx: 290, cy: 83 },
  CH:  { path: 'M 294 98 L 308 98 L 308 108 L 294 108 Z', label: 'Switzerland', cx: 301, cy: 103 },
  AT:  { path: 'M 308 92 L 328 92 L 328 104 L 308 104 Z', label: 'Austria', cx: 318, cy: 98 },
  GR:  { path: 'M 318 115 L 336 115 L 336 135 L 318 135 Z', label: 'Greece', cx: 327, cy: 125 },
  TR:  { path: 'M 330 100 L 370 100 L 370 120 L 330 120 Z', label: 'Turkey', cx: 350, cy: 110 },
  RU:  { path: 'M 320 35 L 530 35 L 530 90 L 320 90 Z', label: 'Russia', cx: 425, cy: 62 },
  PL:  { path: 'M 310 75 L 335 75 L 335 93 L 310 93 Z', label: 'Poland', cx: 322, cy: 84 },
  SE:  { path: 'M 300 35 L 320 35 L 320 75 L 300 75 Z', label: 'Sweden', cx: 310, cy: 55 },
  NO:  { path: 'M 285 28 L 310 28 L 310 65 L 285 65 Z', label: 'Norway', cx: 297, cy: 46 },
  DK:  { path: 'M 290 60 L 305 60 L 305 73 L 290 73 Z', label: 'Denmark', cx: 297, cy: 66 },
  EG:  { path: 'M 330 128 L 358 128 L 358 155 L 330 155 Z', label: 'Egypt', cx: 344, cy: 141 },
  MA:  { path: 'M 270 120 L 296 120 L 296 148 L 270 148 Z', label: 'Morocco', cx: 283, cy: 134 },
  ZA:  { path: 'M 318 230 L 355 230 L 355 268 L 318 268 Z', label: 'S. Africa', cx: 336, cy: 249 },
  NG:  { path: 'M 296 175 L 322 175 L 322 205 L 296 205 Z', label: 'Nigeria', cx: 309, cy: 190 },
  KE:  { path: 'M 348 188 L 372 188 L 372 215 L 348 215 Z', label: 'Kenya', cx: 360, cy: 201 },
  ET:  { path: 'M 345 168 L 375 168 L 375 195 L 345 195 Z', label: 'Ethiopia', cx: 360, cy: 181 },
  IN:  { path: 'M 428 118 L 468 118 L 468 175 L 428 175 Z', label: 'India', cx: 448, cy: 146 },
  CN:  { path: 'M 468 85 L 540 85 L 540 145 L 468 145 Z', label: 'China', cx: 504, cy: 115 },
  JP:  { path: 'M 550 90 L 568 90 L 568 125 L 550 125 Z', label: 'Japan', cx: 559, cy: 107 },
  KR:  { path: 'M 538 100 L 553 100 L 553 120 L 538 120 Z', label: 'South Korea', cx: 545, cy: 110 },
  TH:  { path: 'M 488 155 L 508 155 L 508 185 L 488 185 Z', label: 'Thailand', cx: 498, cy: 170 },
  VN:  { path: 'M 508 148 L 525 148 L 525 195 L 508 195 Z', label: 'Vietnam', cx: 516, cy: 171 },
  ID:  { path: 'M 502 195 L 570 195 L 570 220 L 502 220 Z', label: 'Indonesia', cx: 536, cy: 207 },
  MY:  { path: 'M 498 185 L 530 185 L 530 200 L 498 200 Z', label: 'Malaysia', cx: 514, cy: 192 },
  SG:  { path: 'M 512 197 L 520 197 L 520 204 L 512 204 Z', label: 'Singapore', cx: 516, cy: 200 },
  PH:  { path: 'M 538 155 L 558 155 L 558 195 L 538 195 Z', label: 'Philippines', cx: 548, cy: 175 },
  AU:  { path: 'M 500 230 L 578 230 L 578 290 L 500 290 Z', label: 'Australia', cx: 539, cy: 260 },
  NZ:  { path: 'M 580 265 L 600 265 L 600 300 L 580 300 Z', label: 'NZ', cx: 590, cy: 282 },
  AE:  { path: 'M 388 138 L 412 138 L 412 158 L 388 158 Z', label: 'UAE', cx: 400, cy: 148 },
  SA:  { path: 'M 356 128 L 396 128 L 396 162 L 356 162 Z', label: 'Saudi Arabia', cx: 376, cy: 145 },
  QA:  { path: 'M 392 143 L 402 143 L 402 155 L 392 155 Z', label: 'Qatar', cx: 397, cy: 149 },
  JO:  { path: 'M 348 120 L 365 120 L 365 138 L 348 138 Z', label: 'Jordan', cx: 356, cy: 129 },
  IL:  { path: 'M 340 118 L 352 118 L 352 132 L 340 132 Z', label: 'Israel', cx: 346, cy: 125 },
  PK:  { path: 'M 408 108 L 440 108 L 440 135 L 408 135 Z', label: 'Pakistan', cx: 424, cy: 121 },
  BD:  { path: 'M 465 130 L 480 130 L 480 148 L 465 148 Z', label: 'Bangladesh', cx: 472, cy: 139 },
  LK:  { path: 'M 448 178 L 458 178 L 458 192 L 448 192 Z', label: 'Sri Lanka', cx: 453, cy: 185 },
  NP:  { path: 'M 452 112 L 470 112 L 470 122 L 452 122 Z', label: 'Nepal', cx: 461, cy: 117 },
};

export default function WorldMap({ visitedCountries }: WorldMapProps) {
  const visitedSet = useMemo(() => {
    const codes = new Set<string>();
    visitedCountries.forEach((name) => {
      const lower = name.toLowerCase().trim();
      const code = COUNTRY_NAME_MAP[lower];
      if (code) codes.add(code);
      // Also try direct ISO code match
      const upper = name.toUpperCase().trim();
      if (COUNTRY_PATHS[upper]) codes.add(upper);
    });
    return codes;
  }, [visitedCountries]);

  const totalVisited = visitedSet.size;

  return (
    <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_25px_rgba(0,0,0,0.02)] p-6 sm:p-8 overflow-hidden">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold text-neutral-900">Countries Visited</h2>
          <p className="text-sm text-neutral-500 mt-0.5">
            {totalVisited > 0
              ? `${totalVisited} countr${totalVisited === 1 ? 'y' : 'ies'} explored`
              : 'Start traveling to light up the map!'}
          </p>
        </div>
        {totalVisited > 0 && (
          <div className="text-right">
            <p className="text-3xl font-black text-[#C05C38]">{totalVisited}</p>
            <p className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider">Countries</p>
          </div>
        )}
      </div>

      {/* World Map SVG */}
      <div className="relative w-full overflow-hidden rounded-2xl bg-gradient-to-b from-[#EBF4FF] to-[#D6EAF8]">
        <svg
          viewBox="0 0 650 320"
          className="w-full h-auto"
          style={{ minHeight: 200 }}
        >
          {/* Ocean background */}
          <rect width="650" height="320" fill="#DBEAFE" rx="16" />

          {/* Grid lines (latitude/longitude) */}
          {[80, 160, 240].map((y) => (
            <line key={`lat-${y}`} x1="0" y1={y} x2="650" y2={y}
              stroke="#B3D4F5" strokeWidth="0.5" strokeDasharray="4 4" />
          ))}
          {[130, 260, 390, 520].map((x) => (
            <line key={`lon-${x}`} x1={x} y1="0" x2={x} y2="320"
              stroke="#B3D4F5" strokeWidth="0.5" strokeDasharray="4 4" />
          ))}

          {/* Country shapes */}
          {Object.entries(COUNTRY_PATHS).map(([code, { path, label, cx, cy }]) => {
            const isVisited = visitedSet.has(code);
            return (
              <g key={code}>
                <path
                  d={path}
                  fill={isVisited ? '#C05C38' : '#CBD5E1'}
                  stroke={isVisited ? '#A84A28' : '#B0BAC7'}
                  strokeWidth="0.8"
                  opacity={isVisited ? 1 : 0.6}
                  className={isVisited ? 'drop-shadow-sm' : ''}
                  style={{
                    transition: 'fill 0.5s ease',
                    filter: isVisited ? 'drop-shadow(0 2px 4px rgba(192,92,56,0.4))' : 'none',
                  }}
                >
                  <title>{label}{isVisited ? ' ✓ Visited' : ''}</title>
                </path>
                {isVisited && (
                  <>
                    {/* Pulse ring for visited countries */}
                    <circle cx={cx} cy={cy} r="6" fill="none" stroke="#C05C38" strokeWidth="1.5" opacity="0.5">
                      <animate attributeName="r" values="5;10;5" dur="3s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.5;0;0.5" dur="3s" repeatCount="indefinite" />
                    </circle>
                    {/* Center dot */}
                    <circle cx={cx} cy={cy} r="3" fill="#fff" stroke="#C05C38" strokeWidth="1.5" />
                  </>
                )}
              </g>
            );
          })}

          {/* Legend */}
          <g transform="translate(10, 290)">
            <rect x="0" y="0" width="10" height="10" rx="2" fill="#C05C38" />
            <text x="14" y="9" fontSize="8" fill="#5a4f43" fontFamily="sans-serif">Visited</text>
            <rect x="60" y="0" width="10" height="10" rx="2" fill="#CBD5E1" opacity="0.6" />
            <text x="74" y="9" fontSize="8" fill="#5a4f43" fontFamily="sans-serif">Not yet</text>
          </g>
        </svg>
      </div>

      {/* Visited country tags */}
      {visitedSet.size > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {Array.from(visitedSet).map((code) => (
            <span
              key={code}
              className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#C05C38]/10 text-[#C05C38] border border-[#C05C38]/20"
            >
              {COUNTRY_PATHS[code]?.label || code}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
