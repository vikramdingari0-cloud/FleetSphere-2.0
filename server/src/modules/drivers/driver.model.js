import mongoose from 'mongoose';
import { EMPLOYMENT_STATUS, LICENSE_CLASSES } from '@fleetsphere/shared/constants';

const driverSchema = new mongoose.Schema(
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
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    employeeCode: { type: String, required: true, uppercase: true, trim: true, maxlength: 32 },
    firstName: { type: String, required: true, trim: true, maxlength: 80 },
    lastName: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 160 },
    phone: { type: String, required: true, trim: true, maxlength: 40 },
    dateOfBirth: { type: Date, default: null },
    address: { type: String, trim: true, maxlength: 300, default: '' },
    licenseNumber: { type: String, required: true, uppercase: true, trim: true, maxlength: 64 },
    licenseClasses: {
      type: [{ type: String, enum: LICENSE_CLASSES }],
      required: true,
      validate: [(arr) => Array.isArray(arr) && arr.length > 0, 'At least one license class is required'],
    },
    licenseExpiry: { type: Date, required: true, index: true },
    employmentStatus: {
      type: String,
      enum: Object.values(EMPLOYMENT_STATUS),
      default: EMPLOYMENT_STATUS.ACTIVE,
      index: true,
    },
    emergencyContact: {
      name: { type: String, trim: true, default: '' },
      relationship: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
    },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    reservationVersion: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

driverSchema.index({ organizationId: 1, employeeCode: 1 }, { unique: true });
driverSchema.index({ organizationId: 1, licenseNumber: 1 }, { unique: true });
driverSchema.index({ organizationId: 1, branchId: 1, employmentStatus: 1 });

export const Driver = mongoose.models.Driver || mongoose.model('Driver', driverSchema);
