import { z } from 'zod';
import { FUEL_TYPES, VEHICLE_STATUS, VEHICLE_TYPES } from '@fleetsphere/shared/constants';
import { paginationQuerySchema } from '../../utils/pagination.js';

export const createVehicleSchema = z.object({
  organizationId: z.string().optional(),
  branchId: z.string().min(1, 'Branch is required'),
  registrationNumber: z.string().trim().min(2).max(32).toUpperCase(),
  vin: z.string().trim().max(32).toUpperCase().optional(),
  make: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(80),
  year: z.coerce.number().int().min(1950).max(2100),
  vehicleType: z.enum(VEHICLE_TYPES),
  fuelType: z.enum(FUEL_TYPES),
  capacityKg: z.coerce.number().min(0).default(0),
  passengerCapacity: z.coerce.number().int().min(0).default(2),
  currentOdometer: z.coerce.number().min(0).default(0),
  insuranceProvider: z.string().trim().max(120).optional(),
  insurancePolicyNumber: z.string().trim().max(80).optional(),
  insuranceExpiry: z.coerce.date().nullable().optional(),
  registrationExpiry: z.coerce.date().nullable().optional(),
  nextServiceOdometer: z.coerce.number().min(0).nullable().optional(),
  nextServiceDate: z.coerce.date().nullable().optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const updateVehicleSchema = createVehicleSchema
  .omit({ organizationId: true })
  .partial();

export const transitionVehicleStatusSchema = z.object({
  status: z.enum(Object.values(VEHICLE_STATUS)),
  reason: z.string().trim().max(300).optional(),
});

export const listVehicleQuerySchema = paginationQuerySchema.extend({
  organizationId: z.string().optional(),
  branchId: z.string().optional(),
  status: z.enum(Object.values(VEHICLE_STATUS)).optional(),
  vehicleType: z.enum(VEHICLE_TYPES).optional(),
  fuelType: z.enum(FUEL_TYPES).optional(),
});
