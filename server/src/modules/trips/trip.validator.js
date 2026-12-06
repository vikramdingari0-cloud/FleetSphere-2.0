import { z } from 'zod';
import { TRIP_STATUS } from '@fleetsphere/shared/constants';
import { paginationQuerySchema } from '../../utils/pagination.js';

const locationSchema = z.object({
  address: z.string().trim().min(2).max(300),
  lat: z.coerce.number().min(-90).max(90).nullable().optional(),
  lng: z.coerce.number().min(-180).max(180).nullable().optional(),
});

const stopSchema = z.object({
  sequence: z.coerce.number().int().min(1),
  address: z.string().trim().min(2).max(300),
  lat: z.coerce.number().min(-90).max(90).nullable().optional(),
  lng: z.coerce.number().min(-180).max(180).nullable().optional(),
  notes: z.string().trim().max(300).optional(),
});

export const createTripSchema = z
  .object({
    organizationId: z.string().optional(),
    branchId: z.string().optional(),
    tripReference: z.string().trim().max(40).toUpperCase().optional(),
    assignmentId: z.string().nullable().optional(),
    vehicleId: z.string().min(1, 'Vehicle is required'),
    driverId: z.string().min(1, 'Driver is required'),
    origin: locationSchema,
    destination: locationSchema,
    stops: z.array(stopSchema).optional().default([]),
    plannedDistanceKm: z.coerce.number().min(0).nullable().optional(),
    plannedStartAt: z.coerce.date(),
    plannedCompletionAt: z.coerce.date(),
    status: z.enum([TRIP_STATUS.PLANNED, TRIP_STATUS.SCHEDULED]).optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((data) => data.plannedCompletionAt > data.plannedStartAt, {
    message: 'Planned completion time must be after planned start time',
    path: ['plannedCompletionAt'],
  });

export const scheduleTripSchema = z.object({
  assignmentId: z.string().min(1, 'Assignment is required to schedule trip'),
});

export const startTripSchema = z.object({
  startOdometer: z.coerce.number().min(0, 'Valid starting odometer is required'),
  actualStartAt: z.coerce.date().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const completeTripSchema = z.object({
  endOdometer: z.coerce.number().min(0, 'Valid ending odometer is required'),
  actualCompletionAt: z.coerce.date().optional(),
  completionNotes: z.string().trim().min(2, 'Completion notes are required').max(1000),
});

export const cancelTripSchema = z.object({
  reason: z.string().trim().min(2, 'Cancellation reason is required').max(500),
});

export const tripEventSchema = z.object({
  eventType: z.enum(['STOP_ARRIVED', 'ODOMETER_CHECKPOINT', 'LOCATION_CHECKPOINT']),
  odometer: z.coerce.number().min(0).nullable().optional(),
  location: locationSchema.partial().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const adjustTripSchema = z.object({
  reason: z.string().trim().min(4, 'Adjustment reason is required').max(500),
  endOdometer: z.coerce.number().min(0).optional(),
  completionNotes: z.string().trim().max(1000).optional(),
});

export const listTripQuerySchema = paginationQuerySchema.extend({
  organizationId: z.string().optional(),
  branchId: z.string().optional(),
  vehicleId: z.string().optional(),
  driverId: z.string().optional(),
  status: z.enum(Object.values(TRIP_STATUS)).optional(),
});
