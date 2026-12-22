'use client';

import { useEffect } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import type { TripMapLocation } from '@/lib/maps-service';
import L from 'leaflet';
import { CATEGORY_HEX } from '@/lib/category-colors';

interface TripLocationsMapProps {
  locations: TripMapLocation[];
  /** Fill the positioned parent edge to edge (no frame, no legend). */
  fill?: boolean;
  /** Height of the framed (non-fill) map. */
  heightClass?: string;
  /** Show the stay/activity/dining key on the framed map. */
  legend?: boolean;
  /** Places are still being looked up (more pins coming). */
  pending?: boolean;
}

function FitBounds({ locations, reserveLeft = 0 }: { locations: TripMapLocation[]; reserveLeft?: number }) {
  const map = useMap();

  // Re-fit only when the coordinates change, not on every parent render (that undid the user's pan/zoom).
  const pointsKey = locations
    .filter((loc) => typeof loc.latitude === 'number' && typeof loc.longitude === 'number')
    .map((loc) => `${loc.latitude},${loc.longitude}`)
    .join('|');

  useEffect(() => {
    const points = pointsKey
      ? pointsKey.split('|').map((p) => p.split(',').map(Number) as [number, number])
      : [];

    if (points.length === 0) {
      map.setView([20, 0], 2);
      return;
    }

    // reserveLeft: share of the width covered by panels; keep markers in the visible part.
    const left = Math.round(map.getSize().x * reserveLeft);
    if (points.length === 1) {
      map.setView(points[0], 12);
      if (left) map.panBy([-left / 2, 0], { animate: false });
      return;
    }

    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, { paddingTopLeft: [24 + left, 24], paddingBottomRight: [24, 24] });
  }, [pointsKey, map, reserveLeft]);

  return null;
}

// The trip's destination itself: the brand forest, so it reads as the anchor, not a stop.
const DESTINATION_HEX = '#0b2e28';

const LEGEND = [
  { label: 'Destination', hex: DESTINATION_HEX },
  { label: 'Stay / Base', hex: CATEGORY_HEX.accommodation },
  { label: 'Activity', hex: CATEGORY_HEX.activities },
  { label: 'Dining', hex: CATEGORY_HEX.food },
];

const getMarkerColor = (kind?: string) => {
  switch (kind?.toLowerCase()) {
    case 'stamp':
      return '#0f5246'; // Signal green for passport stamps
    case 'destination':
      return DESTINATION_HEX;
    case 'day_destination':
    case 'hotel':
    case 'accommodation':
      return CATEGORY_HEX.accommodation;
    case 'restaurant':
    case 'food':
    case 'dining':
      return CATEGORY_HEX.food;
    case 'activity':
    case 'attraction':
      return CATEGORY_HEX.activities;
    default:
      return CATEGORY_HEX.other;
  }
};

export default function TripLocationsMap({ locations, fill = false, heightClass = 'h-[420px]', legend = true, pending = false }: TripLocationsMapProps) {
  const markerLocations = locations.filter(
    (loc) => typeof loc.latitude === 'number' && typeof loc.longitude === 'number'
  );

  // Keep track of counts per coordinate for radial spiderfying
  const coordCounts: Record<string, number> = {};

  return (
    <div className={fill ? 'absolute inset-0 z-0 bg-[#eef0ec]' : `relative w-full ${heightClass} rounded-3xl overflow-hidden border border-line bg-neutral-50`}>
      <MapContainer center={[20, 0]} zoom={2} className="h-full w-full" scrollWheelZoom={!fill} zoomControl={!fill}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds locations={markerLocations} reserveLeft={fill ? 0.6 : 0} />

        {markerLocations.map((loc, idx) => {
          const lat = loc.latitude as number;
          const lng = loc.longitude as number;
          const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
          
          const count = coordCounts[key] || 0;
          coordCounts[key] = count + 1;
          
          let renderLat = lat;
          let renderLng = lng;
          
          if (count > 0) {
            // Spread overlapping pins in a small radial spiral circle
            const angle = count * ((2 * Math.PI) / 8); // 8 positions
            const offsetRadius = 0.00025 * count; // ~25m steps
            renderLat += Math.sin(angle) * offsetRadius;
            renderLng += Math.cos(angle) * offsetRadius;
          }

          const markerColor = getMarkerColor(loc.kind);

          return (
            <CircleMarker
              key={`${loc.name}-${loc.day ?? 'all'}-${idx}`}
              center={[renderLat, renderLng]}
              radius={8}
              pathOptions={{
                color: '#ffffff', // Clean white border outline
                fillColor: markerColor,
                fillOpacity: 0.9,
                weight: 1.5,
              }}
            >
              <Popup>
                <div className="space-y-1">
                  <p className="text-sm font-semibold">{loc.name}</p>
                  {loc.detail ? <p className="text-xs text-neutral-600">{loc.detail}</p> : <>
                    <p className="text-xs text-neutral-600 capitalize">
                      {loc.kind?.replace('_', ' ') || 'Destination'}
                    </p>
                    {loc.day ? <p className="text-xs">Day {loc.day}</p> : <p className="text-xs">General</p>}
                  </>}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>

      {markerLocations.length === 0 && (
        <div className="absolute inset-0 z-[1000] flex items-center justify-center bg-white/70 p-6 text-center text-sm text-neutral-600 backdrop-blur-[2px]">
          {pending ? 'Finding the places on the map…' : locations.length ? "Couldn't place these stops on the map yet." : 'Places in the plan will appear here.'}
        </div>
      )}

      {/* Floating Legend Overlay */}
      {!fill && legend && <div className="absolute bottom-4 left-4 z-[1000] bg-white/95 backdrop-blur-sm px-3.5 py-2.5 rounded-xl border border-neutral-200/80 shadow-md flex gap-4 text-[10px] font-bold text-neutral-700 pointer-events-auto select-none">
        {LEGEND.map((item) => (
          <div key={item.label} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-white shadow-sm" style={{ backgroundColor: item.hex }} />
            {item.label}
          </div>
        ))}
      </div>}
    </div>
  );
}
