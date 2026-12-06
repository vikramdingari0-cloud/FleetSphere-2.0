import { z } from 'zod';
import { paginationQuerySchema } from '../../utils/pagination.js';

const coordsSchema = z
  .object({
    lat: z.coerce.number().min(-90).max(90).nullable().optional(),
    lng: z.coerce.number().min(-180).max(180).nullable().optional(),
  })
  .optional();

export const createBranchSchema = z.object({
  organizationId: z.string().optional(),
  name: z.string().trim().min(2).max(140),
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/)
    .transform((v) => v.toUpperCase()),
  address: z.string().trim().max(300).optional(),
  city: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
  country: z.string().trim().max(80).optional(),
  coordinates: coordsSchema,
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().email().toLowerCase().or(z.literal('')).optional(),
  managerId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const updateBranchSchema = createBranchSchema.omit({ organizationId: true }).partial();

export const listBranchQuerySchema = paginationQuerySchema.extend({
  organizationId: z.string().optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
