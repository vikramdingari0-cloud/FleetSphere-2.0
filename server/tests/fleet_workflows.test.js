import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import {
  closeTestDatabase,
  initTestApp,
  resetTestDatabase,
  seedTwoTenants,
} from './setup.js';
import { User } from '../src/modules/users/user.model.js';
import { ROLES } from '@fleetsphere/shared/constants';

let app;
let fixtures;

async function loginAs(email, password = 'TestPass@123') {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  return { token: res.body.data.accessToken, user: res.body.data.user };
}

describe('Core Fleet, Concurrency, Supporting & Intelligence Workflows', () => {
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

  it('executes complete end-to-end fleet lifecycle, concurrency conflict guard, and analytics verification', async () => {
    const fleetAuth = await loginAs('fleet.a@test.io');
    const financeAuth = await loginAs('finance.a@test.io');

    // 1. Create a DRIVER user account + Driver record
    const driverPw = await bcrypt.hash('TestPass@123', 10);
    const driverUser = await User.create({
      organizationId: fixtures.orgA._id,
      branchId: fixtures.branchA1._id,
      firstName: 'Sam',
      lastName: 'Reyes',
      email: 'sam.driver@test.io',
      passwordHash: driverPw,
      role: ROLES.DRIVER,
      isActive: true,
    });

    const driverRes = await request(app)
      .post('/api/v1/drivers')
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .send({
        branchId: String(fixtures.branchA1._id),
        userId: String(driverUser._id),
        employeeCode: 'EMP-01',
        firstName: 'Sam',
        lastName: 'Reyes',
        email: 'sam.driver@test.io',
        phone: '+1-206-555-0144',
        licenseNumber: 'WA-LIC-001',
        licenseClasses: ['LIGHT', 'MEDIUM'],
        licenseExpiry: new Date(Date.now() + 365 * 86400000).toISOString(),
        employmentStatus: 'ACTIVE',
      });
    expect(driverRes.status).toBe(201);
    const driverId = driverRes.body.data._id;

    // Login as driver after driverId linkage
    const driverAuth = await loginAs('sam.driver@test.io');

    // 2. Register a Truck (requires MEDIUM/HEAVY) and a Semi-Truck (requires HEAVY/HAZMAT -> incompatible!)
    const truckRes = await request(app)
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .send({
        branchId: String(fixtures.branchA1._id),
        registrationNumber: 'SEA-TRK-01',
        make: 'Ford',
        model: 'F-550',
        year: 2025,
        vehicleType: 'TRUCK',
        fuelType: 'DIESEL',
        currentOdometer: 10000,
      });
    expect(truckRes.status).toBe(201);
    const truckId = truckRes.body.data._id;

    const semiRes = await request(app)
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .send({
        branchId: String(fixtures.branchA1._id),
        registrationNumber: 'SEA-SEMI-01',
        make: 'Kenworth',
        model: 'T680',
        year: 2025,
        vehicleType: 'SEMI_TRUCK',
        fuelType: 'DIESEL',
        currentOdometer: 5000,
      });
    expect(semiRes.status).toBe(201);
    const semiId = semiRes.body.data._id;

    // Driver lacks HEAVY/HAZMAT license for SEMI_TRUCK -> must fail with 409
    const incompatibleAssign = await request(app)
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .send({
        vehicleId: semiId,
        driverId,
        startTime: new Date(Date.now() - 10 * 60000).toISOString(),
        endTime: new Date(Date.now() + 4 * 3600000).toISOString(),
        purpose: 'Heavy Freight Test',
      });
    expect(incompatibleAssign.status).toBe(409);

    // 3. Test CONCURRENT assignment attempts for the same vehicle & overlapping window
    const startWindow = new Date(Date.now() - 5 * 60000).toISOString();
    const endWindow = new Date(Date.now() + 4 * 3600000).toISOString();

    const [c1, c2] = await Promise.all([
      request(app)
        .post('/api/v1/assignments')
        .set('Authorization', `Bearer ${fleetAuth.token}`)
        .send({
          vehicleId: truckId,
          driverId,
          startTime: startWindow,
          endTime: endWindow,
          purpose: 'Corridor Dispatch A',
        }),
      request(app)
        .post('/api/v1/assignments')
        .set('Authorization', `Bearer ${fleetAuth.token}`)
        .send({
          vehicleId: truckId,
          driverId,
          startTime: startWindow,
          endTime: endWindow,
          purpose: 'Corridor Dispatch B',
        }),
    ]);

    const statuses = [c1.status, c2.status].sort();
    expect(statuses).toEqual([201, 409]);
    const assignmentId = c1.status === 201 ? c1.body.data._id : c2.body.data._id;

    // 4. Create Trip, Start Trip, Reject Invalid Odometer, Complete Trip
    const tripRes = await request(app)
      .post('/api/v1/trips')
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .send({
        assignmentId,
        vehicleId: truckId,
        driverId,
        origin: { address: 'Seattle Depot', lat: 47.6062, lng: -122.3321 },
        destination: { address: 'Tacoma Port', lat: 47.2529, lng: -122.4443 },
        plannedDistanceKm: 55,
        plannedStartAt: new Date(Date.now() - 60000).toISOString(),
        plannedCompletionAt: new Date(Date.now() + 3 * 3600000).toISOString(),
      });
    expect(tripRes.status).toBe(201);
    const tripId = tripRes.body.data._id;

    // Driver starts trip (reject regressive odometer < 10000)
    const badStart = await request(app)
      .post(`/api/v1/trips/${tripId}/start`)
      .set('Authorization', `Bearer ${driverAuth.token}`)
      .send({ startOdometer: 9500 });
    expect(badStart.status).toBe(400);

    const goodStart = await request(app)
      .post(`/api/v1/trips/${tripId}/start`)
      .set('Authorization', `Bearer ${driverAuth.token}`)
      .send({ startOdometer: 10000 });
    expect(goodStart.status).toBe(200);
    expect(goodStart.body.data.status).toBe('IN_PROGRESS');

    // Vehicle cannot enter maintenance while ON_TRIP
    const conflictMaint = await request(app)
      .post('/api/v1/maintenance')
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .send({
        vehicleId: truckId,
        maintenanceType: 'EMERGENCY',
        title: 'Mid-trip test',
        scheduledDate: new Date().toISOString(),
        startImmediately: true,
      });
    expect(conflictMaint.status).toBe(409);

    // Negative trip distance rejected
    const badComplete = await request(app)
      .post(`/api/v1/trips/${tripId}/complete`)
      .set('Authorization', `Bearer ${driverAuth.token}`)
      .send({ endOdometer: 9900, completionNotes: 'Invalid test' });
    expect(badComplete.status).toBe(400);

    // Complete trip validly (10450 - 10000 = 450 km)
    const goodComplete = await request(app)
      .post(`/api/v1/trips/${tripId}/complete`)
      .set('Authorization', `Bearer ${driverAuth.token}`)
      .send({ endOdometer: 10450, completionNotes: 'Arrived cleanly at Tacoma Port' });
    expect(goodComplete.status).toBe(200);
    expect(goodComplete.body.data.status).toBe('COMPLETED');
    expect(goodComplete.body.data.actualDistanceKm).toBe(450);

    // Completed trip cannot restart
    const restartRes = await request(app)
      .post(`/api/v1/trips/${tripId}/start`)
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .send({ startOdometer: 10450 });
    expect(restartRes.status).toBe(409);

    // 5. Fuel chronology & efficiency (450 km / 45 litres = 10 km/l)
    const fuel1 = await request(app)
      .post('/api/v1/fuel')
      .set('Authorization', `Bearer ${driverAuth.token}`)
      .send({
        vehicleId: truckId,
        quantityLitres: 50,
        cost: 80,
        fueledAt: new Date(Date.now() - 3600000).toISOString(),
        odometer: 10000,
        stationName: 'Seattle Fleet Fuel',
      });
    expect(fuel1.status).toBe(201);

    // Insufficient data with 1 record
    const eff1 = await request(app)
      .get(`/api/v1/fuel/efficiency/${truckId}`)
      .set('Authorization', `Bearer ${fleetAuth.token}`);
    expect(eff1.status).toBe(200);
    expect(eff1.body.data.dataSufficient).toBe(false);
    expect(eff1.body.data.efficiencyKmPerLitre).toBeNull();

    // Chronological violation (odometer lower than prior fuel record)
    const badFuel = await request(app)
      .post('/api/v1/fuel')
      .set('Authorization', `Bearer ${driverAuth.token}`)
      .send({
        vehicleId: truckId,
        quantityLitres: 45,
        cost: 72,
        fueledAt: new Date().toISOString(),
        odometer: 9900,
        stationName: 'Tacoma Fuel',
      });
    expect(badFuel.status).toBe(400);

    const fuel2 = await request(app)
      .post('/api/v1/fuel')
      .set('Authorization', `Bearer ${driverAuth.token}`)
      .send({
        vehicleId: truckId,
        quantityLitres: 45,
        cost: 72,
        fueledAt: new Date().toISOString(),
        odometer: 10450,
        stationName: 'Tacoma Fuel',
      });
    expect(fuel2.status).toBe(201);

    // Duplicate detection
    const dupFuel = await request(app)
      .post('/api/v1/fuel')
      .set('Authorization', `Bearer ${driverAuth.token}`)
      .send({
        vehicleId: truckId,
        quantityLitres: 45,
        cost: 72,
        fueledAt: new Date().toISOString(),
        odometer: 10450,
        stationName: 'Tacoma Fuel',
      });
    expect(dupFuel.status).toBe(409);

    const eff2 = await request(app)
      .get(`/api/v1/fuel/efficiency/${truckId}`)
      .set('Authorization', `Bearer ${fleetAuth.token}`);
    expect(eff2.status).toBe(200);
    expect(eff2.body.data.dataSufficient).toBe(true);
    expect(eff2.body.data.efficiencyKmPerLitre).toBe(10);

    // 6. Expense submission + Finance Officer approval + Self-approval & immutability checks
    const expRes = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${driverAuth.token}`)
      .send({
        category: 'TOLLS',
        amount: 28,
        expenseDate: new Date().toISOString(),
        description: 'Tacoma Bridge Toll',
        vehicleId: truckId,
        tripId,
      });
    expect(expRes.status).toBe(201);
    const expenseId = expRes.body.data._id;

    // Driver cannot approve expense
    const driverApprove = await request(app)
      .post(`/api/v1/expenses/${expenseId}/review`)
      .set('Authorization', `Bearer ${driverAuth.token}`)
      .send({ decision: 'APPROVED' });
    expect(driverApprove.status).toBe(403);

    // Finance Officer approves expense
    const finApprove = await request(app)
      .post(`/api/v1/expenses/${expenseId}/review`)
      .set('Authorization', `Bearer ${financeAuth.token}`)
      .send({ decision: 'APPROVED', reviewComments: 'Receipt verified' });
    expect(finApprove.status).toBe(200);
    expect(finApprove.body.data.status).toBe('APPROVED');

    // Approved expense cannot be overwritten
    const overwriteAttempt = await request(app)
      .post(`/api/v1/expenses/${expenseId}/review`)
      .set('Authorization', `Bearer ${financeAuth.token}`)
      .send({ decision: 'REJECTED', rejectionReason: 'Changed mind' });
    expect(overwriteAttempt.status).toBe(409);

    // Finance officer self-approval blocked
    const selfExp = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${financeAuth.token}`)
      .send({
        branchId: String(fixtures.branchA1._id),
        category: 'OTHER',
        amount: 50,
        expenseDate: new Date().toISOString(),
        description: 'Self expense test',
      });
    expect(selfExp.status).toBe(201);
    const selfApprove = await request(app)
      .post(`/api/v1/expenses/${selfExp.body.data._id}/review`)
      .set('Authorization', `Bearer ${financeAuth.token}`)
      .send({ decision: 'APPROVED' });
    expect(selfApprove.status).toBe(403);

    // 7. Maintenance workflow locks & releases vehicle
    const maintCreate = await request(app)
      .post('/api/v1/maintenance')
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .send({
        vehicleId: truckId,
        maintenanceType: 'PREVENTIVE',
        title: 'Post-trip oil service',
        scheduledDate: new Date().toISOString(),
        startImmediately: true,
      });
    expect(maintCreate.status).toBe(201);
    const maintId = maintCreate.body.data._id;

    const vehWhileMaint = await request(app)
      .get(`/api/v1/vehicles/${truckId}`)
      .set('Authorization', `Bearer ${fleetAuth.token}`);
    expect(vehWhileMaint.body.data.status).toBe('MAINTENANCE');

    const maintDone = await request(app)
      .post(`/api/v1/maintenance/${maintId}/complete`)
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .send({
        odometerAtService: 10450,
        cost: 270,
        repairNotes: 'Oil and filter replaced',
      });
    expect(maintDone.status).toBe(200);

    const vehAfterMaint = await request(app)
      .get(`/api/v1/vehicles/${truckId}`)
      .set('Authorization', `Bearer ${fleetAuth.token}`);
    expect(vehAfterMaint.body.data.status).toBe('AVAILABLE');

    // 8. Document upload magic-byte check & authorized download
    const fakePdf = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .field('category', 'VEHICLE_REGISTRATION')
      .field('title', 'Malicious File')
      .field('relatedEntityType', 'Vehicle')
      .field('relatedEntityId', truckId)
      .attach('file', Buffer.from('<script>alert(1)</script>'), 'malicious.pdf');
    expect(fakePdf.status).toBe(400);

    const validPdf = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${fleetAuth.token}`)
      .field('category', 'VEHICLE_REGISTRATION')
      .field('title', 'Truck Registration')
      .field('relatedEntityType', 'Vehicle')
      .field('relatedEntityId', truckId)
      .attach('file', Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'), 'reg.pdf');
    expect(validPdf.status).toBe(201);

    const docDownload = await request(app)
      .get(`/api/v1/documents/${validPdf.body.data._id}/download`)
      .set('Authorization', `Bearer ${fleetAuth.token}`);
    expect(docDownload.status).toBe(200);

    // 9. Analytics reflects real stored data:
    // Completed distance = 450 km, Fuel = 152 (80+72), Maintenance = 270, Approved Expense = 28 -> Total = 450 -> Cost/km = 1.00!
    const analyticsRes = await request(app)
      .get('/api/v1/analytics/overview')
      .set('Authorization', `Bearer ${fleetAuth.token}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.trips.completedTrips).toBe(1);
    expect(analyticsRes.body.data.trips.totalDistanceKm).toBe(450);
    expect(analyticsRes.body.data.fuel.efficiencyKmPerLitre).toBe(10);
    expect(analyticsRes.body.data.financials.totalQualifyingOperationalCost).toBe(450);
    expect(analyticsRes.body.data.financials.costPerKilometer).toBe(1);

    // Verify audit logs recorded the actions
    const auditRes = await request(app)
      .get('/api/v1/audit-logs?limit=50')
      .set('Authorization', `Bearer ${fleetAuth.token}`);
    expect(auditRes.status).toBe(200);
    const actions = auditRes.body.data.map((a) => a.action);
    expect(actions).toContain('ASSIGNMENT_CREATED');
    expect(actions).toContain('TRIP_COMPLETED');
    expect(actions).toContain('EXPENSE_APPROVED');
    expect(actions).toContain('DOCUMENT_ACCESSED');
  });
});
