import { Router } from 'express';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './driver.controller.js';
import { createDriverSchema, listDriverQuerySchema, updateDriverSchema } from './driver.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listDriverQuerySchema }), controller.list);
router.get('/:id', controller.getOne);
router.get('/:id/history', controller.history);
router.post(
  '/',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ body: createDriverSchema }),
  controller.create
);
router.patch(
  '/:id',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ body: updateDriverSchema }),
  controller.update
);

export default router;
