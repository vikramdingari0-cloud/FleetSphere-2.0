import { Router } from 'express';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './vehicle.controller.js';
import {
  createVehicleSchema,
  listVehicleQuerySchema,
  transitionVehicleStatusSchema,
  updateVehicleSchema,
} from './vehicle.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listVehicleQuerySchema }), controller.list);
router.get('/:id', controller.getOne);
router.get('/:id/history', controller.history);
router.post(
  '/',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ body: createVehicleSchema }),
  controller.create
);
router.patch(
  '/:id',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ body: updateVehicleSchema }),
  controller.update
);
router.post(
  '/:id/status',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ body: transitionVehicleStatusSchema }),
  controller.transitionStatus
);

export default router;
