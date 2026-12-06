import mongoose from 'mongoose';

const jobExecutionSchema = new mongoose.Schema(
  {
    jobName: { type: String, required: true, trim: true, index: true },
    status: {
      type: String,
      enum: ['RUNNING', 'COMPLETED', 'FAILED'],
      required: true,
      index: true,
    },
    attempts: { type: Number, default: 1, min: 1 },
    maxAttempts: { type: Number, default: 3, min: 1 },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    result: { type: mongoose.Schema.Types.Mixed, default: null },
    lastError: { type: String, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

jobExecutionSchema.index({ jobName: 1, createdAt: -1 });

export const JobExecution = mongoose.models.JobExecution || mongoose.model('JobExecution', jobExecutionSchema);
