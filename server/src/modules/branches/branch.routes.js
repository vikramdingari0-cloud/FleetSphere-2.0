import { Router } from 'express';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './branch.controller.js';
import { createBranchSchema, listBranchQuerySchema, updateBranchSchema } from './branch.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listBranchQuerySchema }), controller.list);
router.get('/:id', controller.getOne);
router.post(
  '/',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER),
  validate({ body: createBranchSchema }),
  controller.create
);
router.patch(
  '/:id',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER),
  validate({ body: updateBranchSchema }),
  controller.update
);

export default router;
