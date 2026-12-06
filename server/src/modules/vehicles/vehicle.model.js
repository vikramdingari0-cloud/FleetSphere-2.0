import mongoose from 'mongoose';
import { FUEL_TYPES, VEHICLE_STATUS, VEHICLE_TYPES } from '@fleetsphere/shared/constants';

const vehicleSchema = new mongoose.Schema(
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
    registrationNumber: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 32,
    },
    vin: { type: String, uppercase: true, trim: true, maxlength: 32, default: '' },
    make: { type: String, required: true, trim: true, maxlength: 80 },
    model: { type: String, required: true, trim: true, maxlength: 80 },
    year: { type: Number, required: true, min: 1950, max: 2100 },
    vehicleType: { type: String, enum: VEHICLE_TYPES, required: true, index: true },
    fuelType: { type: String, enum: FUEL_TYPES, required: true },
    capacityKg: { type: Number, min: 0, default: 0 },
    passengerCapacity: { type: Number, min: 0, default: 2 },
    currentOdometer: { type: Number, min: 0, default: 0 },
    insuranceProvider: { type: String, trim: true, default: '' },
    insurancePolicyNumber: { type: String, trim: true, default: '' },
    insuranceExpiry: { type: Date, default: null, index: true },
    registrationExpiry: { type: Date, default: null, index: true },
    nextServiceOdometer: { type: Number, min: 0, default: null },
    nextServiceDate: { type: Date, default: null },
    status: {
      type: String,
      enum: Object.values(VEHICLE_STATUS),
      default: VEHICLE_STATUS.AVAILABLE,
      index: true,
    },
    lastKnownLocation: {
      lat: { type: Number, min: -90, max: 90, default: null },
      lng: { type: Number, min: -180, max: 180, default: null },
      recordedAt: { type: Date, default: null },
      source: { type: String, trim: true, default: null },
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

vehicleSchema.index({ organizationId: 1, registrationNumber: 1 }, { unique: true });
vehicleSchema.index({ organizationId: 1, branchId: 1, status: 1 });
vehicleSchema.index({ organizationId: 1, status: 1 });

export const Vehicle = mongoose.models.Vehicle || mongoose.model('Vehicle', vehicleSchema);
