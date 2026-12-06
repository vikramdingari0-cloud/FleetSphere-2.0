import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  closeTestDatabase,
  initTestApp,
  resetTestDatabase,
  seedTwoTenants,
} from './setup.js';
import { Expense } from '../src/modules/expenses/expense.model.js';
import { runJobWithRetry } from '../src/jobs/jobRunner.js';
import { JobExecution } from '../src/jobs/jobExecution.model.js';

let app;
let fixtures;

async function loginAs(email, password = 'TestPass@123') {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return {
    token: res.body.data.accessToken,
    user: res.body.data.user,
    cookies: res.headers['set-cookie'],
  };
}

describe('Hardening: Idempotency, Cookie Origin CSRF, Document Isolation & Retryable Jobs', () => {
  beforeAll(async () => {
    app = await initTestApp();
  });

  beforeEach(async () => {
    await resetTestDatabase();
    fixtures = await seedTwoTenants();
  });

  afterAll(async () => {
    await closeTestDatabase();
  });

  it('enforces Idempotency-Key on critical POST endpoints without creating duplicates', async () => {
    const fleetAuth = await loginAs('fleet.a@test.io');
    const idemKey = 'exp-idem-001';

    const payload = {
      branchId: String(fixtures.branchA1._id),
      category: 'TOLLS',
      amount: 33.5,
      expenseDate: new Date().toISOString(),
      description: 'Idempotent Toll Submission',
    };

    const first = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .set('Idempotency-Key', idemKey)
      .send(payload);
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .set('Idempotency-Key', idemKey)
      .send(payload);
    expect(second.status).toBe(201);
    expect(second.headers['x-idempotent-replay']).toBe('true');
    expect(second.body.data._id).toBe(first.body.data._id);

    const count = await Expense.countDocuments({ organizationId: fixtures.orgA._id });
    expect(count).toBe(1);
  });

  it('blocks disallowed Origin on cookie-authenticated refresh and logout endpoints', async () => {
    const auth = await loginAs('fleet.a@test.io');

    const badRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://malicious.example.com')
      .set('Cookie', auth.cookies);
    expect(badRefresh.status).toBe(403);

    const validRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Cookie', auth.cookies);
    expect(validRefresh.status).toBe(200);
  });

  it('blocks cross-organization document download attempts', async () => {
    const fleetA = await loginAs('fleet.a@test.io');
    const fleetB = await loginAs('fleet.b@test.io');

    const vRes = await request(app)
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${fleetA.token}`)
      .send({
        branchId: String(fixtures.branchA1._id),
        registrationNumber: 'DOC-SEC-01',
        make: 'Volvo',
        model: 'FH16',
        year: 2025,
        vehicleType: 'TRUCK',
        fuelType: 'DIESEL',
      });
    expect(vRes.status).toBe(201);

    const docRes = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${fleetA.token}`)
      .field('category', 'INSURANCE')
      .field('title', 'Alpha Policy')
      .field('relatedEntityType', 'Vehicle')
      .field('relatedEntityId', vRes.body.data._id)
      .attach('file', Buffer.from('%PDF-1.4\n%%EOF'), 'policy.pdf');
    expect(docRes.status).toBe(201);

    const crossDownload = await request(app)
      .get(`/api/v1/documents/${docRes.body.data._id}/download`)
      .set('Authorization', `Bearer ${fleetB.token}`);
    expect(crossDownload.status).toBe(403);
  });

  it('retries failed background jobs and persists execution ledger', async () => {
    let attempts = 0;
    const result = await runJobWithRetry(
      'testRecoveryJob',
      async () => {
        attempts += 1;
        if (attempts < 2) {
          throw new Error('Transient failure');
        }
        return { processed: 4 };
      },
      { maxAttempts: 3, backoffMs: 10 }
    );

    expect(result.status).toBe('COMPLETED');
    expect(result.attempts).toBe(2);

    const stored = await JobExecution.findById(result.executionId).lean();
    expect(stored.status).toBe('COMPLETED');
    expect(stored.attempts).toBe(2);
    expect(stored.result).toEqual({ processed: 4 });
  });

  it('exposes liveness/readiness health endpoints and Helmet security headers', async () => {
    const live = await request(app).get('/api/v1/health/live');
    expect(live.status).toBe(200);
    expect(live.headers['x-content-type-options']).toBe('nosniff');
    expect(live.headers['x-powered-by']).toBeUndefined();

    const ready = await request(app).get('/api/v1/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.data.database).toBe('connected');
  });
});
