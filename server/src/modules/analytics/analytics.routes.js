import { Router } from 'express';
import { ROLES } from '@fleetsphere/shared/constants';
import { authenticate, authorize } from '../../middleware/auth.js';
import * as controller from './analytics.controller.js';

const router = Router();

router.use(authenticate);

router.get('/overview', controller.overview);
router.get(
  '/reports',
  authorize(
    ROLES.SUPER_ADMIN,
    ROLES.FLEET_MANAGER,
    ROLES.BRANCH_MANAGER,
    ROLES.FINANCE_OFFICER
  ),
  controller.report
);

export default router;
