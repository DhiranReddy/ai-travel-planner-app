'use client';

import { useState } from 'react';
import { format } from 'date-fns';
import { type DigitalPassport, type PassportStamp } from '@/lib/passport-service';
import { Globe, MapPin, Stamp, Plane, ShieldCheck, FileText, Calendar, BookOpen, Lock } from 'lucide-react';

interface PassportCardProps {
  passport: DigitalPassport;
  stamps: PassportStamp[];
}

/**
 * An ultra-premium, interactive 3D travel passport booklet.
 * Closes into a dark-leather gold-foil cover.
 * Opens into a double-page spread: Left is Traveler Info, Right is Visa Stamp Page.
 */
export default function PassportCard({ passport, stamps }: PassportCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isOpen) return; // Disable tilt when open for easier reading
    const card = e.currentTarget;
    const box = card.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    setTilt({ x: x * 15, y: -y * 15 });
  };

  const handleMouseEnter = () => {
    if (!isOpen) setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    setTilt({ x: 0, y: 0 });
  };

  // Generate a random retro stamp color/shape based on stamp data
  const getStampStyle = (index: number) => {
    const shapes = ['rounded-full', 'rounded-2xl', 'polygon-hex', 'polygon-tri'];
    const colors = [
      'border-rose-600/70 text-rose-600/70 bg-rose-50/10',
      'border-indigo-600/70 text-indigo-600/70 bg-indigo-50/10',
      'border-emerald-600/70 text-emerald-600/70 bg-emerald-50/10',
      'border-amber-600/70 text-amber-600/70 bg-amber-50/10',
      'border-purple-600/70 text-purple-600/70 bg-purple-50/10'
    ];
    const shape = shapes[index % shapes.length];
    const color = colors[index % colors.length];
    const rotation = ((index % 5) - 2) * 12; // rotate -24 to 24 deg
    return { shape, color, rotation };
  };

  return (
    <div className="perspective-[1500px] select-none py-6 flex justify-center items-center w-full">
      <div
        onClick={() => setIsOpen(!isOpen)}
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`relative transition-all duration-700 ease-in-out cursor-pointer ${
          isOpen 
            ? 'w-[760px] h-[520px] rounded-[24px] shadow-[0_30px_60px_rgba(0,0,0,0.4)]' 
            : 'w-[360px] h-[520px] rounded-[32px] shadow-[0_20px_50px_rgba(0,0,0,0.5)]'
        } overflow-hidden border border-[#3D2A1A]/30`}
        style={{
          transform: !isOpen && isHovered 
            ? `rotateY(${tilt.x}deg) rotateX(${tilt.y}deg) scale(1.03)` 
            : 'rotateY(0deg) rotateX(0deg) scale(1)',
          transformStyle: 'preserve-3d',
        }}
      >
        {/* CLOSED COVER MODE */}
        {!isOpen ? (
          <div className="absolute inset-0 flex flex-col h-full p-8 justify-between text-center select-none"
            style={{
              background: 'radial-gradient(circle at 50% 0%, #3D2616 0%, #1E120A 75%, #0A0402 100%)',
            }}
          >
            {/* Leather texture overlay */}
            <div 
              className="absolute inset-0 opacity-[0.04] mix-blend-overlay pointer-events-none" 
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`
              }}
            />

            {/* Gold Border lining */}
            <div className="absolute inset-4 rounded-[24px] border border-[#C08A3E]/20 pointer-events-none" />

            {/* Cover header */}
            <div className="flex justify-between items-center z-10">
              <span className="bg-gradient-to-r from-[#E9C38B] to-[#C08A3E] bg-clip-text text-transparent text-[10px] font-extrabold tracking-[4px] uppercase">
                WandrAI
              </span>
              <span className="text-[#E9C38B]/50 text-[8px] font-mono tracking-widest uppercase">
                Global Card
              </span>
            </div>

            {/* Emblem */}
            <div className="flex flex-col items-center justify-center my-auto gap-4 z-10">
              <div className="relative w-24 h-24 flex items-center justify-center border border-[#C08A3E]/30 rounded-full p-4">
                <div className="absolute inset-1.5 rounded-full border border-dashed border-[#C08A3E]/30" />
                <Globe className="w-14 h-14 text-[#E9C38B] animate-[spin_60s_linear_infinite]" />
              </div>
              <div>
                <h1 className="font-serif text-[#E9C38B] text-2xl font-bold tracking-[8px] uppercase">
                  PASSPORT
                </h1>
                <p className="text-[#E9C38B]/40 text-[9px] font-mono tracking-[4px] uppercase mt-2">
                  Digital Traveler Booklet
                </p>
              </div>
            </div>

            {/* Bottom guide */}
            <div className="z-10 flex flex-col items-center gap-1.5">
              <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-white/40 animate-bounce">
                <BookOpen className="w-4 h-4" />
              </div>
              <span className="text-white/30 text-[9px] font-semibold tracking-wider uppercase">
                Click to Open Booklet
              </span>
            </div>
          </div>
        ) : (
          /* OPENED DOUBLE-PAGE SPREAD MODE */
          <div className="absolute inset-0 flex flex-col lg:flex-row h-full w-full bg-[#F4EFEA] relative select-none">
            
            {/* Center Spine Shadow / Fold lines */}
            <div className="hidden lg:block absolute left-1/2 top-0 bottom-0 w-8 -ml-4 bg-gradient-to-r from-black/10 via-black/0 to-black/10 z-20 pointer-events-none" />
            <div className="hidden lg:block absolute left-1/2 top-0 bottom-0 w-[2px] -ml-[1px] bg-neutral-400/40 z-20 pointer-events-none" />

            {/* LEFT PAGE: PERSONAL INFORMATION & STATS */}
            <div className="flex-1 h-full p-6 sm:p-8 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-neutral-300/60 bg-[#F2EDE7] relative overflow-hidden">
              {/* Subtle background security line pattern */}
              <div className="absolute inset-0 opacity-[0.05] pointer-events-none bg-[radial-gradient(#1e1e1e_1px,transparent_1px)] [background-size:16px_16px]" />
              
              <div className="relative z-10 space-y-5">
                {/* Page header */}
                <div className="flex justify-between items-center border-b border-neutral-300/80 pb-2.5">
                  <span className="text-neutral-500 font-mono text-[9px] tracking-widest uppercase">Traveler Card ID</span>
                  <span className="text-[#C05C38] font-serif italic text-xs font-bold">WandrAI Official</span>
                </div>

                {/* ID Photo and Main Meta Grid */}
                <div className="grid grid-cols-[100px_1fr] gap-4">
                  {/* Photo frame */}
                  <div className="relative w-[100px] h-[125px] rounded-lg bg-neutral-200 border-2 border-neutral-300 shadow-inner overflow-hidden flex items-center justify-center">
                    {/* User initial as photo */}
                    <div className="w-full h-full bg-gradient-to-tr from-neutral-800 to-neutral-700 flex flex-col items-center justify-center text-4xl font-extrabold text-white relative">
                      {passport.user_name?.charAt(0)?.toUpperCase() || 'W'}
                      <div className="absolute inset-0 bg-blue-500/10 mix-blend-color" />
                      <div className="absolute bottom-1 right-1 flex items-center gap-0.5 bg-emerald-500 text-white text-[7px] font-bold px-1 py-0.5 rounded-sm">
                        ACTIVE
                      </div>
                    </div>
                    {/* Retro watermark overlapping the photo */}
                    <div className="absolute -bottom-2 -left-2 w-10 h-10 border border-emerald-600/30 rounded-full flex items-center justify-center text-[5px] text-emerald-600/30 font-bold rotate-12">
                      VERIFIED
                    </div>
                  </div>

                  {/* Traveler info lines */}
                  <div className="space-y-2 text-xs">
                    <div>
                      <p className="text-[8px] text-neutral-400 font-mono tracking-wider uppercase">Surname</p>
                      <p className="font-bold text-neutral-800 text-sm tracking-wide">
                        {passport.user_name?.split(' ')[1] || passport.user_name || 'Traveler'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[8px] text-neutral-400 font-mono tracking-wider uppercase">Given Name</p>
                      <p className="font-semibold text-neutral-700">
                        {passport.user_name?.split(' ')[0] || 'World'}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <p className="text-[8px] text-neutral-400 font-mono tracking-wider uppercase">Nationality</p>
                        <p className="font-bold text-neutral-700 text-[10px]">GLOBETROTTER</p>
                      </div>
                      <div>
                        <p className="text-[8px] text-neutral-400 font-mono tracking-wider uppercase">Passport No.</p>
                        <p className="font-mono font-bold text-neutral-800 text-[10px]">WNDR-{passport.id ? passport.id.slice(-6).toUpperCase() : '0028A'}</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Traveler Stats Grid (Passport Theme) */}
                <div className="grid grid-cols-4 gap-2 bg-neutral-100/60 border border-neutral-300/30 rounded-xl p-3 shadow-inner">
                  <div className="text-center">
                    <p className="text-[7px] text-neutral-400 font-bold uppercase tracking-wider">Countries</p>
                    <p className="text-lg font-black text-neutral-800 mt-0.5">{passport.total_countries}</p>
                  </div>
                  <div className="text-center border-l border-neutral-200">
                    <p className="text-[7px] text-neutral-400 font-bold uppercase tracking-wider">Cities</p>
                    <p className="text-lg font-black text-neutral-800 mt-0.5">{passport.total_cities}</p>
                  </div>
                  <div className="text-center border-l border-neutral-200">
                    <p className="text-[7px] text-neutral-400 font-bold uppercase tracking-wider">Trips</p>
                    <p className="text-lg font-black text-neutral-800 mt-0.5">{passport.total_trips}</p>
                  </div>
                  <div className="text-center border-l border-neutral-200">
                    <p className="text-[7px] text-neutral-400 font-bold uppercase tracking-wider">Stamps</p>
                    <p className="text-lg font-black text-neutral-800 mt-0.5">{passport.total_stamps}</p>
                  </div>
                </div>
              </div>

              {/* Bottom signature and barcode */}
              <div className="relative z-10 space-y-3">
                <div className="flex justify-between items-end border-b border-neutral-300 pb-1">
                  <span className="text-[7px] text-neutral-400 font-mono tracking-widest uppercase">Signature of Holder</span>
                  <span className="font-serif italic text-sm text-neutral-800">{passport.user_name}</span>
                </div>
                <div className="flex justify-center">
                  {/* Digital Barcode pattern */}
                  <div className="w-full flex flex-col items-center">
                    <div className="w-4/5 h-6 flex gap-[1px]">
                      {Array.from({ length: 48 }).map((_, i) => {
                        const w = (i % 3 === 0 || i % 8 === 0) ? 'w-[3px]' : 'w-[1px]';
                        const bg = i % 6 === 0 ? 'bg-transparent' : 'bg-neutral-800';
                        return <div key={i} className={`${w} h-full ${bg}`} />;
                      })}
                    </div>
                    <span className="text-[6px] text-neutral-400 font-mono tracking-[4px] mt-1">WANDRAI-MEMBER-CARD</span>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT PAGE: DYNAMIC INK VISA STAMPS */}
            <div className="flex-1 h-full p-6 sm:p-8 flex flex-col justify-between bg-[#FAF7F2] relative overflow-hidden">
              {/* Guilloche/Security paper lines background */}
              <div className="absolute inset-0 opacity-[0.03] pointer-events-none"
                style={{
                  backgroundImage: `radial-gradient(ellipse at center, transparent 0%, transparent 55%, #1e1e1e 56%, #1e1e1e 100%)`,
                  backgroundSize: '30px 30px'
                }}
              />

              <div className="relative z-10 h-full flex flex-col justify-between">
                <div>
                  {/* Page header */}
                  <div className="flex justify-between items-center border-b border-neutral-300/80 pb-2.5 mb-6">
                    <span className="text-neutral-500 font-mono text-[9px] tracking-widest uppercase">Visas & Entry Stamps</span>
                    <span className="text-neutral-400 font-mono text-[9px]">Page 2</span>
                  </div>

                  {/* Stamp grid */}
                  {stamps.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center opacity-60">
                      <div className="w-12 h-12 rounded-full border-2 border-dashed border-neutral-400 flex items-center justify-center text-neutral-400 mb-2">
                        <Stamp className="w-5 h-5" />
                      </div>
                      <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider">No Visa Stamps</p>
                      <p className="text-[9px] text-neutral-400 max-w-[160px] mt-1">
                        Collect GPS verified stamps from your trips to fill this page.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-3">
                      {stamps.slice(0, 6).map((stamp, idx) => {
                        const style = getStampStyle(idx);
                        return (
                          <div
                            key={stamp.id}
                            style={{ transform: `rotate(${style.rotation}deg)` }}
                            className={`flex flex-col items-center justify-center border-2 border-dashed p-2 text-center aspect-[4/3] relative mix-blend-multiply transition-transform hover:scale-105 select-none ${style.shape} ${style.color}`}
                          >
                            <span className="text-[7px] font-black uppercase tracking-wider truncate max-w-full">
                              {stamp.city || stamp.location_name || 'ARRIVED'}
                            </span>
                            <span className="text-[6px] font-bold font-mono my-0.5">
                              {stamp.date_taken ? format(new Date(stamp.date_taken), 'dd.MM.yy') : '07.07.26'}
                            </span>
                            <span className="text-[5px] font-bold tracking-widest text-neutral-400/80">
                              {stamp.country || 'ENTRY'}
                            </span>
                            {/* Inner border line inside stamp */}
                            <div className="absolute inset-1 rounded-inherit border border-[#ffffff]/10 pointer-events-none" />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Return toggle guide */}
                <div className="border-t border-neutral-200 pt-4 flex items-center justify-between text-neutral-400">
                  <span className="text-[8px] font-mono tracking-widest uppercase">wandrai.com</span>
                  <span className="text-[8px] font-bold hover:text-neutral-600 transition flex items-center gap-1">
                    Click to Close <Plane className="w-3 h-3 rotate-90" />
                  </span>
                </div>
              </div>
            </div>

          </div>
        )}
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
      className={`rounded-xl p-3 border transition-colors ${
        accent
          ? 'bg-gradient-to-br from-[#C08A3E]/10 to-transparent border-[#C08A3E]/20'
          : 'bg-[#FAF6EE]/5 border-[#FAF6EE]/5'
      }`}
    >
      <div className={`mb-1.5 ${accent ? 'text-[#E9C38B]' : 'text-[#FAF6EE]/30'}`}>
        {icon}
      </div>
      <p className="text-[#FAF6EE] text-xl font-bold leading-none mb-0.5">{value}</p>
      <p className={`text-[9px] font-bold tracking-wider uppercase ${accent ? 'text-[#E9C38B]/80' : 'text-[#FAF6EE]/30'}`}>
        {label}
      </p>
    </div>
  );
}
