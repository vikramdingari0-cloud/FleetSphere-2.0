import { Router } from 'express';
import { z } from 'zod';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { paginationQuerySchema } from '../../utils/pagination.js';
import * as controller from './auditLog.controller.js';

const router = Router();

const listQuerySchema = paginationQuerySchema.extend({
  organizationId: z.string().optional(),
  branchId: z.string().optional(),
  action: z.string().optional(),
  resourceType: z.string().optional(),
  actorId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

router.use(authenticate);
router.get(
  '/',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.FINANCE_OFFICER),
  validate({ query: listQuerySchema }),
  controller.list
);

export default router;
