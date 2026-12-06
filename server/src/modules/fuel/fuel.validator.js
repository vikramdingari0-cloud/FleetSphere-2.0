import { z } from 'zod';
import { FUEL_TYPES } from '@fleetsphere/shared/constants';
import { paginationQuerySchema } from '../../utils/pagination.js';

export const createFuelSchema = z.object({
  vehicleId: z.string().min(1, 'Vehicle is required'),
  driverId: z.string().nullable().optional(),
  tripId: z.string().nullable().optional(),
  fuelType: z.enum(FUEL_TYPES).optional(),
  quantityLitres: z.coerce.number().positive('Quantity in litres must be greater than 0'),
  cost: z.coerce.number().min(0, 'Cost cannot be negative'),
  currency: z.string().trim().min(3).max(8).toUpperCase().optional(),
  fueledAt: z.coerce.date(),
  odometer: z.coerce.number().min(0, 'Odometer cannot be negative'),
  stationName: z.string().trim().min(2, 'Station or supplier name is required').max(160),
  isFullTank: z.boolean().optional().default(true),
  receiptDocumentId: z.string().nullable().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const listFuelQuerySchema = paginationQuerySchema.extend({
  organizationId: z.string().optional(),
  branchId: z.string().optional(),
  vehicleId: z.string().optional(),
  driverId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});
