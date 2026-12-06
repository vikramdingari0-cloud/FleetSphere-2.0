import { z } from 'zod';
import { EXPENSE_CATEGORIES, EXPENSE_STATUS } from '@fleetsphere/shared/constants';
import { paginationQuerySchema } from '../../utils/pagination.js';

export const createExpenseSchema = z.object({
  branchId: z.string().optional(),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.coerce.number().positive('Expense amount must be greater than zero'),
  currency: z.string().trim().min(3).max(8).toUpperCase().optional(),
  expenseDate: z.coerce.date(),
  description: z.string().trim().min(3, 'Description is required').max(500),
  vehicleId: z.string().nullable().optional(),
  driverId: z.string().nullable().optional(),
  tripId: z.string().nullable().optional(),
  maintenanceId: z.string().nullable().optional(),
  fuelRecordId: z.string().nullable().optional(),
  receiptDocumentId: z.string().nullable().optional(),
});

export const reviewExpenseSchema = z
  .object({
    decision: z.enum(['UNDER_REVIEW', 'APPROVED', 'REJECTED']),
    reviewComments: z.string().trim().max(500).optional(),
    rejectionReason: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) => data.decision !== 'REJECTED' || (data.rejectionReason && data.rejectionReason.trim().length >= 3),
    {
      message: 'Rejection reason is mandatory when rejecting an expense',
      path: ['rejectionReason'],
    }
  );

export const listExpenseQuerySchema = paginationQuerySchema.extend({
  organizationId: z.string().optional(),
  branchId: z.string().optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  status: z.enum(Object.values(EXPENSE_STATUS)).optional(),
  vehicleId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});
