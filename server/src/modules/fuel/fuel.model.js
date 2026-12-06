import mongoose from 'mongoose';
import { FUEL_TYPES } from '@fleetsphere/shared/constants';

const fuelRecordSchema = new mongoose.Schema(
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
      default: null,
      index: true,
    },
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      default: null,
    },
    fuelType: { type: String, enum: FUEL_TYPES, required: true },
    quantityLitres: { type: Number, required: true, min: 0.1 },
    cost: { type: Number, required: true, min: 0 },
    currency: { type: String, uppercase: true, trim: true, default: 'USD', maxlength: 8 },
    fueledAt: { type: Date, required: true, index: true },
    odometer: { type: Number, required: true, min: 0 },
    stationName: { type: String, required: true, trim: true, maxlength: 160 },
    isFullTank: { type: Boolean, default: true },
    receiptDocumentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      default: null,
    },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

fuelRecordSchema.index({ organizationId: 1, vehicleId: 1, fueledAt: 1 });
fuelRecordSchema.index({ organizationId: 1, branchId: 1, fueledAt: -1 });

export const FuelRecord = mongoose.models.FuelRecord || mongoose.model('FuelRecord', fuelRecordSchema);
