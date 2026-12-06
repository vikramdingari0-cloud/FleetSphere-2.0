import { Notification } from './notification.model.js';
import { NotFoundError } from '../../utils/errors.js';
import { parsePagination } from '../../utils/pagination.js';
import { toObjectId } from '../../utils/scope.js';
import logger from '../../utils/logger.js';

export async function createNotification({
  organizationId,
  branchId = null,
  userId,
  type,
  title,
  message,
  resourceType = null,
  resourceId = null,
  session = null,
}) {
  if (!organizationId || !userId) return null;
  try {
    const doc = {
      organizationId,
      branchId,
      userId,
      type,
      title,
      message,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
    };
    if (session) {
      const [created] = await Notification.create([doc], { session });
      return created;
    }
    return await Notification.create(doc);
  } catch (err) {
    logger.error({ err, userId, type }, 'Failed to create notification');
    return null;
  }
}

export async function listNotifications(user, query = {}) {
  const filter = { userId: toObjectId(user.id, 'userId') };
  if (query.isRead === 'true' || query.isRead === true) filter.isRead = true;
  if (query.isRead === 'false' || query.isRead === false) filter.isRead = false;
  if (query.type) filter.type = query.type;

  const { page, limit, skip, sort } = parsePagination(query, ['createdAt'], 'createdAt');
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId: filter.userId, isRead: false }),
  ]);

  return { items, meta: { page, limit, total, unreadCount } };
}

export async function markNotificationRead(user, notificationId) {
  const notification = await Notification.findOneAndUpdate(
    { _id: toObjectId(notificationId, 'notificationId'), userId: toObjectId(user.id, 'userId') },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  ).lean();

  if (!notification) {
    throw new NotFoundError('Notification not found');
  }
  return notification;
}

export async function markAllNotificationsRead(user) {
  const result = await Notification.updateMany(
    { userId: toObjectId(user.id, 'userId'), isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return { updatedCount: result.modifiedCount || 0 };
}
