import { Router } from 'express';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './maintenance.controller.js';
import {
  completeMaintenanceSchema,
  createMaintenanceSchema,
  listMaintenanceQuerySchema,
  startMaintenanceSchema,
} from './maintenance.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listMaintenanceQuerySchema }), controller.list);
router.get('/reminders', controller.reminders);
router.post(
  '/',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ body: createMaintenanceSchema }),
  controller.create
);
router.post(
  '/:id/start',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ body: startMaintenanceSchema }),
  controller.start
);
router.post(
  '/:id/complete',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ body: completeMaintenanceSchema }),
  controller.complete
);

export default router;
