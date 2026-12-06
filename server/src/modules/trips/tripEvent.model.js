import mongoose from 'mongoose';

const tripEventSchema = new mongoose.Schema(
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
    tripId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: true,
      index: true,
    },
    eventType: {
      type: String,
      required: true,
      enum: [
        'TRIP_CREATED',
        'TRIP_SCHEDULED',
        'TRIP_STARTED',
        'STOP_ARRIVED',
        'ODOMETER_CHECKPOINT',
        'LOCATION_CHECKPOINT',
        'TRIP_COMPLETED',
        'TRIP_CANCELLED',
        'TRIP_ADJUSTED',
      ],
      index: true,
    },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    odometer: { type: Number, min: 0, default: null },
    location: {
      address: { type: String, trim: true, default: '' },
      lat: { type: Number, min: -90, max: 90, default: null },
      lng: { type: Number, min: -180, max: 180, default: null },
    },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    occurredAt: { type: Date, default: Date.now, index: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

tripEventSchema.index({ tripId: 1, occurredAt: 1 });

export const TripEvent = mongoose.models.TripEvent || mongoose.model('TripEvent', tripEventSchema);
