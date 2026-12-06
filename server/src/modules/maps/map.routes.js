import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './map.controller.js';
import { calculateRouteSchema } from './map.validator.js';

const router = Router();

router.use(authenticate);

router.get('/config', controller.config);
router.get('/fleet-positions', controller.fleetPositions);
router.post('/route', validate({ body: calculateRouteSchema }), controller.calculateRoute);

export default router;
