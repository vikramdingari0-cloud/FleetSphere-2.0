import { Router } from 'express';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idempotencyMiddleware } from '../../middleware/idempotency.js';
import * as controller from './fuel.controller.js';
import { createFuelSchema, listFuelQuerySchema } from './fuel.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listFuelQuerySchema }), controller.list);
router.get('/efficiency/:vehicleId', controller.efficiency);
router.post(
  '/',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER, ROLES.FINANCE_OFFICER),
  idempotencyMiddleware,
  validate({ body: createFuelSchema }),
  controller.create
);

export default router;
