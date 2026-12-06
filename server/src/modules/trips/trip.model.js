import mongoose from 'mongoose';
import { TRIP_STATUS } from '@fleetsphere/shared/constants';

const locationPointSchema = new mongoose.Schema(
  {
    address: { type: String, required: true, trim: true, maxlength: 300 },
    lat: { type: Number, min: -90, max: 90, default: null },
    lng: { type: Number, min: -180, max: 180, default: null },
  },
  { _id: false }
);

const tripStopSchema = new mongoose.Schema(
  {
    sequence: { type: Number, required: true, min: 1 },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    lat: { type: Number, min: -90, max: 90, default: null },
    lng: { type: Number, min: -180, max: 180, default: null },
    arrivedAt: { type: Date, default: null },
    notes: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { _id: false }
);

const tripAdjustmentSchema = new mongoose.Schema(
  {
    adjustedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    adjustedAt: { type: Date, default: Date.now },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    previousEndOdometer: { type: Number, default: null },
    newEndOdometer: { type: Number, default: null },
    previousDistanceKm: { type: Number, default: null },
    newDistanceKm: { type: Number, default: null },
    previousNotes: { type: String, default: '' },
    newNotes: { type: String, default: '' },
  },
  { _id: false }
);

const tripSchema = new mongoose.Schema(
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
    tripReference: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 40,
    },
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Assignment',
      default: null,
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
    origin: { type: locationPointSchema, required: true },
    destination: { type: locationPointSchema, required: true },
    stops: { type: [tripStopSchema], default: [] },
    plannedDistanceKm: { type: Number, min: 0, default: null },
    actualDistanceKm: { type: Number, min: 0, default: null },
    plannedStartAt: { type: Date, required: true, index: true },
    actualStartAt: { type: Date, default: null },
    plannedCompletionAt: { type: Date, required: true, index: true },
    actualCompletionAt: { type: Date, default: null },
    startOdometer: { type: Number, min: 0, default: null },
    endOdometer: { type: Number, min: 0, default: null },
    status: {
      type: String,
      enum: Object.values(TRIP_STATUS),
      default: TRIP_STATUS.PLANNED,
      index: true,
    },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    completionNotes: { type: String, trim: true, maxlength: 1000, default: '' },
    cancellationReason: { type: String, trim: true, maxlength: 500, default: '' },
    routeSummary: {
      provider: { type: String, default: null },
      distanceKm: { type: Number, default: null },
      durationMinutes: { type: Number, default: null },
      geometry: { type: mongoose.Schema.Types.Mixed, default: null },
    },
    adjustments: { type: [tripAdjustmentSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

tripSchema.index({ organizationId: 1, tripReference: 1 }, { unique: true });
tripSchema.index({ organizationId: 1, branchId: 1, status: 1 });
tripSchema.index({ organizationId: 1, plannedCompletionAt: -1, status: 1 });

export const Trip = mongoose.models.Trip || mongoose.model('Trip', tripSchema);
