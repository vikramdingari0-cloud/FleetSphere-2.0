import bcrypt from 'bcryptjs';
import env from '../config/env.js';
import { connectDatabase, disconnectDatabase } from './connection.js';
import { Organization } from '../modules/organizations/organization.model.js';
import { Branch } from '../modules/branches/branch.model.js';
import { User } from '../modules/users/user.model.js';
import { Vehicle } from '../modules/vehicles/vehicle.model.js';
import { Driver } from '../modules/drivers/driver.model.js';
import { Assignment } from '../modules/assignments/assignment.model.js';
import { Trip } from '../modules/trips/trip.model.js';
import { TripEvent } from '../modules/trips/tripEvent.model.js';
import { FuelRecord } from '../modules/fuel/fuel.model.js';
import { MaintenanceRecord } from '../modules/maintenance/maintenance.model.js';
import { Expense } from '../modules/expenses/expense.model.js';
import { Incident } from '../modules/incidents/incident.model.js';
import { Notification } from '../modules/notifications/notification.model.js';
import {
  ASSIGNMENT_STATUS,
  EMPLOYMENT_STATUS,
  EXPENSE_STATUS,
  INCIDENT_STATUS,
  MAINTENANCE_STATUS,
  ROLES,
  TRIP_STATUS,
  VEHICLE_STATUS,
} from '@fleetsphere/shared/constants';
import logger from '../utils/logger.js';

export async function runSeed({ forceReset = false } = {}) {
  const existingAdmin = await User.findOne({ email: 'admin@fleetsphere.io' });
  if (existingAdmin && !forceReset) {
    logger.info('Database already seeded; skipping seed');
    return;
  }

  if (forceReset) {
    const mongoose = (await import('mongoose')).default;
    await mongoose.connection.db.dropDatabase();
    await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  }

  const passwordHash = await bcrypt.hash('FleetSphere@2026', 12);

  const superAdmin = await User.create({
    firstName: 'Elena',
    lastName: 'Vance',
    email: 'admin@fleetsphere.io',
    phone: '+1-415-555-0100',
    passwordHash,
    role: ROLES.SUPER_ADMIN,
    permissions: ['platform:all'],
    isActive: true,
  });

  const org = await Organization.create({
    name: 'Apex Precision Logistics',
    code: 'APEX',
    industry: 'Executive Mobility & Freight',
    contactEmail: 'ops@apexlogistics.io',
    contactPhone: '+1-415-555-0190',
    address: '500 Howard Street, San Francisco, CA',
    timezone: 'America/Los_Angeles',
    currency: 'USD',
    createdBy: superAdmin._id,
  });

  const [sfBranch, laBranch] = await Branch.create([
    {
      organizationId: org._id,
      name: 'San Francisco Hub',
      code: 'SFO-01',
      address: '880 Harrison St',
      city: 'San Francisco',
      state: 'CA',
      country: 'USA',
      coordinates: { lat: 37.7799, lng: -122.4014 },
      phone: '+1-415-555-0111',
      email: 'sfo@apexlogistics.io',
    },
    {
      organizationId: org._id,
      name: 'Los Angeles Depot',
      code: 'LAX-02',
      address: '1250 E Olympic Blvd',
      city: 'Los Angeles',
      state: 'CA',
      country: 'USA',
      coordinates: { lat: 34.0342, lng: -118.2417 },
      phone: '+1-213-555-0122',
      email: 'lax@apexlogistics.io',
    },
  ]);

  const [fleetMgr, branchMgr, financeOfficer, driverUser1, driverUser2] = await User.create([
    {
      organizationId: org._id,
      firstName: 'Marcus',
      lastName: 'Sterling',
      email: 'fleet@apexlogistics.io',
      phone: '+1-415-555-0101',
      passwordHash,
      role: ROLES.FLEET_MANAGER,
      isActive: true,
    },
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      firstName: 'Claire',
      lastName: 'Moreau',
      email: 'branch.sfo@apexlogistics.io',
      phone: '+1-415-555-0102',
      passwordHash,
      role: ROLES.BRANCH_MANAGER,
      isActive: true,
    },
    {
      organizationId: org._id,
      firstName: 'Julian',
      lastName: 'Mercer',
      email: 'finance@apexlogistics.io',
      phone: '+1-415-555-0103',
      passwordHash,
      role: ROLES.FINANCE_OFFICER,
      isActive: true,
    },
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      firstName: 'Devon',
      lastName: 'Brooks',
      email: 'driver.devon@apexlogistics.io',
      phone: '+1-415-555-0104',
      passwordHash,
      role: ROLES.DRIVER,
      isActive: true,
    },
    {
      organizationId: org._id,
      branchId: laBranch._id,
      firstName: 'Nadia',
      lastName: 'Kowalski',
      email: 'driver.nadia@apexlogistics.io',
      phone: '+1-213-555-0105',
      passwordHash,
      role: ROLES.DRIVER,
      isActive: true,
    },
  ]);

  const futureDate = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const pastDate = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const [driver1, driver2] = await Driver.create([
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      userId: driverUser1._id,
      employeeCode: 'DRV-101',
      firstName: 'Devon',
      lastName: 'Brooks',
      email: 'driver.devon@apexlogistics.io',
      phone: '+1-415-555-0104',
      licenseNumber: 'CA-DL-882910',
      licenseClasses: ['LIGHT', 'MEDIUM', 'HEAVY'],
      licenseExpiry: futureDate(420),
      employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
      emergencyContact: { name: 'Hannah Brooks', relationship: 'Spouse', phone: '+1-415-555-0199' },
      createdBy: fleetMgr._id,
    },
    {
      organizationId: org._id,
      branchId: laBranch._id,
      userId: driverUser2._id,
      employeeCode: 'DRV-102',
      firstName: 'Nadia',
      lastName: 'Kowalski',
      email: 'driver.nadia@apexlogistics.io',
      phone: '+1-213-555-0105',
      licenseNumber: 'CA-DL-774120',
      licenseClasses: ['LIGHT', 'MEDIUM', 'PASSENGER'],
      licenseExpiry: futureDate(280),
      employmentStatus: EMPLOYMENT_STATUS.ACTIVE,
      emergencyContact: { name: 'Victor Kowalski', relationship: 'Brother', phone: '+1-213-555-0188' },
      createdBy: fleetMgr._id,
    },
  ]);

  driverUser1.driverId = driver1._id;
  driverUser2.driverId = driver2._id;
  await Promise.all([driverUser1.save(), driverUser2.save()]);

  const [veh1, , veh3] = await Vehicle.create([
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      registrationNumber: 'CA-APEX-01',
      vin: '1FTBW2CM5KKA10001',
      make: 'Mercedes-Benz',
      model: 'Sprinter 3500XD',
      year: 2025,
      vehicleType: 'VAN',
      fuelType: 'DIESEL',
      capacityKg: 2400,
      passengerCapacity: 3,
      currentOdometer: 24800,
      insuranceProvider: 'Chubb Commercial',
      insurancePolicyNumber: 'CHB-99102',
      insuranceExpiry: futureDate(210),
      registrationExpiry: futureDate(180),
      nextServiceOdometer: 30000,
      nextServiceDate: futureDate(45),
      status: VEHICLE_STATUS.ON_TRIP,
      lastKnownLocation: { lat: 37.7749, lng: -122.4194, recordedAt: new Date(), source: 'TRIP_START' },
      createdBy: fleetMgr._id,
    },
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      registrationNumber: 'CA-APEX-02',
      vin: '5YJ3E1EA1RF200002',
      make: 'Rivian',
      model: 'EDV 700',
      year: 2025,
      vehicleType: 'EV_VAN',
      fuelType: 'ELECTRIC',
      capacityKg: 1900,
      passengerCapacity: 2,
      currentOdometer: 12450,
      insuranceProvider: 'Chubb Commercial',
      insurancePolicyNumber: 'CHB-99103',
      insuranceExpiry: futureDate(240),
      registrationExpiry: futureDate(190),
      nextServiceOdometer: 20000,
      nextServiceDate: futureDate(60),
      status: VEHICLE_STATUS.AVAILABLE,
      lastKnownLocation: { lat: 37.7852, lng: -122.3988, recordedAt: pastDate(1), source: 'BRANCH_DEPOT' },
      createdBy: fleetMgr._id,
    },
    {
      organizationId: org._id,
      branchId: laBranch._id,
      registrationNumber: 'CA-APEX-03',
      vin: '1FUJGLDR5CSB30003',
      make: 'Volvo',
      model: 'VNL 860',
      year: 2024,
      vehicleType: 'SEMI_TRUCK',
      fuelType: 'DIESEL',
      capacityKg: 18000,
      passengerCapacity: 2,
      currentOdometer: 68200,
      insuranceProvider: 'Zurich Fleet',
      insurancePolicyNumber: 'ZUR-44810',
      insuranceExpiry: futureDate(120),
      registrationExpiry: futureDate(90),
      nextServiceOdometer: 70000,
      nextServiceDate: futureDate(10),
      status: VEHICLE_STATUS.MAINTENANCE,
      lastKnownLocation: { lat: 34.0342, lng: -118.2417, recordedAt: pastDate(2), source: 'BRANCH_DEPOT' },
      createdBy: fleetMgr._id,
    },
    {
      organizationId: org._id,
      branchId: laBranch._id,
      registrationNumber: 'CA-APEX-04',
      vin: '1GNSKCKD8RR400004',
      make: 'Cadillac',
      model: 'Escalade ESV',
      year: 2025,
      vehicleType: 'SUV',
      fuelType: 'HYBRID',
      capacityKg: 650,
      passengerCapacity: 7,
      currentOdometer: 15900,
      insuranceProvider: 'Zurich Fleet',
      insurancePolicyNumber: 'ZUR-44811',
      insuranceExpiry: futureDate(300),
      registrationExpiry: futureDate(290),
      nextServiceOdometer: 22000,
      nextServiceDate: futureDate(75),
      status: VEHICLE_STATUS.AVAILABLE,
      lastKnownLocation: { lat: 34.0522, lng: -118.2437, recordedAt: pastDate(1), source: 'BRANCH_DEPOT' },
      createdBy: fleetMgr._id,
    },
  ]);

  const [completedAssign, activeAssign] = await Assignment.create([
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      vehicleId: veh1._id,
      driverId: driver1._id,
      startTime: pastDate(6),
      endTime: pastDate(5),
      purpose: 'Bay Area Priority Cold-Chain Delivery',
      status: ASSIGNMENT_STATUS.COMPLETED,
      createdBy: branchMgr._id,
    },
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      vehicleId: veh1._id,
      driverId: driver1._id,
      startTime: new Date(Date.now() - 2 * 3_600_000),
      endTime: new Date(Date.now() + 6 * 3_600_000),
      purpose: 'Silicon Valley Executive Freight Corridor',
      status: ASSIGNMENT_STATUS.ACTIVE,
      createdBy: branchMgr._id,
    },
  ]);

  const [completedTrip, activeTrip] = await Trip.create([
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      tripReference: 'TRP-20261201-A101',
      assignmentId: completedAssign._id,
      vehicleId: veh1._id,
      driverId: driver1._id,
      origin: { address: '880 Harrison St, San Francisco, CA', lat: 37.7799, lng: -122.4014 },
      destination: { address: '425 1st St, San Jose, CA', lat: 37.3382, lng: -121.8863 },
      plannedDistanceKm: 78,
      actualDistanceKm: 82,
      plannedStartAt: pastDate(6),
      actualStartAt: pastDate(6),
      plannedCompletionAt: new Date(pastDate(6).getTime() + 3 * 3_600_000),
      actualCompletionAt: new Date(pastDate(6).getTime() + 2.5 * 3_600_000),
      startOdometer: 24300,
      endOdometer: 24382,
      status: TRIP_STATUS.COMPLETED,
      completionNotes: 'Delivered intact ahead of schedule.',
      createdBy: branchMgr._id,
    },
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      tripReference: 'TRP-20261206-B204',
      assignmentId: activeAssign._id,
      vehicleId: veh1._id,
      driverId: driver1._id,
      origin: { address: '880 Harrison St, San Francisco, CA', lat: 37.7799, lng: -122.4014 },
      destination: { address: '3500 Deer Creek Rd, Palo Alto, CA', lat: 37.402, lng: -122.1489 },
      plannedDistanceKm: 56,
      plannedStartAt: new Date(Date.now() - 2 * 3_600_000),
      actualStartAt: new Date(Date.now() - 90 * 60_000),
      plannedCompletionAt: new Date(Date.now() + 2 * 3_600_000),
      startOdometer: 24800,
      status: TRIP_STATUS.IN_PROGRESS,
      notes: 'Temperature-monitored cargo.',
      createdBy: branchMgr._id,
    },
  ]);

  completedAssign.tripId = completedTrip._id;
  activeAssign.tripId = activeTrip._id;
  await Promise.all([completedAssign.save(), activeAssign.save()]);

  await TripEvent.create([
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      tripId: activeTrip._id,
      eventType: 'TRIP_STARTED',
      actorId: driverUser1._id,
      odometer: 24800,
      location: activeTrip.origin,
      notes: 'Departed San Francisco Hub',
    },
  ]);

  await FuelRecord.create([
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      vehicleId: veh1._id,
      driverId: driver1._id,
      fuelType: 'DIESEL',
      quantityLitres: 52,
      cost: 78.5,
      fueledAt: pastDate(7),
      odometer: 24300,
      stationName: 'Chevron Embarcadero',
      submittedBy: driverUser1._id,
    },
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      vehicleId: veh1._id,
      driverId: driver1._id,
      fuelType: 'DIESEL',
      quantityLitres: 48,
      cost: 74.4,
      fueledAt: pastDate(2),
      odometer: 24800,
      stationName: 'Shell Palo Alto',
      submittedBy: driverUser1._id,
    },
  ]);

  await MaintenanceRecord.create([
    {
      organizationId: org._id,
      branchId: laBranch._id,
      vehicleId: veh3._id,
      maintenanceType: 'PREVENTIVE',
      title: '68,000 km Drivetrain & Brake Inspection',
      description: 'Full air-brake calibration, fluid flush, and axle inspection.',
      scheduledDate: pastDate(1),
      startedAt: pastDate(1),
      odometerAtService: 68200,
      nextDueOdometer: 78000,
      cost: 1240,
      vendorName: 'Pacific Heavy Fleet Service',
      status: MAINTENANCE_STATUS.IN_PROGRESS,
      createdBy: fleetMgr._id,
    },
  ]);

  await Expense.create([
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      category: 'TOLLS',
      amount: 42.0,
      expenseDate: pastDate(6),
      description: 'Bay Area Express Lane & Bridge Tolls',
      vehicleId: veh1._id,
      driverId: driver1._id,
      tripId: completedTrip._id,
      status: EXPENSE_STATUS.APPROVED,
      submittedBy: driverUser1._id,
      reviewedBy: financeOfficer._id,
      reviewedAt: pastDate(5),
      reviewComments: 'Verified against trip reference TRP-20261201-A101.',
    },
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      category: 'DRIVER_ALLOWANCES',
      amount: 135.0,
      expenseDate: pastDate(1),
      description: 'Overnight corridor per diem allowance',
      vehicleId: veh1._id,
      driverId: driver1._id,
      tripId: activeTrip._id,
      status: EXPENSE_STATUS.SUBMITTED,
      submittedBy: driverUser1._id,
    },
  ]);

  await Incident.create([
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      vehicleId: veh1._id,
      driverId: driver1._id,
      tripId: completedTrip._id,
      category: 'WEATHER',
      severity: 'LOW',
      title: 'Coastal Fog Delay on US-101',
      description: 'Reduced visibility near Millbrae required 15-minute speed reduction.',
      occurredAt: pastDate(6),
      location: { address: 'US-101 Southbound, Millbrae, CA', lat: 37.6008, lng: -122.3867 },
      status: INCIDENT_STATUS.RESOLVED,
      resolutionNotes: 'Driver arrived safely without cargo impact.',
      resolvedAt: pastDate(5),
      reportedBy: driverUser1._id,
    },
  ]);

  await Notification.create([
    {
      organizationId: org._id,
      branchId: sfBranch._id,
      userId: driverUser1._id,
      type: 'ASSIGNMENT_CREATED',
      title: 'Active Corridor Assignment',
      message: 'You are assigned to CA-APEX-01 for Silicon Valley Executive Freight Corridor.',
      resourceType: 'Assignment',
      resourceId: activeAssign._id,
    },
    {
      organizationId: org._id,
      branchId: laBranch._id,
      userId: fleetMgr._id,
      type: 'MAINTENANCE_REMINDER',
      title: 'Vehicle In Service Bay',
      message: 'CA-APEX-03 (Volvo VNL 860) is currently undergoing 68,000 km drivetrain inspection.',
      resourceType: 'Vehicle',
      resourceId: veh3._id,
    },
  ]);

  logger.info('FleetSphere 2.0 seed data initialized successfully');
}

if (process.argv[1]?.endsWith('seed.js')) {
  connectDatabase(env.MONGODB_URI)
    .then(() => runSeed({ forceReset: process.argv.includes('--reset') }))
    .then(() => disconnectDatabase())
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error({ err }, 'Seed failed');
      process.exit(1);
    });
}
