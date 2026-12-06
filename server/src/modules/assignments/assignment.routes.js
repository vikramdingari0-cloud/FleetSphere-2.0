import { Router } from 'express';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idempotencyMiddleware } from '../../middleware/idempotency.js';
import * as controller from './assignment.controller.js';
import {
  cancelAssignmentSchema,
  createAssignmentSchema,
  listAssignmentQuerySchema,
} from './assignment.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listAssignmentQuerySchema }), controller.list);
router.get('/:id', controller.getOne);
router.post(
  '/',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  idempotencyMiddleware,
  validate({ body: createAssignmentSchema }),
  controller.create
);
router.post(
  '/:id/cancel',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ body: cancelAssignmentSchema }),
  controller.cancel
);

export default router;
