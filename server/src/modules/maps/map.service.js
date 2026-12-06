import env from '../../config/env.js';
import { Vehicle } from '../vehicles/vehicle.model.js';
import { Trip } from '../trips/trip.model.js';
import { Branch } from '../branches/branch.model.js';
import { ROLES, TRIP_STATUS } from '@fleetsphere/shared/constants';
import { buildScopeFilter, toObjectId } from '../../utils/scope.js';

export function getMapConfig() {
  return {
    mapTilesConfigured: Boolean(env.MAP_STYLE_URL),
    mapStyleUrl: env.MAP_STYLE_URL || null,
    routingConfigured: env.ROUTING_PROVIDER !== 'none' && Boolean(env.ROUTING_API_URL || env.ROUTING_API_KEY),
    routingProvider: env.ROUTING_PROVIDER,
    liveTelematicsConfigured: false,
    note: env.MAP_STYLE_URL
      ? 'MapLibre GL style configured.'
      : 'MAP_STYLE_URL is not configured. Map views will display configuration guidance without fabricating tiles or live GPS.',
  };
}

/**
 * Computes a route only via a configured licensed routing provider adapter.
 * Never invents route distances, geometry, or ETAs when unconfigured.
 */
export async function computeRoute({ origin, destination, waypoints = [] }) {
  if (env.ROUTING_PROVIDER === 'none') {
    return {
      configured: false,
      provider: 'none',
      reason: 'Routing service is not configured (set ROUTING_PROVIDER and credentials in server environment).',
      route: null,
    };
  }

  const allPoints = [origin, ...waypoints, destination];

  if (env.ROUTING_PROVIDER === 'osrm') {
    const baseUrl = (env.ROUTING_API_URL || 'https://router.project-osrm.org').replace(/\/$/, '');
    const coords = allPoints.map((p) => `${p.lng},${p.lat}`).join(';');
    const url = `${baseUrl}/route/v1/driving/${coords}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`OSRM routing provider returned status ${res.status}`);
    }
    const data = await res.json();
    const primary = data.routes?.[0];
    if (!primary) {
      return { configured: true, provider: 'osrm', route: null, reason: 'No route found between points' };
    }
    return {
      configured: true,
      provider: 'osrm',
      route: {
        distanceKm: Math.round((primary.distance / 1000) * 100) / 100,
        durationMinutes: Math.round((primary.duration / 60) * 10) / 10,
        geometry: primary.geometry,
      },
    };
  }

  if (env.ROUTING_PROVIDER === 'openrouteservice') {
    if (!env.ROUTING_API_KEY) {
      return {
        configured: false,
        provider: 'openrouteservice',
        reason: 'ROUTING_API_KEY is missing for OpenRouteService.',
        route: null,
      };
    }
    const baseUrl = (env.ROUTING_API_URL || 'https://api.openrouteservice.org').replace(/\/$/, '');
    const res = await fetch(`${baseUrl}/v2/directions/driving-car/geojson`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: env.ROUTING_API_KEY,
      },
      body: JSON.stringify({
        coordinates: allPoints.map((p) => [p.lng, p.lat]),
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenRouteService returned status ${res.status}`);
    }
    const geojson = await res.json();
    const feat = geojson.features?.[0];
    const summary = feat?.properties?.summary;
    return {
      configured: true,
      provider: 'openrouteservice',
      route: feat
        ? {
            distanceKm: summary ? Math.round((summary.distance / 1000) * 100) / 100 : null,
            durationMinutes: summary ? Math.round((summary.duration / 60) * 10) / 10 : null,
            geometry: feat.geometry,
          }
        : null,
    };
  }

  return {
    configured: false,
    provider: env.ROUTING_PROVIDER,
    reason: 'Unsupported routing provider',
    route: null,
  };
}

/**
 * Returns only genuine stored coordinates (branches, vehicles with lastKnownLocation, active trips with origin/destination).
 * Never invents GPS coordinates.
 */
export async function getFleetMapData(user, query = {}) {
  const filter = buildScopeFilter(user, query);

  if (user.role === ROLES.DRIVER && user.driverId) {
    filter.driverId = toObjectId(user.driverId, 'driverId');
  }

  const vehicleFilter = { ...filter };
  delete vehicleFilter.driverId;

  const branchFilter = {};
  if (filter.organizationId) branchFilter.organizationId = filter.organizationId;
  if (filter.branchId) branchFilter._id = filter.branchId;

  const [branches, vehicles, activeTrips] = await Promise.all([
    Branch.find(branchFilter).select('name code city coordinates').lean(),
    Vehicle.find({
      ...vehicleFilter,
      'lastKnownLocation.lat': { $ne: null },
      'lastKnownLocation.lng': { $ne: null },
    })
      .select('registrationNumber make model status currentOdometer lastKnownLocation branchId')
      .populate('branchId', 'name code')
      .lean(),
    Trip.find({
      ...filter,
      status: { $in: [TRIP_STATUS.SCHEDULED, TRIP_STATUS.IN_PROGRESS] },
    })
      .populate('vehicleId', 'registrationNumber make model status')
      .populate('driverId', 'firstName lastName')
      .select('tripReference status origin destination stops plannedDistanceKm plannedStartAt plannedCompletionAt')
      .lean(),
  ]);

  return {
    config: getMapConfig(),
    branches: branches.filter((b) => b.coordinates?.lat != null && b.coordinates?.lng != null),
    vehiclePositions: vehicles,
    activeTrips,
  };
}
