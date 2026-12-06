import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { authRateLimiter } from '../../middleware/rateLimiter.js';
import { verifyCookieOrigin } from '../../middleware/csrfOrigin.js';
import * as controller from './auth.controller.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
} from './auth.validator.js';

const router = Router();

router.post('/login', authRateLimiter, validate({ body: loginSchema }), controller.login);
router.post('/refresh', verifyCookieOrigin, authRateLimiter, controller.refresh);
router.post('/logout', verifyCookieOrigin, controller.logout);
router.post('/forgot-password', authRateLimiter, validate({ body: forgotPasswordSchema }), controller.forgotPassword);
router.post('/reset-password', authRateLimiter, validate({ body: resetPasswordSchema }), controller.resetPassword);

router.use(authenticate);
router.get('/me', controller.me);
router.get('/sessions', controller.listSessions);
router.delete('/sessions/:sessionId', controller.revokeSession);
router.post('/logout-all', controller.logoutAll);
router.post('/change-password', validate({ body: changePasswordSchema }), controller.changePassword);

export default router;
