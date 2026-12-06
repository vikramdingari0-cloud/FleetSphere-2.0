import { Router } from 'express';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './user.controller.js';
import {
  createUserSchema,
  listUserQuerySchema,
  updateOwnProfileSchema,
  updateUserSchema,
} from './user.validator.js';

const router = Router();

router.use(authenticate);

router.patch('/me/profile', validate({ body: updateOwnProfileSchema }), controller.updateProfile);

router.get(
  '/',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ query: listUserQuerySchema }),
  controller.list
);
router.get('/:id', controller.getOne);
router.post(
  '/',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER),
  validate({ body: createUserSchema }),
  controller.create
);
router.patch(
  '/:id',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER),
  validate({ body: updateUserSchema }),
  controller.update
);

export default router;
