import mongoose from 'mongoose';

const branchSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    code: { type: String, required: true, uppercase: true, trim: true, maxlength: 32 },
    address: { type: String, trim: true, default: '', maxlength: 300 },
    city: { type: String, trim: true, default: '', maxlength: 80 },
    state: { type: String, trim: true, default: '', maxlength: 80 },
    country: { type: String, trim: true, default: '', maxlength: 80 },
    coordinates: {
      lat: { type: Number, min: -90, max: 90, default: null },
      lng: { type: Number, min: -180, max: 180, default: null },
    },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, lowercase: true, trim: true, default: '' },
    managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isActive: { type: Boolean, default: true, index: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

branchSchema.index({ organizationId: 1, code: 1 }, { unique: true });
branchSchema.index({ organizationId: 1, isActive: 1 });

export const Branch = mongoose.models.Branch || mongoose.model('Branch', branchSchema);
