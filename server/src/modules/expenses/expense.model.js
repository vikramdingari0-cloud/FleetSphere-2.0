import mongoose from 'mongoose';
import { EXPENSE_CATEGORIES, EXPENSE_STATUS } from '@fleetsphere/shared/constants';

const expenseSchema = new mongoose.Schema(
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
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    currency: { type: String, uppercase: true, trim: true, default: 'USD', maxlength: 8 },
    expenseDate: { type: Date, required: true, index: true },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', default: null, index: true },
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'Driver', default: null, index: true },
    tripId: { type: mongoose.Schema.Types.ObjectId, ref: 'Trip', default: null },
    maintenanceId: { type: mongoose.Schema.Types.ObjectId, ref: 'MaintenanceRecord', default: null },
    fuelRecordId: { type: mongoose.Schema.Types.ObjectId, ref: 'FuelRecord', default: null },
    receiptDocumentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', default: null },
    status: {
      type: String,
      enum: Object.values(EXPENSE_STATUS),
      default: EXPENSE_STATUS.SUBMITTED,
      index: true,
    },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewComments: { type: String, trim: true, maxlength: 500, default: '' },
    rejectionReason: { type: String, trim: true, maxlength: 500, default: '' },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

expenseSchema.index({ organizationId: 1, status: 1, expenseDate: -1 });
expenseSchema.index({ organizationId: 1, branchId: 1, category: 1, expenseDate: -1 });

export const Expense = mongoose.models.Expense || mongoose.model('Expense', expenseSchema);
