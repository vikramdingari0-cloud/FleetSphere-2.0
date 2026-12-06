import { Router } from 'express';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idempotencyMiddleware } from '../../middleware/idempotency.js';
import * as controller from './expense.controller.js';
import {
  createExpenseSchema,
  listExpenseQuerySchema,
  reviewExpenseSchema,
} from './expense.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listExpenseQuerySchema }), controller.list);
router.get('/:id', controller.getOne);
router.post(
  '/',
  authorize(
    ROLES.SUPER_ADMIN,
    ROLES.FLEET_MANAGER,
    ROLES.BRANCH_MANAGER,
    ROLES.DRIVER,
    ROLES.FINANCE_OFFICER
  ),
  idempotencyMiddleware,
  validate({ body: createExpenseSchema }),
  controller.create
);
router.post(
  '/:id/review',
  authorize(ROLES.FINANCE_OFFICER, ROLES.SUPER_ADMIN),
  validate({ body: reviewExpenseSchema }),
  controller.review
);

export default router;
