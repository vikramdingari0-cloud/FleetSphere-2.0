import mongoose from 'mongoose';
import env from '../config/env.js';
import logger from '../utils/logger.js';

let transactionsSupported = false;
let transactionsRequired = false;

export async function connectDatabase(uri, options = {}) {
  const requireTransactions =
    options.requireTransactions ?? env.REQUIRE_MONGODB_TRANSACTIONS ?? false;

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10000,
  });

  try {
    const admin = mongoose.connection.db.admin();
    const hello = await admin.command({ hello: 1 });
    transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch (err) {
    transactionsSupported = false;
    logger.warn({ err: { message: err?.message } }, 'Could not detect MongoDB replica-set topology');
  }

  transactionsRequired = Boolean(requireTransactions);

  if (transactionsRequired && !transactionsSupported) {
    await disconnectDatabase();
    throw new Error(
      'MongoDB transactions are required (REQUIRE_MONGODB_TRANSACTIONS=true), but the connected MongoDB server is standalone. Configure a replica set or MongoDB Atlas cluster.'
    );
  }

  if (transactionsSupported) {
    logger.info('MongoDB connected with replica-set transaction support');
  } else {
    logger.warn(
      'MongoDB connected in standalone mode; multi-document transactions inactive (allowed in local development/test only)'
    );
  }

  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  transactionsSupported = false;
  transactionsRequired = false;
}

export function isTransactionsSupported() {
  return transactionsSupported;
}

export function isTransactionsRequired() {
  return transactionsRequired;
}

/**
 * Runs an operation inside a MongoDB transaction when replica set is available.
 * In development/test standalone mode (when transactions are not required), executes work(null).
 * Never silently downgrades to work(null) when transactions are required or in production.
 */
export async function withTransaction(work, maxRetries = 3, options = {}) {
  const requireTx =
    options.requireTransactions ?? (transactionsRequired || env.NODE_ENV === 'production');

  if (!transactionsSupported) {
    if (requireTx) {
      throw new Error(
        'MongoDB multi-document transactions are required but unavailable on the current connection'
      );
    }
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
