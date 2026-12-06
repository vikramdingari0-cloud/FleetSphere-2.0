import crypto from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../src/database/connection.js';
import { createApp } from '../src/app.js';
import { Organization } from '../src/modules/organizations/organization.model.js';
import { Branch } from '../src/modules/branches/branch.model.js';
import { User } from '../src/modules/users/user.model.js';
import { ROLES } from '@fleetsphere/shared/constants';

const uniqueDbSuffix = `${process.pid}_${crypto.randomBytes(4).toString('hex')}`;
export const TEST_DB_URI =
  process.env.TEST_MONGODB_URI || `mongodb://127.0.0.1:27017/fleetsphere_test_${uniqueDbSuffix}`;

export async function initTestApp() {
  process.env.NODE_ENV = 'test';
  await connectDatabase(TEST_DB_URI);
  await mongoose.connection.db.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  return createApp();
}

export async function resetTestDatabase() {
  if (mongoose.connection.readyState === 1) {
    const collections = await mongoose.connection.db.collections();
    await Promise.all(collections.map((c) => c.deleteMany({})));
  }
}

export async function closeTestDatabase() {
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.dropDatabase();
  }
  await disconnectDatabase();
}

export async function seedTwoTenants() {
  const passwordHash = await bcrypt.hash('TestPass@123', 10);

  const superAdmin = await User.create({
    firstName: 'Platform',
    lastName: 'Admin',
    email: 'super@fleetsphere.test',
    passwordHash,
    role: ROLES.SUPER_ADMIN,
    isActive: true,
  });

  const [orgA, orgB] = await Organization.create([
    { name: 'Alpha Fleet Corp', code: 'ALPHA', contactEmail: 'alpha@test.io', createdBy: superAdmin._id },
    { name: 'Beta Transport Ltd', code: 'BETA', contactEmail: 'beta@test.io', createdBy: superAdmin._id },
  ]);

  const [branchA1, branchA2, branchB1] = await Branch.create([
    { organizationId: orgA._id, name: 'Alpha North', code: 'ALN', city: 'Seattle' },
    { organizationId: orgA._id, name: 'Alpha South', code: 'ALS', city: 'Portland' },
    { organizationId: orgB._id, name: 'Beta East', code: 'BEE', city: 'Boston' },
  ]);

  const [fleetA, branchMgrA1, branchMgrA2, financeA, fleetB] = await User.create([
    {
      organizationId: orgA._id,
      firstName: 'Fleet',
      lastName: 'Alpha',
      email: 'fleet.a@test.io',
      passwordHash,
      role: ROLES.FLEET_MANAGER,
      isActive: true,
    },
    {
      organizationId: orgA._id,
      branchId: branchA1._id,
      firstName: 'Branch1',
      lastName: 'Alpha',
      email: 'bm.a1@test.io',
      passwordHash,
      role: ROLES.BRANCH_MANAGER,
      isActive: true,
    },
    {
      organizationId: orgA._id,
      branchId: branchA2._id,
      firstName: 'Branch2',
      lastName: 'Alpha',
      email: 'bm.a2@test.io',
      passwordHash,
      role: ROLES.BRANCH_MANAGER,
      isActive: true,
    },
    {
      organizationId: orgA._id,
      firstName: 'Finance',
      lastName: 'Alpha',
      email: 'finance.a@test.io',
      passwordHash,
      role: ROLES.FINANCE_OFFICER,
      isActive: true,
    },
    {
      organizationId: orgB._id,
      firstName: 'Fleet',
      lastName: 'Beta',
      email: 'fleet.b@test.io',
      passwordHash,
      role: ROLES.FLEET_MANAGER,
      isActive: true,
    },
  ]);

  return {
    superAdmin,
    orgA,
    orgB,
    branchA1,
    branchA2,
    branchB1,
    fleetA,
    branchMgrA1,
    branchMgrA2,
    financeA,
    fleetB,
  };
}
