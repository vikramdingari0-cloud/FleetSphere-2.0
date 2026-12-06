import { Router } from 'express';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './incident.controller.js';
import {
  createIncidentSchema,
  listIncidentQuerySchema,
  updateIncidentSchema,
} from './incident.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listIncidentQuerySchema }), controller.list);
router.get('/:id', controller.getOne);
router.post(
  '/',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER),
  validate({ body: createIncidentSchema }),
  controller.create
);
router.patch(
  '/:id',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  validate({ body: updateIncidentSchema }),
  controller.update
);

export default router;
