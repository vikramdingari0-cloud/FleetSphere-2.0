import mongoose from 'mongoose';
import { MAINTENANCE_STATUS, MAINTENANCE_TYPES } from '@fleetsphere/shared/constants';

const maintenanceSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
      index: true,
    },
    vehicleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vehicle',
      required: true,
      index: true,
    },
    maintenanceType: { type: String, enum: MAINTENANCE_TYPES, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    scheduledDate: { type: Date, required: true, index: true },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    odometerAtService: { type: Number, min: 0, default: null },
    nextDueOdometer: { type: Number, min: 0, default: null },
    nextDueDate: { type: Date, default: null },
    cost: { type: Number, min: 0, default: 0 },
    vendorName: { type: String, trim: true, maxlength: 160, default: '' },
    partsReplaced: { type: [String], default: [] },
    repairNotes: { type: String, trim: true, maxlength: 1000, default: '' },
    downtimeHours: { type: Number, min: 0, default: 0 },
    status: {
      type: String,
      enum: Object.values(MAINTENANCE_STATUS),
      default: MAINTENANCE_STATUS.SCHEDULED,
      index: true,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

maintenanceSchema.index({ organizationId: 1, branchId: 1, status: 1 });
maintenanceSchema.index({ organizationId: 1, vehicleId: 1, scheduledDate: -1 });

export const MaintenanceRecord = mongoose.models.MaintenanceRecord || mongoose.model('MaintenanceRecord', maintenanceSchema);
