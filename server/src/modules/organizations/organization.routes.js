import { Router } from 'express';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './organization.controller.js';
import {
  createOrganizationSchema,
  listOrganizationQuerySchema,
  updateOrganizationSchema,
} from './organization.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listOrganizationQuerySchema }), controller.list);
router.get('/:id', controller.getOne);
router.post('/', authorize(ROLES.SUPER_ADMIN), validate({ body: createOrganizationSchema }), controller.create);
router.patch('/:id', authorize(ROLES.SUPER_ADMIN), validate({ body: updateOrganizationSchema }), controller.update);

export default router;
