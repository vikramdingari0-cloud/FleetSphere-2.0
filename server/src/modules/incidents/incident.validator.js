import { z } from 'zod';
import { INCIDENT_CATEGORIES, INCIDENT_STATUS } from '@fleetsphere/shared/constants';
import { paginationQuerySchema } from '../../utils/pagination.js';

export const createIncidentSchema = z.object({
  branchId: z.string().optional(),
  vehicleId: z.string().nullable().optional(),
  driverId: z.string().nullable().optional(),
  tripId: z.string().nullable().optional(),
  category: z.enum(INCIDENT_CATEGORIES),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(2000),
  occurredAt: z.coerce.date(),
  location: z
    .object({
      address: z.string().trim().max(300).optional().default(''),
      lat: z.coerce.number().min(-90).max(90).nullable().optional(),
      lng: z.coerce.number().min(-180).max(180).nullable().optional(),
    })
    .optional(),
  documentIds: z.array(z.string()).optional().default([]),
});

export const updateIncidentSchema = z.object({
  status: z.enum(Object.values(INCIDENT_STATUS)).optional(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  assignedInvestigatorId: z.string().nullable().optional(),
  resolutionNotes: z.string().trim().max(2000).optional(),
});

export const listIncidentQuerySchema = paginationQuerySchema.extend({
  organizationId: z.string().optional(),
  branchId: z.string().optional(),
  category: z.enum(INCIDENT_CATEGORIES).optional(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  status: z.enum(Object.values(INCIDENT_STATUS)).optional(),
});
