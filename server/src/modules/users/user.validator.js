import { z } from 'zod';
import { ROLES } from '@fleetsphere/shared/constants';
import { paginationQuerySchema } from '../../utils/pagination.js';

export const createUserSchema = z.object({
  organizationId: z.string().nullable().optional(),
  branchId: z.string().nullable().optional(),
  driverId: z.string().nullable().optional(),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().max(40).optional(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[a-z]/, 'Password must contain a lowercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
  role: z.enum(Object.values(ROLES)),
  permissions: z.array(z.string().trim()).optional(),
  isActive: z.boolean().optional(),
});

export const updateUserSchema = z.object({
  branchId: z.string().nullable().optional(),
  driverId: z.string().nullable().optional(),
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  phone: z.string().trim().max(40).optional(),
  role: z.enum(Object.values(ROLES)).optional(),
  permissions: z.array(z.string().trim()).optional(),
  isActive: z.boolean().optional(),
});

export const updateOwnProfileSchema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  phone: z.string().trim().max(40).optional(),
});

export const listUserQuerySchema = paginationQuerySchema.extend({
  organizationId: z.string().optional(),
  branchId: z.string().optional(),
  role: z.enum(Object.values(ROLES)).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
