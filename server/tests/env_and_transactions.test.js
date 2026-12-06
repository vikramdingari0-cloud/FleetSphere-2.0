import { afterEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import { parseEnv } from '../src/config/env.js';
import {
  connectDatabase,
  disconnectDatabase,
  isTransactionsRequired,
  isTransactionsSupported,
  withTransaction,
} from '../src/database/connection.js';
import { TEST_DB_URI } from './setup.js';

const VALID_PROD_BASE = {
  NODE_ENV: 'production',
  JWT_ACCESS_SECRET: 'prod_access_secret_9876543210_abcdef_123456',
  JWT_REFRESH_SECRET: 'prod_refresh_secret_0123456789_zyxwvu_654321',
  COOKIE_SECURE: 'true',
  COOKIE_SAME_SITE: 'none',
  STORAGE_PROVIDER: 'local',
};

describe('Environment Cookie & Transaction Config Validation', () => {
  it('preserves valid development defaults with lax non-secure cookies and optional transactions', () => {
    const parsed = parseEnv({
      NODE_ENV: 'development',
      COOKIE_SAME_SITE: 'lax',
      COOKIE_SECURE: 'false',
    });
    expect(parsed.COOKIE_SAME_SITE).toBe('lax');
    expect(parsed.COOKIE_SECURE).toBe(false);
    expect(parsed.REQUIRE_MONGODB_TRANSACTIONS).toBe(false);
  });

  it('rejects COOKIE_SAME_SITE=none when COOKIE_SECURE is not true', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        COOKIE_SAME_SITE: 'none',
        COOKIE_SECURE: 'false',
      })
    ).toThrow(/COOKIE_SECURE must be true when COOKIE_SAME_SITE is 'none'/);
  });

  it('rejects non-secure cookies in staging and production', () => {
    expect(() =>
      parseEnv({
        ...VALID_PROD_BASE,
        COOKIE_SECURE: 'false',
        COOKIE_SAME_SITE: 'lax',
      })
    ).toThrow(/COOKIE_SECURE must be true in staging and production/);

    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        APP_ENV: 'staging',
        COOKIE_SECURE: 'false',
        COOKIE_SAME_SITE: 'lax',
      })
    ).toThrow(/COOKIE_SECURE must be true in staging and production/);
  });

  it('accepts valid production cookie & secret configuration and defaults transactions to required', () => {
    const parsed = parseEnv(VALID_PROD_BASE);
    expect(parsed.COOKIE_SECURE).toBe(true);
    expect(parsed.COOKIE_SAME_SITE).toBe('none');
    expect(parsed.REQUIRE_MONGODB_TRANSACTIONS).toBe(true);
  });

  it('rejects disabling REQUIRE_MONGODB_TRANSACTIONS in staging or production', () => {
    expect(() =>
      parseEnv({
        ...VALID_PROD_BASE,
        REQUIRE_MONGODB_TRANSACTIONS: 'false',
      })
    ).toThrow(/REQUIRE_MONGODB_TRANSACTIONS cannot be disabled/);

    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        APP_ENV: 'staging',
        COOKIE_SECURE: 'true',
        REQUIRE_MONGODB_TRANSACTIONS: 'false',
      })
    ).toThrow(/REQUIRE_MONGODB_TRANSACTIONS cannot be disabled/);
  });
});

describe('MongoDB Transaction Enforcement & Session Cleanup', () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await disconnectDatabase();
  });

  it('allows standalone fallback work(null) in local development when transactions are not required', async () => {
    await connectDatabase(TEST_DB_URI, { requireTransactions: false });
    expect(isTransactionsRequired()).toBe(false);

    let receivedSession = 'unset';
    const result = await withTransaction(async (session) => {
      receivedSession = session;
      return 'ok-standalone';
    });

    expect(receivedSession).toBeNull();
    expect(result).toBe('ok-standalone');
  });

  it('fails startup cleanly when REQUIRE_MONGODB_TRANSACTIONS=true on standalone MongoDB without leaking credentials', async () => {
    await expect(
      connectDatabase(TEST_DB_URI, { requireTransactions: true })
    ).rejects.toThrow(/MongoDB transactions are required/);

    expect(mongoose.connection.readyState).toBe(0);
    expect(isTransactionsSupported()).toBe(false);
  });

  it('never silently downgrades withTransaction to work(null) when transactions are required but unsupported', async () => {
    await connectDatabase(TEST_DB_URI, { requireTransactions: false });

    const workSpy = vi.fn();
    await expect(
      withTransaction(workSpy, 3, { requireTransactions: true })
    ).rejects.toThrow(/transactions are required but unavailable/);

    expect(workSpy).not.toHaveBeenCalled();
  });

  it('detects replica-set topology, retries transient WriteConflict, and always ends MongoDB sessions', async () => {
    const adminMock = {
      command: vi.fn().mockResolvedValue({ setName: 'atlas-rs0' }),
    };

    vi.spyOn(mongoose, 'connect').mockResolvedValue(mongoose);
    vi.spyOn(mongoose.connection, 'db', 'get').mockReturnValue({
      admin: () => adminMock,
    });
    vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(1);
    vi.spyOn(mongoose, 'disconnect').mockResolvedValue();

    await connectDatabase('mongodb://127.0.0.1:27017/mock_rs', { requireTransactions: true });
    expect(isTransactionsSupported()).toBe(true);
    expect(isTransactionsRequired()).toBe(true);

    let attempts = 0;
    const endSession = vi.fn().mockResolvedValue();
    const startSessionSpy = vi.spyOn(mongoose, 'startSession').mockImplementation(async () => ({
      withTransaction: async (cb) => {
        attempts += 1;
        if (attempts === 1) {
          const err = new Error('WriteConflict');
          err.code = 112;
          throw err;
        }
        await cb();
      },
      endSession,
    }));

    const out = await withTransaction(async (session) => {
      expect(session).toBeTruthy();
      return 'committed';
    }, 3);

    expect(out).toBe('committed');
    expect(attempts).toBe(2);
    expect(startSessionSpy).toHaveBeenCalledTimes(2);
    expect(endSession).toHaveBeenCalledTimes(2);

    // Ensure session cleanup runs even when non-transient error is thrown
    const failingEndSession = vi.fn().mockResolvedValue();
    startSessionSpy.mockResolvedValueOnce({
      withTransaction: async () => {
        throw new Error('Business logic failure');
      },
      endSession: failingEndSession,
    });

    await expect(withTransaction(async () => {}, 3)).rejects.toThrow('Business logic failure');
    expect(failingEndSession).toHaveBeenCalledTimes(1);
  });
});
