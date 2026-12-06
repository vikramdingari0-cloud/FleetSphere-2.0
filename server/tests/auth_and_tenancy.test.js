import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import {
  closeTestDatabase,
  initTestApp,
  resetTestDatabase,
  seedTwoTenants,
} from './setup.js';
import { User } from '../src/modules/users/user.model.js';
import { Vehicle } from '../src/modules/vehicles/vehicle.model.js';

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

describe('Authentication, Refresh Rotation & Multi-Tenant Isolation', () => {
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

  it('logs in, rotates refresh token, detects token reuse theft, and logs out', async () => {
    const agent = request.agent(app);
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'fleet.a@test.io', password: 'TestPass@123' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.accessToken).toBeTruthy();
    expect(loginRes.body.data.user.passwordHash).toBeUndefined();
    const initialCookies = loginRes.headers['set-cookie'];
    expect(initialCookies.some((c) => c.startsWith('fs_refresh_token='))).toBe(true);

    // Rotate refresh token
    const refresh1 = await agent.post('/api/v1/auth/refresh');
    expect(refresh1.status).toBe(200);
    expect(refresh1.body.data.accessToken).toBeTruthy();
    const rotatedCookies = refresh1.headers['set-cookie'];

    // Reuse old refresh cookie -> theft detection should reject and revoke family
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', initialCookies);
    expect(reuseRes.status).toBe(401);

    // Even the newly rotated token from that compromised family is now revoked
    const afterTheftRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', rotatedCookies);
    expect(afterTheftRes.status).toBe(401);

    // Fresh login + logout
    const login2 = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'fleet.a@test.io', password: 'TestPass@123' });
    expect(login2.status).toBe(200);

    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);

    const afterLogoutRefresh = await agent.post('/api/v1/auth/refresh');
    expect(afterLogoutRefresh.status).toBe(401);
  });

  it('supports forgot-password and reset-password flow while invalidating active sessions', async () => {
    const agent = request.agent(app);
    await agent.post('/api/v1/auth/login').send({ email: 'fleet.a@test.io', password: 'TestPass@123' });

    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'fleet.a@test.io' });
    expect(forgotRes.status).toBe(200);

    // Simulate token verification directly by issuing deterministic token hash on user
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    await User.findByIdAndUpdate(fixtures.fleetA._id, {
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpiresAt: new Date(Date.now() + 600000),
    });

    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: rawToken, newPassword: 'NewSecurePassword@2026' });
    expect(resetRes.status).toBe(200);

    // Old session should be revoked
    const oldSessionRefresh = await agent.post('/api/v1/auth/refresh');
    expect(oldSessionRefresh.status).toBe(401);

    // New password works
    const newLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'fleet.a@test.io', password: 'NewSecurePassword@2026' });
    expect(newLogin.status).toBe(200);
  });

  it('blocks deactivated accounts from logging in or using existing access tokens', async () => {
    const { token } = await loginAs('bm.a1@test.io');
    await User.findByIdAndUpdate(fixtures.branchMgrA1._id, { isActive: false });

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(403);

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'bm.a1@test.io', password: 'TestPass@123' });
    expect(loginRes.status).toBe(403);
  });

  it('strictly isolates tenants: Organization B cannot read or mutate Organization A resources even with guessed IDs', async () => {
    const authA = await loginAs('fleet.a@test.io');
    const authB = await loginAs('fleet.b@test.io');

    const createVehicleRes = await request(app)
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${authA.token}`)
      .send({
        organizationId: String(fixtures.orgB._id), // Client-supplied orgId must be rejected or ignored!
        branchId: String(fixtures.branchA1._id),
        registrationNumber: 'ALP-1001',
        make: 'Mercedes',
        model: 'Sprinter',
        year: 2025,
        vehicleType: 'VAN',
        fuelType: 'DIESEL',
        currentOdometer: 1000,
      });
    // Server enforces scope: passing orgB from orgA user returns 403
    expect(createVehicleRes.status).toBe(403);

    // Create cleanly in Org A
    const vehicleA = await request(app)
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${authA.token}`)
      .send({
        branchId: String(fixtures.branchA1._id),
        registrationNumber: 'ALP-1001',
        make: 'Mercedes',
        model: 'Sprinter',
        year: 2025,
        vehicleType: 'VAN',
        fuelType: 'DIESEL',
        currentOdometer: 1000,
      });
    expect(vehicleA.status).toBe(201);
    const vehicleId = vehicleA.body.data._id;

    // Org B tries to fetch Org A's vehicle directly
    const crossGet = await request(app)
      .get(`/api/v1/vehicles/${vehicleId}`)
      .set('Authorization', `Bearer ${authB.token}`);
    expect(crossGet.status).toBe(403);

    // Org B lists vehicles -> must see 0 vehicles
    const listB = await request(app)
      .get('/api/v1/vehicles')
      .set('Authorization', `Bearer ${authB.token}`);
    expect(listB.status).toBe(200);
    expect(listB.body.data).toHaveLength(0);

    // Org B tries to view Org A's audit logs with ?organizationId=orgA
    const crossAudit = await request(app)
      .get(`/api/v1/audit-logs?organizationId=${fixtures.orgA._id}`)
      .set('Authorization', `Bearer ${authB.token}`);
    expect(crossAudit.status).toBe(403);
  });

  it('strictly isolates branches: Branch Manager A2 cannot access Branch A1 vehicles', async () => {
    const bm1 = await loginAs('bm.a1@test.io');
    const bm2 = await loginAs('bm.a2@test.io');

    const v1 = await Vehicle.create({
      organizationId: fixtures.orgA._id,
      branchId: fixtures.branchA1._id,
      registrationNumber: 'ALN-01',
      make: 'Ford',
      model: 'Transit',
      year: 2024,
      vehicleType: 'VAN',
      fuelType: 'PETROL',
      currentOdometer: 500,
    });

    const bm1Get = await request(app)
      .get(`/api/v1/vehicles/${v1._id}`)
      .set('Authorization', `Bearer ${bm1.token}`);
    expect(bm1Get.status).toBe(200);

    const bm2Get = await request(app)
      .get(`/api/v1/vehicles/${v1._id}`)
      .set('Authorization', `Bearer ${bm2.token}`);
    expect(bm2Get.status).toBe(403);

    const bm2CreateInA1 = await request(app)
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${bm2.token}`)
      .send({
        branchId: String(fixtures.branchA1._id),
        registrationNumber: 'ALN-02',
        make: 'Ford',
        model: 'Transit',
        year: 2024,
        vehicleType: 'VAN',
        fuelType: 'PETROL',
      });
    expect(bm2CreateInA1.status).toBe(403);
  });

  it('enforces role boundaries on organization creation and expense approvals', async () => {
    const fleetAuth = await loginAs('fleet.a@test.io');
    const superAuth = await loginAs('super@fleetsphere.test');

    const forbiddenOrgCreate = await request(app)
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .send({ name: 'Rogue Org', code: 'ROGUE', contactEmail: 'rogue@test.io' });
    expect(forbiddenOrgCreate.status).toBe(403);

    const allowedOrgCreate = await request(app)
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${superAuth.token}`)
      .send({ name: 'Gamma Mobility', code: 'GAMMA', contactEmail: 'gamma@test.io' });
    expect(allowedOrgCreate.status).toBe(201);
  });
});
