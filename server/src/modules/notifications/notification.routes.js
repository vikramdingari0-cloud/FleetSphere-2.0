import { Router } from 'express';
import { z } from 'zod';
import { NOTIFICATION_TYPES } from '@fleetsphere/shared/constants';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { paginationQuerySchema } from '../../utils/pagination.js';
import * as controller from './notification.controller.js';

const router = Router();

const listQuerySchema = paginationQuerySchema.extend({
  isRead: z.enum(['true', 'false']).optional(),
  type: z.enum(NOTIFICATION_TYPES).optional(),
});

router.use(authenticate);
router.get('/', validate({ query: listQuerySchema }), controller.list);
router.post('/mark-all-read', controller.markAllRead);
router.patch('/:id/read', controller.markRead);

export default router;
