import mongoose from 'mongoose';

const organizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 32,
    },
    industry: { type: String, trim: true, default: 'Logistics & Fleet Transport', maxlength: 100 },
    contactEmail: { type: String, required: true, lowercase: true, trim: true, maxlength: 160 },
    contactPhone: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '', maxlength: 300 },
    timezone: { type: String, trim: true, default: 'UTC', maxlength: 64 },
    currency: { type: String, uppercase: true, trim: true, default: 'USD', maxlength: 8 },
    settings: {
      allowFinanceSelfApproval: { type: Boolean, default: false },
      requireTripCompletionNotes: { type: Boolean, default: true },
      maintenanceReminderKm: { type: Number, default: 5000, min: 100 },
      licenseExpiryAlertDays: { type: Number, default: 30, min: 1 },
      documentExpiryAlertDays: { type: Number, default: 30, min: 1 },
    },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

organizationSchema.index({ name: 1 });

export const Organization = mongoose.models.Organization || mongoose.model('Organization', organizationSchema);
