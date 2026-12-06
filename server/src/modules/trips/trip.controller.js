import * as tripService from './trip.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function list(req, res) {
  const result = await tripService.listTrips(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function getOne(req, res) {
  const trip = await tripService.getTripById(req.user, req.params.id);
  return sendSuccess(res, trip);
}

export async function create(req, res) {
  const trip = await tripService.createTrip(req.user, req.body, getContext(req));
  return sendSuccess(res, trip, 201);
}

export async function start(req, res) {
  const trip = await tripService.startTrip(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, trip);
}

export async function addEvent(req, res) {
  const event = await tripService.addTripEvent(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, event, 201);
}

export async function complete(req, res) {
  const trip = await tripService.completeTrip(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, trip);
}

export async function cancel(req, res) {
  const trip = await tripService.cancelTrip(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, trip);
}

export async function adjust(req, res) {
  const trip = await tripService.adjustCompletedTrip(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, trip);
}
