import mongoose from 'mongoose';
import { ASSIGNMENT_STATUS } from '@fleetsphere/shared/constants';

const assignmentSchema = new mongoose.Schema(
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
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      required: true,
      index: true,
    },
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      default: null,
    },
    startTime: { type: Date, required: true, index: true },
    endTime: { type: Date, required: true, index: true },
    purpose: { type: String, required: true, trim: true, maxlength: 300 },
    status: {
      type: String,
      enum: Object.values(ASSIGNMENT_STATUS),
      default: ASSIGNMENT_STATUS.SCHEDULED,
      index: true,
    },
    cancelledReason: { type: String, trim: true, maxlength: 300, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

assignmentSchema.index({ organizationId: 1, vehicleId: 1, status: 1, startTime: 1, endTime: 1 });
assignmentSchema.index({ organizationId: 1, driverId: 1, status: 1, startTime: 1, endTime: 1 });
assignmentSchema.index({ organizationId: 1, branchId: 1, status: 1 });

export const Assignment = mongoose.models.Assignment || mongoose.model('Assignment', assignmentSchema);
