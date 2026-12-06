import { z } from 'zod';
import { ASSIGNMENT_STATUS } from '@fleetsphere/shared/constants';
import { paginationQuerySchema } from '../../utils/pagination.js';

export const createAssignmentSchema = z
  .object({
    organizationId: z.string().optional(),
    branchId: z.string().optional(),
    vehicleId: z.string().min(1, 'Vehicle is required'),
    driverId: z.string().min(1, 'Driver is required'),
    startTime: z.coerce.date(),
    endTime: z.coerce.date(),
    purpose: z.string().trim().min(2, 'Purpose is required').max(300),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: 'Assignment endTime must be strictly after startTime',
    path: ['endTime'],
  });

export const cancelAssignmentSchema = z.object({
  reason: z.string().trim().min(2, 'Cancellation reason is required').max(300),
});

export const listAssignmentQuerySchema = paginationQuerySchema.extend({
  organizationId: z.string().optional(),
  branchId: z.string().optional(),
  vehicleId: z.string().optional(),
  driverId: z.string().optional(),
  status: z.enum(Object.values(ASSIGNMENT_STATUS)).optional(),
});
