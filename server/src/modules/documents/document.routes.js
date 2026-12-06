import { Router } from 'express';
import multer from 'multer';
import { ROLES } from '@fleetsphere/shared/constants';
import env from '../../config/env.js';
import { authenticate, authorize } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './document.controller.js';
import { listDocumentQuerySchema, uploadDocumentSchema } from './document.validator.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024 },
});

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listDocumentQuerySchema }), controller.list);
router.post(
  '/',
  authorize(
    ROLES.SUPER_ADMIN,
    ROLES.FLEET_MANAGER,
    ROLES.BRANCH_MANAGER,
    ROLES.DRIVER,
    ROLES.FINANCE_OFFICER
  ),
  upload.single('file'),
  validate({ body: uploadDocumentSchema }),
  controller.upload
);
router.get('/:id/download', controller.download);
router.delete(
  '/:id',
  authorize(ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER),
  controller.remove
);

export default router;
