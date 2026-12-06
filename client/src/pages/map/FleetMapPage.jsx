import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import maplibregl from 'maplibre-gl';
import { AlertCircle, MapPin, Navigation } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { formatDateTime } from '../../utils/formatters.js';

export function FleetMapPage() {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const [routeOrigin, setRouteOrigin] = useState({ lat: '37.7799', lng: '-122.4014' });
  const [routeDest, setRouteDest] = useState({ lat: '37.3382', lng: '-121.8863' });
  const [routeResult, setRouteResult] = useState(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['maps', 'fleet-positions'],
    queryFn: async () => (await api.get('/maps/fleet-positions')).data.data,
  });

  const routeMutation = useMutation({
    mutationFn: () =>
      api.post('/maps/route', {
        origin: { lat: Number(routeOrigin.lat), lng: Number(routeOrigin.lng) },
        destination: { lat: Number(routeDest.lat), lng: Number(routeDest.lng) },
      }),
    onSuccess: (res) => setRouteResult(res.data.data),
  });

  const styleUrl = import.meta.env.VITE_MAP_STYLE_URL || data?.config?.mapStyleUrl;

  useEffect(() => {
    if (!styleUrl || !mapContainerRef.current || mapInstanceRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: styleUrl,
      center: [-122.25, 37.55],
      zoom: 8,
    });
    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    mapInstanceRef.current = map;

    (data?.branches || []).forEach((b) => {
      new maplibregl.Marker({ color: '#151515' })
        .setLngLat([b.coordinates.lng, b.coordinates.lat])
        .setPopup(new maplibregl.Popup().setHTML(`<strong>${b.name}</strong><br/>Hub (${b.code})`))
        .addTo(map);
    });

    (data?.vehiclePositions || []).forEach((v) => {
      new maplibregl.Marker({ color: '#B91F35' })
        .setLngLat([v.lastKnownLocation.lng, v.lastKnownLocation.lat])
        .setPopup(
          new maplibregl.Popup().setHTML(
            `<strong>${v.registrationNumber}</strong><br/>${v.make} ${v.model}<br/>Source: ${v.lastKnownLocation.source}`
          )
        )
        .addTo(map);
    });

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [styleUrl, data]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Geospatial Intelligence"
        title="Fleet Map & Routing"
        subtitle="Authentic stored depot coordinates, trip checkpoints, and configured routing adapter."
      />

      {!styleUrl ? (
        <Card className="border-[#B91F35]/40 bg-[#F7E3E5]/45 p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B91F35]" />
            <div className="text-xs leading-relaxed text-[#151515]">
              <p className="font-semibold uppercase tracking-wider text-[#8F1428]">
                Map Tile Style URL Not Configured
              </p>
              <p className="mt-1">
                Set <code className="font-mono bg-[#FFFCF7] px-1.5 py-0.5 rounded">VITE_MAP_STYLE_URL</code> or server{' '}
                <code className="font-mono bg-[#FFFCF7] px-1.5 py-0.5 rounded">MAP_STYLE_URL</code> to render live MapLibre GL JS vector tiles. FleetSphere never invents simulated GPS pings or fake tile layers.
              </p>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div ref={mapContainerRef} className="h-[420px] w-full" />
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Navigation className="h-4 w-4 text-[#B91F35]" />
            <h3 className="text-sm font-semibold uppercase tracking-wider">Route Adapter Check</h3>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Origin Lat" value={routeOrigin.lat} onChange={(e) => setRouteOrigin((p) => ({ ...p, lat: e.target.value }))} />
            <Input label="Origin Lng" value={routeOrigin.lng} onChange={(e) => setRouteOrigin((p) => ({ ...p, lng: e.target.value }))} />
            <Input label="Dest Lat" value={routeDest.lat} onChange={(e) => setRouteDest((p) => ({ ...p, lat: e.target.value }))} />
            <Input label="Dest Lng" value={routeDest.lng} onChange={(e) => setRouteDest((p) => ({ ...p, lng: e.target.value }))} />
          </div>
          <Button loading={routeMutation.isPending} onClick={() => routeMutation.mutate()}>
            Query Routing Provider
          </Button>
          {routeResult ? (
            <div className="rounded-xl border border-[#151515]/10 bg-[#F6F0E7] p-4 text-xs">
              {routeResult.configured && routeResult.route ? (
                <div className="space-y-1">
                  <p className="font-semibold">Provider: {routeResult.provider}</p>
                  <p>Distance: <strong>{routeResult.route.distanceKm} km</strong></p>
                  <p>Duration: <strong>{routeResult.route.durationMinutes} min</strong></p>
                </div>
              ) : (
                <p className="text-[#8F1428]">{routeResult.reason}</p>
              )}
            </div>
          ) : null}
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader
            title="Recorded Vehicle Positions & Active Trips"
            subtitle="Sourced exclusively from genuine trip starts, checkpoints, and depot coordinates"
          />
          {isLoading ? (
            <div className="p-6 text-xs text-[#303030]/70">Loading geospatial records...</div>
          ) : error ? (
            <div className="p-6 text-xs text-[#8F1428]">{getErrorMessage(error)}</div>
          ) : (
            <div className="divide-y divide-[#151515]/8">
              {(data?.vehiclePositions || []).map((v) => (
                <div key={v._id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-xs">
                  <div className="flex items-center gap-3">
                    <MapPin className="h-4 w-4 text-[#B91F35]" />
                    <div>
                      <p className="font-semibold">{v.registrationNumber} &bull; {v.make} {v.model}</p>
                      <p className="font-mono text-[#303030]/70">
                        {v.lastKnownLocation.lat.toFixed(4)}, {v.lastKnownLocation.lng.toFixed(4)} ({v.lastKnownLocation.source})
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <Badge status={v.status} />
                    <p className="mt-1 text-[11px] text-[#303030]/65">{formatDateTime(v.lastKnownLocation.recordedAt)}</p>
                  </div>
                </div>
              ))}
              {(data?.vehiclePositions || []).length === 0 ? (
                <p className="p-6 text-xs text-[#303030]/70">No vehicle position checkpoints recorded yet.</p>
              ) : null}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
