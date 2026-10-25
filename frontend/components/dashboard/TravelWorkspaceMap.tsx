import Link from 'next/link';
import { MapPin, Plus, Search, Sparkles } from 'lucide-react';

interface TravelWorkspaceMapProps {
  origin: string;
  destination: string;
}

export function TravelWorkspaceMap({ origin, destination }: TravelWorkspaceMapProps) {
  return (
    <div className="relative h-full min-h-[360px] overflow-hidden bg-[#efefea]" aria-label={`Route map from ${origin} to ${destination}`}>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1000 760" preserveAspectRatio="xMidYMid slice" role="img">
        <title>Stylized route from {origin} to {destination}</title>
        <rect width="1000" height="760" fill="#efefea" />
        <g fill="#e2e2dc" opacity=".9">
          <path d="M-40 90 130 22l117 65 148-44 85 103-71 99-133 27-57 108-178-34Z" />
          <path d="m612-25 175 66 55 108 175 30 32 207-119 61-31 166-156 63-95-93 55-116-82-133 53-119-96-103Z" />
          <path d="m-44 484 179-62 99 77 171-46 76 115-67 159-218 70-220-85Z" />
        </g>
        <g fill="none" stroke="#d3d3cc" strokeWidth="5" opacity=".85">
          <path d="M-20 158C164 94 250 162 421 117s322-47 612 15" />
          <path d="M-40 377c177-42 301 56 445 3s282-87 635-22" />
          <path d="M73 788c34-188 188-229 260-377S365 147 466-23" />
          <path d="M451 782c72-159 38-251 149-356s213-142 238-465" />
          <path d="M721 790c-17-171 65-246 183-310" />
        </g>
        <g fill="none" stroke="#ddddD6" strokeWidth="2">
          <path d="M40 267c166-54 247 25 391-22s253-84 508-41" />
          <path d="M24 585c152-48 262-17 388-82s331-31 592 30" />
          <path d="M190 3c-2 158 81 244 21 373s-38 253 10 384" />
          <path d="M807 4c-51 152-24 263-94 350s-32 251 26 404" />
        </g>
        <path d="M190 603 C 218 527, 178 472, 298 430 S 363 306, 474 299 S 555 199, 692 162 S 795 115, 832 92" fill="none" stroke="#34322f" strokeWidth="5" strokeDasharray="11 13" strokeLinecap="round" />
        <path d="M190 603 C 247 650, 339 657, 394 606" fill="none" stroke="#292928" strokeWidth="6" strokeLinecap="round" />
        <circle cx="190" cy="603" r="11" fill="#292928" />
        <circle cx="832" cy="92" r="12" fill="#292928" />
        <circle cx="832" cy="92" r="22" fill="none" stroke="#292928" strokeOpacity=".16" strokeWidth="10" />
      </svg>

      <div className="absolute left-5 top-5 right-5 flex items-start justify-between gap-3 md:left-8 md:top-7 md:right-8">
        <div>
          <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1 text-[10px] font-bold uppercase tracking-[.14em] text-[#777] backdrop-blur"><Sparkles className="h-3 w-3 text-[#292928]" /> Your route</span>
          <h2 className="flex items-center gap-2 text-2xl font-semibold tracking-[-.04em] text-[#292928] md:text-4xl"><MapPin className="h-7 w-7 fill-[#292928] md:h-9 md:w-9" />{destination}</h2>
        </div>
        <div className="flex gap-2">
          <Link href="/explore" className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-[#292928] shadow-sm" aria-label="Explore destinations"><Search className="h-[18px] w-[18px]" /></Link>
          <Link href="/trips/new" className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-[#292928] shadow-sm" aria-label="Plan a new trip"><Plus className="h-[18px] w-[18px]" /></Link>
        </div>
      </div>

      <span className="absolute bottom-[19%] left-[13%] max-w-[150px] truncate rounded-full bg-white px-3 py-1.5 text-xs font-semibold shadow-sm">{origin}</span>
    </div>
  );
}
