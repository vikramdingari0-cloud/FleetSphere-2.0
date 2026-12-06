import { Driver } from '../modules/drivers/driver.model.js';
import { Document } from '../modules/documents/document.model.js';
import { User } from '../modules/users/user.model.js';
import { createNotification } from '../modules/notifications/notification.service.js';
import { ROLES } from '@fleetsphere/shared/constants';
import logger from '../utils/logger.js';

/**
 * Checks for licenses and documents expiring within 14 days and issues in-app alerts.
 */
export async function runExpiryReminderSweep() {
  const cutoff = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const [expiringDrivers, expiringDocs] = await Promise.all([
    Driver.find({ employmentStatus: 'ACTIVE', licenseExpiry: { $lte: cutoff } }).lean(),
    Document.find({ expiryDate: { $ne: null, $lte: cutoff } }).lean(),
  ]);

  let generated = 0;

  for (const drv of expiringDrivers) {
    const recipients = await User.find({
      organizationId: drv.organizationId,
      isActive: true,
      $or: [
        { role: ROLES.FLEET_MANAGER },
        { role: ROLES.BRANCH_MANAGER, branchId: drv.branchId },
      ],
    })
      .select('_id')
      .lean();

    for (const r of recipients) {
      await createNotification({
        organizationId: drv.organizationId,
        branchId: drv.branchId,
        userId: r._id,
        type: 'LICENSE_EXPIRY',
        title: 'Driver License Expiring',
        message: `Driver ${drv.firstName} ${drv.lastName} (${drv.employeeCode}) license expires on ${new Date(drv.licenseExpiry).toISOString().slice(0, 10)}.`,
        resourceType: 'Driver',
        resourceId: drv._id,
      });
      generated += 1;
    }
  }

  for (const doc of expiringDocs) {
    const recipients = await User.find({
      organizationId: doc.organizationId,
      isActive: true,
      role: ROLES.FLEET_MANAGER,
    })
      .select('_id')
      .lean();

    for (const r of recipients) {
      await createNotification({
        organizationId: doc.organizationId,
        branchId: doc.branchId,
        userId: r._id,
        type: 'DOCUMENT_EXPIRY',
        title: 'Document Expiring',
        message: `Document "${doc.title}" (${doc.category}) expires on ${new Date(doc.expiryDate).toISOString().slice(0, 10)}.`,
        resourceType: 'Document',
        resourceId: doc._id,
      });
      generated += 1;
    }
  }

  logger.info({ generated }, 'Expiry reminder sweep completed');
  return { generated };
}
