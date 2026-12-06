import { z } from 'zod';
import { paginationQuerySchema } from '../../utils/pagination.js';

const settingsSchema = z
  .object({
    allowFinanceSelfApproval: z.boolean().optional(),
    requireTripCompletionNotes: z.boolean().optional(),
    maintenanceReminderKm: z.coerce.number().int().min(100).max(100000).optional(),
    licenseExpiryAlertDays: z.coerce.number().int().min(1).max(365).optional(),
    documentExpiryAlertDays: z.coerce.number().int().min(1).max(365).optional(),
  })
  .optional();

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(140),
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code may only contain letters, numbers, hyphens, and underscores')
    .transform((v) => v.toUpperCase()),
  industry: z.string().trim().max(100).optional(),
  contactEmail: z.string().trim().email().toLowerCase(),
  contactPhone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
  timezone: z.string().trim().max(64).optional(),
  currency: z.string().trim().min(3).max(8).toUpperCase().optional(),
  settings: settingsSchema,
  isActive: z.boolean().optional(),
});

export const updateOrganizationSchema = createOrganizationSchema.partial();

export const listOrganizationQuerySchema = paginationQuerySchema.extend({
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
