'use client';

import { useEffect } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import type { TripMapLocation } from '@/lib/maps-service';
import L from 'leaflet';

interface TripLocationsMapProps {
  locations: TripMapLocation[];
  /** Fill the positioned parent edge to edge (no frame, no legend). */
  fill?: boolean;
  /** Height of the framed (non-fill) map. */
  heightClass?: string;
  /** Show the stay/activity/dining key on the framed map. */
  legend?: boolean;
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

const getMarkerColor = (kind?: string) => {
  switch (kind?.toLowerCase()) {
    case 'stamp':
      return '#0f5246'; // Signal green for passport stamps
    case 'day_destination':
    case 'hotel':
    case 'accommodation':
      return '#3b82f6'; // Blue for Stay/Base
    case 'restaurant':
    case 'food':
    case 'dining':
      return '#f59e0b'; // Amber for Dining
    case 'activity':
    case 'attraction':
      return '#10b981'; // Emerald for Activities
    default:
      return '#ef4444'; // Red fallback
  }
};

export default function TripLocationsMap({ locations, fill = false, heightClass = 'h-[420px]', legend = true }: TripLocationsMapProps) {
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

      {/* Floating Legend Overlay */}
      {!fill && legend && <div className="absolute bottom-4 left-4 z-[1000] bg-white/95 backdrop-blur-sm px-3.5 py-2.5 rounded-xl border border-neutral-200/80 shadow-md flex gap-4 text-[10px] font-bold text-neutral-700 pointer-events-auto select-none">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#3b82f6] border border-white shadow-sm" />
          Stay / Base
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#10b981] border border-white shadow-sm" />
          Activity
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b] border border-white shadow-sm" />
          Dining
        </div>
      </div>}
    </div>
  );
}
