import * as notificationService from './notification.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

export async function list(req, res) {
  const result = await notificationService.listNotifications(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function markRead(req, res) {
  const notification = await notificationService.markNotificationRead(req.user, req.params.id);
  return sendSuccess(res, notification);
}

export async function markAllRead(req, res) {
  const result = await notificationService.markAllNotificationsRead(req.user);
  return sendSuccess(res, result);
}
