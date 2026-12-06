import { z } from 'zod';
import { EMPLOYMENT_STATUS, LICENSE_CLASSES } from '@fleetsphere/shared/constants';
import { paginationQuerySchema } from '../../utils/pagination.js';

const emergencyContactSchema = z
  .object({
    name: z.string().trim().max(120).optional().default(''),
    relationship: z.string().trim().max(60).optional().default(''),
    phone: z.string().trim().max(40).optional().default(''),
  })
  .optional();

export const createDriverSchema = z.object({
  organizationId: z.string().optional(),
  branchId: z.string().min(1, 'Branch is required'),
  userId: z.string().nullable().optional(),
  employeeCode: z.string().trim().min(2).max(32).toUpperCase(),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().min(4).max(40),
  dateOfBirth: z.coerce.date().nullable().optional(),
  address: z.string().trim().max(300).optional(),
  licenseNumber: z.string().trim().min(3).max(64).toUpperCase(),
  licenseClasses: z.array(z.enum(LICENSE_CLASSES)).min(1, 'Select at least one license class'),
  licenseExpiry: z.coerce.date(),
  employmentStatus: z.enum(Object.values(EMPLOYMENT_STATUS)).default(EMPLOYMENT_STATUS.ACTIVE),
  emergencyContact: emergencyContactSchema,
  notes: z.string().trim().max(1000).optional(),
});

export const updateDriverSchema = createDriverSchema.omit({ organizationId: true }).partial();

export const listDriverQuerySchema = paginationQuerySchema.extend({
  organizationId: z.string().optional(),
  branchId: z.string().optional(),
  employmentStatus: z.enum(Object.values(EMPLOYMENT_STATUS)).optional(),
  licenseClass: z.enum(LICENSE_CLASSES).optional(),
});
