'use client';

import { useEffect } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import type { TripMapLocation } from '@/lib/maps-service';
import L from 'leaflet';

interface TripLocationsMapProps {
  locations: TripMapLocation[];
}

function FitBounds({ locations }: { locations: TripMapLocation[] }) {
  const map = useMap();

  useEffect(() => {
    const points = locations
      .filter((loc) => typeof loc.latitude === 'number' && typeof loc.longitude === 'number')
      .map((loc) => [loc.latitude as number, loc.longitude as number] as [number, number]);

    if (points.length === 0) {
      map.setView([20, 0], 2);
      return;
    }

    if (points.length === 1) {
      map.setView(points[0], 12);
      return;
    }

    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, { padding: [24, 24] });
  }, [locations, map]);

  return null;
}

export default function TripLocationsMap({ locations }: TripLocationsMapProps) {
  const markerLocations = locations.filter(
    (loc) => typeof loc.latitude === 'number' && typeof loc.longitude === 'number'
  );

  return (
    <div className="w-full h-[420px] rounded-2xl overflow-hidden border border-neutral-700 bg-neutral-900">
      <MapContainer center={[20, 0]} zoom={2} className="h-full w-full" scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBounds locations={markerLocations} />

        {markerLocations.map((loc, idx) => (
          <CircleMarker
            key={`${loc.name}-${loc.day ?? 'all'}-${idx}`}
            center={[loc.latitude as number, loc.longitude as number]}
            radius={8}
            pathOptions={{ color: '#ef4444', fillColor: '#ef4444', fillOpacity: 0.85, weight: 2 }}
          >
            <Popup>
              <div className="space-y-1">
                <p className="text-sm font-semibold">{loc.name}</p>
                <p className="text-xs text-neutral-600 capitalize">{loc.kind}</p>
                {loc.day ? <p className="text-xs">Day {loc.day}</p> : <p className="text-xs">General</p>}
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
