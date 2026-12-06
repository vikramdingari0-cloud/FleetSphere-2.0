import { JobExecution } from './jobExecution.model.js';
import { withResourceLocks } from '../utils/lock.js';
import logger from '../utils/logger.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Executes a background job with serialized lock protection, persisted execution ledger,
 * and exponential-backoff retries so failures are tracked rather than silently lost.
 */
export async function runJobWithRetry(jobName, workFn, { maxAttempts = 3, backoffMs = 250 } = {}) {
  return withResourceLocks([`job:${jobName}`], async () => {
    const execution = await JobExecution.create({
      jobName,
      status: 'RUNNING',
      attempts: 1,
      maxAttempts,
      startedAt: new Date(),
    });

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const result = await workFn();
        execution.status = 'COMPLETED';
        execution.attempts = attempt;
        execution.completedAt = new Date();
        execution.result = result ?? null;
        execution.lastError = null;
        await execution.save();
        return { executionId: String(execution._id), status: 'COMPLETED', attempts: attempt, result };
      } catch (err) {
        execution.attempts = attempt;
        execution.lastError = err?.message || 'Unknown job error';
        if (attempt < maxAttempts) {
          await execution.save();
          await sleep(backoffMs * 2 ** (attempt - 1));
        } else {
          execution.status = 'FAILED';
          execution.completedAt = new Date();
          await execution.save();
          logger.error({ err, jobName, executionId: execution._id }, 'Background job exhausted retries');
          throw err;
        }
      }
    }
    return null;
  });
}
