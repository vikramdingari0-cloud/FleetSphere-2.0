import mongoose from 'mongoose';
import logger from '../utils/logger.js';

let transactionsSupported = false;

export async function connectDatabase(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10000,
  });

  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
    if (transactionsSupported) {
      logger.info('MongoDB connected with replica-set transaction support');
    } else {
      logger.warn(
        'MongoDB connected in standalone mode; multi-document transactions inactive (use replica set / Atlas in production)'
      );
    }
  } catch (err) {
    transactionsSupported = false;
    logger.warn({ err }, 'Could not detect MongoDB replica-set topology');
  }

  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  transactionsSupported = false;
}

export function isTransactionsSupported() {
  return transactionsSupported;
}

/**
 * Runs an operation inside a MongoDB transaction when replica set is available,
 * or directly without a session on standalone topologies.
 */
export async function withTransaction(work, maxRetries = 3) {
  if (!transactionsSupported) {
    return work(null);
  }

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      let result;
      await session.withTransaction(async () => {
        result = await work(session);
      });
      return result;
    } catch (err) {
      const isTransient =
        err?.hasErrorLabel?.('TransientTransactionError') ||
        err?.code === 112; // WriteConflict
      if (isTransient && attempt < maxRetries) {
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }
}
