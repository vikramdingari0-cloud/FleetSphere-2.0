import { z } from 'zod';
import { DOCUMENT_CATEGORIES } from '@fleetsphere/shared/constants';
import { paginationQuerySchema } from '../../utils/pagination.js';

export const uploadDocumentSchema = z.object({
  branchId: z.string().optional(),
  category: z.enum(DOCUMENT_CATEGORIES),
  title: z.string().trim().min(2).max(160),
  relatedEntityType: z.enum([
    'Vehicle',
    'Driver',
    'Trip',
    'Expense',
    'Incident',
    'MaintenanceRecord',
    'Organization',
  ]),
  relatedEntityId: z.string().min(1, 'Related entity ID is required'),
  expiryDate: z.coerce.date().nullable().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const listDocumentQuerySchema = paginationQuerySchema.extend({
  organizationId: z.string().optional(),
  branchId: z.string().optional(),
  category: z.enum(DOCUMENT_CATEGORIES).optional(),
  relatedEntityType: z.string().optional(),
  relatedEntityId: z.string().optional(),
  expiringWithinDays: z.coerce.number().int().min(1).max(365).optional(),
});
