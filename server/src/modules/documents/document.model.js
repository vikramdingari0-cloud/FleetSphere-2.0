import mongoose from 'mongoose';
import { DOCUMENT_CATEGORIES } from '@fleetsphere/shared/constants';

const documentSchema = new mongoose.Schema(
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
      default: null,
      index: true,
    },
    category: { type: String, enum: DOCUMENT_CATEGORIES, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    relatedEntityType: {
      type: String,
      enum: ['Vehicle', 'Driver', 'Trip', 'Expense', 'Incident', 'MaintenanceRecord', 'Organization'],
      required: true,
      index: true,
    },
    relatedEntityId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    originalName: { type: String, required: true, trim: true, maxlength: 260 },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    storageProvider: { type: String, enum: ['local', 's3'], required: true },
    storageKey: { type: String, required: true, select: false },
    expiryDate: { type: Date, default: null, index: true },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

documentSchema.index({ organizationId: 1, relatedEntityType: 1, relatedEntityId: 1 });
documentSchema.index({ organizationId: 1, expiryDate: 1 });

export const Document = mongoose.models.Document || mongoose.model('Document', documentSchema);
