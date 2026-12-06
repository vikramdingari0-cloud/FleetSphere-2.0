import { Router } from 'express';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idempotencyMiddleware } from '../../middleware/idempotency.js';
import * as controller from './trip.controller.js';
import {
  adjustTripSchema,
  cancelTripSchema,
  completeTripSchema,
  createTripSchema,
  listTripQuerySchema,
  startTripSchema,
  tripEventSchema,
} from './trip.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listTripQuerySchema }), controller.list);
router.get('/:id', controller.getOne);
router.post(
  '/',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ body: createTripSchema }),
  controller.create
);
router.post(
  '/:id/start',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER),
  idempotencyMiddleware,
  validate({ body: startTripSchema }),
  controller.start
);
router.post(
  '/:id/events',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER),
  validate({ body: tripEventSchema }),
  controller.addEvent
);
router.post(
  '/:id/complete',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER),
  idempotencyMiddleware,
  validate({ body: completeTripSchema }),
  controller.complete
);
router.post(
  '/:id/cancel',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ body: cancelTripSchema }),
  controller.cancel
);
router.post(
  '/:id/adjust',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER),
  validate({ body: adjustTripSchema }),
  controller.adjust
);

export default router;
