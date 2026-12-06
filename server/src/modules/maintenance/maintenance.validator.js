import { z } from 'zod';
import { MAINTENANCE_STATUS, MAINTENANCE_TYPES } from '@fleetsphere/shared/constants';
import { paginationQuerySchema } from '../../utils/pagination.js';

export const createMaintenanceSchema = z.object({
  vehicleId: z.string().min(1, 'Vehicle is required'),
  maintenanceType: z.enum(MAINTENANCE_TYPES),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional(),
  scheduledDate: z.coerce.date(),
  odometerAtService: z.coerce.number().min(0).nullable().optional(),
  nextDueOdometer: z.coerce.number().min(0).nullable().optional(),
  nextDueDate: z.coerce.date().nullable().optional(),
  cost: z.coerce.number().min(0).optional().default(0),
  vendorName: z.string().trim().max(160).optional(),
  startImmediately: z.boolean().optional().default(false),
});

export const startMaintenanceSchema = z.object({
  odometerAtService: z.coerce.number().min(0).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const completeMaintenanceSchema = z.object({
  odometerAtService: z.coerce.number().min(0, 'Service odometer is required'),
  cost: z.coerce.number().min(0, 'Maintenance cost is required'),
  repairNotes: z.string().trim().min(2, 'Repair notes are required').max(1000),
  partsReplaced: z.array(z.string().trim()).optional().default([]),
  vendorName: z.string().trim().max(160).optional(),
  nextDueOdometer: z.coerce.number().min(0).nullable().optional(),
  nextDueDate: z.coerce.date().nullable().optional(),
});

export const listMaintenanceQuerySchema = paginationQuerySchema.extend({
  organizationId: z.string().optional(),
  branchId: z.string().optional(),
  vehicleId: z.string().optional(),
  maintenanceType: z.enum(MAINTENANCE_TYPES).optional(),
  status: z.enum(Object.values(MAINTENANCE_STATUS)).optional(),
});
