import {
  EXPENSE_STATUS,
  ROLES,
  TRIP_STATUS,
  VEHICLE_STATUS,
} from '@fleetsphere/shared/constants';
import { Vehicle } from '../vehicles/vehicle.model.js';
import { Trip } from '../trips/trip.model.js';
import { FuelRecord } from '../fuel/fuel.model.js';
import { MaintenanceRecord } from '../maintenance/maintenance.model.js';
import { Expense } from '../expenses/expense.model.js';
import { Incident } from '../incidents/incident.model.js';
import { Branch } from '../branches/branch.model.js';
import { Driver } from '../drivers/driver.model.js';
import { buildScopeFilter, toObjectId } from '../../utils/scope.js';

function resolvePeriod(query = {}) {
  const to = query.to ? new Date(query.to) : new Date();
  const from = query.from
    ? new Date(query.from)
    : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  const periodHours = Math.max(1, (to.getTime() - from.getTime()) / 3_600_000);
  return { from, to, periodHours };
}

export async function getOverviewAnalytics(user, query = {}) {
  const scopeFilter = buildScopeFilter(user, query);
  if (user.role === ROLES.DRIVER && user.driverId) {
    scopeFilter.driverId = toObjectId(user.driverId, 'driverId');
  }

  const { from, to, periodHours } = resolvePeriod(query);

  const vehicleScope = { ...scopeFilter };
  delete vehicleScope.driverId;

  const [
    vehicleStatusAgg,
    tripAgg,
    fuelAgg,
    fuelChronoRecords,
    maintenanceAgg,
    expenseAgg,
    incidentAgg,
    monthlyExpenseAgg,
    monthlyFuelAgg,
    monthlyMaintAgg,
    driverActivityAgg,
    branchPerfAgg,
  ] = await Promise.all([
    Vehicle.aggregate([
      { $match: vehicleScope },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Trip.aggregate([
      {
        $match: {
          ...scopeFilter,
          $or: [
            { plannedStartAt: { $gte: from, $lte: to } },
            { actualStartAt: { $gte: from, $lte: to } },
            { status: TRIP_STATUS.IN_PROGRESS },
          ],
        },
      },
      {
        $project: {
          status: 1,
          actualDistanceKm: { $ifNull: ['$actualDistanceKm', 0] },
          plannedCompletionAt: 1,
          actualCompletionAt: 1,
          actualStartAt: 1,
          isDelayed: {
            $cond: [
              {
                $and: [
                  { $eq: ['$status', TRIP_STATUS.COMPLETED] },
                  { $ne: ['$actualCompletionAt', null] },
                  { $gt: ['$actualCompletionAt', '$plannedCompletionAt'] },
                ],
              },
              1,
              0,
            ],
          },
          operationalHours: {
            $cond: [
              {
                $and: [
                  { $ne: ['$actualStartAt', null] },
                  { $ne: ['$actualCompletionAt', null] },
                ],
              },
              {
                $divide: [{ $subtract: ['$actualCompletionAt', '$actualStartAt'] }, 3_600_000],
              },
              0,
            ],
          },
        },
      },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalDistanceKm: { $sum: '$actualDistanceKm' },
          delayedCount: { $sum: '$isDelayed' },
          operationalHours: { $sum: '$operationalHours' },
        },
      },
    ]),
    FuelRecord.aggregate([
      { $match: { ...scopeFilter, fueledAt: { $gte: from, $lte: to } } },
      {
        $group: {
          _id: null,
          totalCost: { $sum: '$cost' },
          totalLitres: { $sum: '$quantityLitres' },
          count: { $sum: 1 },
        },
      },
    ]),
    FuelRecord.find({ ...scopeFilter, fueledAt: { $gte: from, $lte: to } })
      .select('vehicleId odometer quantityLitres fueledAt')
      .sort({ vehicleId: 1, fueledAt: 1, odometer: 1 })
      .lean(),
    MaintenanceRecord.aggregate([
      {
        $match: {
          ...vehicleScope,
          scheduledDate: { $gte: from, $lte: to },
        },
      },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalCost: { $sum: '$cost' },
          totalDowntimeHours: { $sum: '$downtimeHours' },
        },
      },
    ]),
    Expense.aggregate([
      { $match: { ...scopeFilter, expenseDate: { $gte: from, $lte: to } } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' },
        },
      },
    ]),
    Incident.aggregate([
      { $match: { ...scopeFilter, occurredAt: { $gte: from, $lte: to } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Expense.aggregate([
      {
        $match: {
          ...scopeFilter,
          status: EXPENSE_STATUS.APPROVED,
          expenseDate: { $gte: new Date(to.getFullYear(), to.getMonth() - 5, 1), $lte: to },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$expenseDate' } },
          amount: { $sum: '$amount' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    FuelRecord.aggregate([
      {
        $match: {
          ...scopeFilter,
          fueledAt: { $gte: new Date(to.getFullYear(), to.getMonth() - 5, 1), $lte: to },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$fueledAt' } },
          amount: { $sum: '$cost' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    MaintenanceRecord.aggregate([
      {
        $match: {
          ...vehicleScope,
          scheduledDate: { $gte: new Date(to.getFullYear(), to.getMonth() - 5, 1), $lte: to },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$scheduledDate' } },
          amount: { $sum: '$cost' },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Trip.aggregate([
      {
        $match: {
          ...scopeFilter,
          status: TRIP_STATUS.COMPLETED,
          actualCompletionAt: { $gte: from, $lte: to },
        },
      },
      {
        $group: {
          _id: '$driverId',
          completedTrips: { $sum: 1 },
          totalDistanceKm: { $sum: { $ifNull: ['$actualDistanceKm', 0] } },
        },
      },
      { $sort: { totalDistanceKm: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'drivers',
          localField: '_id',
          foreignField: '_id',
          as: 'driver',
        },
      },
      { $unwind: { path: '$driver', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          driverId: '$_id',
          name: { $concat: [{ $ifNull: ['$driver.firstName', 'Unknown'] }, ' ', { $ifNull: ['$driver.lastName', ''] }] },
          employeeCode: '$driver.employeeCode',
          completedTrips: 1,
          totalDistanceKm: { $round: ['$totalDistanceKm', 2] },
        },
      },
    ]),
    Branch.aggregate([
      {
        $match: scopeFilter.organizationId
          ? { organizationId: scopeFilter.organizationId, ...(scopeFilter.branchId ? { _id: scopeFilter.branchId } : {}) }
          : {},
      },
      {
        $lookup: {
          from: 'vehicles',
          localField: '_id',
          foreignField: 'branchId',
          as: 'vehicles',
        },
      },
      {
        $lookup: {
          from: 'trips',
          let: { bId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$branchId', '$$bId'] },
                status: TRIP_STATUS.COMPLETED,
                actualCompletionAt: { $gte: from, $lte: to },
              },
            },
          ],
          as: 'completedTrips',
        },
      },
      {
        $lookup: {
          from: 'expenses',
          let: { bId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$branchId', '$$bId'] },
                status: EXPENSE_STATUS.APPROVED,
                expenseDate: { $gte: from, $lte: to },
              },
            },
          ],
          as: 'approvedExpenses',
        },
      },
      {
        $project: {
          branchId: '$_id',
          name: 1,
          code: 1,
          city: 1,
          vehicleCount: { $size: '$vehicles' },
          completedTrips: { $size: '$completedTrips' },
          totalDistanceKm: { $round: [{ $sum: '$completedTrips.actualDistanceKm' }, 2] },
          approvedExpenditure: { $round: [{ $sum: '$approvedExpenses.amount' }, 2] },
        },
      },
      { $sort: { completedTrips: -1 } },
    ]),
  ]);

  // Vehicle counts & availability
  const vehicleCounts = Object.values(VEHICLE_STATUS).reduce((acc, s) => ({ ...acc, [s]: 0 }), {});
  let totalVehicles = 0;
  for (const row of vehicleStatusAgg) {
    vehicleCounts[row._id] = row.count;
    totalVehicles += row.count;
  }
  const eligibleVehicles = Math.max(0, totalVehicles - vehicleCounts.RETIRED - vehicleCounts.INACTIVE);
  const availablePool = vehicleCounts.AVAILABLE + vehicleCounts.ASSIGNED + vehicleCounts.ON_TRIP;
  const vehicleAvailabilityRate = eligibleVehicles > 0
    ? Math.round((availablePool / eligibleVehicles) * 10000) / 100
    : null;

  // Trip counts & completion
  const tripSummary = {
    PLANNED: 0,
    SCHEDULED: 0,
    IN_PROGRESS: 0,
    COMPLETED: 0,
    CANCELLED: 0,
    totalDistanceKm: 0,
    delayedTrips: 0,
    operationalHours: 0,
  };
  for (const row of tripAgg) {
    tripSummary[row._id] = row.count;
    if (row._id === TRIP_STATUS.COMPLETED) {
      tripSummary.totalDistanceKm += row.totalDistanceKm || 0;
      tripSummary.delayedTrips += row.delayedCount || 0;
    }
    tripSummary.operationalHours += row.operationalHours || 0;
  }
  const totalDueTrips =
    tripSummary.SCHEDULED + tripSummary.IN_PROGRESS + tripSummary.COMPLETED + tripSummary.CANCELLED;
  const tripCompletionRate = totalDueTrips > 0
    ? Math.round((tripSummary.COMPLETED / totalDueTrips) * 10000) / 100
    : null;

  // Fleet utilization = operational trip hours / (eligibleVehicles * periodHours)
  const totalEligibleVehicleHours = eligibleVehicles * periodHours;
  const fleetUtilizationRate =
    totalEligibleVehicleHours > 0
      ? Math.min(100, Math.round((tripSummary.operationalHours / totalEligibleVehicleHours) * 10000) / 100)
      : null;

  // Fuel metrics & true fuel efficiency
  const fuelTotals = fuelAgg[0] || { totalCost: 0, totalLitres: 0, count: 0 };
  let validFuelDistance = 0;
  let validFuelConsumed = 0;
  for (let i = 1; i < fuelChronoRecords.length; i += 1) {
    const prev = fuelChronoRecords[i - 1];
    const curr = fuelChronoRecords[i];
    if (String(prev.vehicleId) === String(curr.vehicleId)) {
      const dist = curr.odometer - prev.odometer;
      if (dist > 0 && curr.quantityLitres > 0) {
        validFuelDistance += dist;
        validFuelConsumed += curr.quantityLitres;
      }
    }
  }
  const fuelEfficiencyKmPerLitre =
    validFuelDistance > 0 && validFuelConsumed > 0
      ? Math.round((validFuelDistance / validFuelConsumed) * 100) / 100
      : null;

  // Maintenance expenditure & downtime
  let maintenanceExpenditure = 0;
  let vehicleDowntimeHours = 0;
  let activeMaintenanceCount = 0;
  for (const row of maintenanceAgg) {
    maintenanceExpenditure += row.totalCost || 0;
    vehicleDowntimeHours += row.totalDowntimeHours || 0;
    if (row._id === 'IN_PROGRESS' || row._id === 'SCHEDULED') {
      activeMaintenanceCount += row.count;
    }
  }

  // Expenses breakdown
  const expenseSummary = { SUBMITTED: 0, UNDER_REVIEW: 0, APPROVED: 0, REJECTED: 0, pendingCount: 0 };
  for (const row of expenseAgg) {
    expenseSummary[row._id] = Math.round((row.totalAmount || 0) * 100) / 100;
    if (row._id === EXPENSE_STATUS.SUBMITTED || row._id === EXPENSE_STATUS.UNDER_REVIEW) {
      expenseSummary.pendingCount += row.count;
    }
  }

  // Qualifying operating expenses for cost per km: Approved Expenses + Fuel Cost + Maintenance Cost
  const totalQualifyingCost =
    expenseSummary.APPROVED + (fuelTotals.totalCost || 0) + maintenanceExpenditure;
  const costPerKilometer =
    tripSummary.totalDistanceKm > 0
      ? Math.round((totalQualifyingCost / tripSummary.totalDistanceKm) * 100) / 100
      : null;

  // Monthly expenditure series
  const monthMap = new Map();
  for (let m = 5; m >= 0; m -= 1) {
    const d = new Date(to.getFullYear(), to.getMonth() - m, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthMap.set(key, { month: key, expenses: 0, fuel: 0, maintenance: 0, total: 0 });
  }
  for (const r of monthlyExpenseAgg) {
    if (monthMap.has(r._id)) monthMap.get(r._id).expenses = Math.round(r.amount * 100) / 100;
  }
  for (const r of monthlyFuelAgg) {
    if (monthMap.has(r._id)) monthMap.get(r._id).fuel = Math.round(r.amount * 100) / 100;
  }
  for (const r of monthlyMaintAgg) {
    if (monthMap.has(r._id)) monthMap.get(r._id).maintenance = Math.round(r.amount * 100) / 100;
  }
  const monthlyOperationalExpenditure = [...monthMap.values()].map((item) => ({
    ...item,
    total: Math.round((item.expenses + item.fuel + item.maintenance) * 100) / 100,
  }));

  const incidentCounts = { REPORTED: 0, UNDER_INVESTIGATION: 0, RESOLVED: 0, CLOSED: 0 };
  for (const row of incidentAgg) {
    incidentCounts[row._id] = row.count;
  }

  return {
    period: { from: from.toISOString(), to: to.toISOString() },
    vehicles: {
      total: totalVehicles,
      eligible: eligibleVehicles,
      byStatus: vehicleCounts,
      availabilityRatePct: vehicleAvailabilityRate,
      utilizationRatePct: fleetUtilizationRate,
      downtimeHours: Math.round(vehicleDowntimeHours * 100) / 100,
    },
    trips: {
      activeTrips: tripSummary.IN_PROGRESS,
      scheduledTrips: tripSummary.SCHEDULED,
      plannedTrips: tripSummary.PLANNED,
      completedTrips: tripSummary.COMPLETED,
      cancelledTrips: tripSummary.CANCELLED,
      delayedTrips: tripSummary.delayedTrips,
      completionRatePct: tripCompletionRate,
      totalDistanceKm: Math.round(tripSummary.totalDistanceKm * 100) / 100,
    },
    fuel: {
      totalExpenditure: Math.round((fuelTotals.totalCost || 0) * 100) / 100,
      totalLitres: Math.round((fuelTotals.totalLitres || 0) * 100) / 100,
      refillCount: fuelTotals.count || 0,
      efficiencyKmPerLitre: fuelEfficiencyKmPerLitre,
    },
    maintenance: {
      totalExpenditure: Math.round(maintenanceExpenditure * 100) / 100,
      activeOrScheduledCount: activeMaintenanceCount,
      downtimeHours: Math.round(vehicleDowntimeHours * 100) / 100,
    },
    expenses: expenseSummary,
    financials: {
      totalQualifyingOperationalCost: Math.round(totalQualifyingCost * 100) / 100,
      costPerKilometer,
    },
    incidents: incidentCounts,
    driverActivity: driverActivityAgg,
    branchPerformance: branchPerfAgg,
    monthlyOperationalExpenditure,
    calculationMethodology: {
      fleetUtilizationRatePct: 'Completed trip operational hours / (Eligible non-inactive non-retired vehicles * reporting period hours) * 100',
      vehicleAvailabilityRatePct: '(AVAILABLE + ASSIGNED + ON_TRIP vehicles) / Eligible vehicles * 100',
      tripCompletionRatePct: 'Completed trips / (Scheduled + In-Progress + Completed + Cancelled trips in period) * 100',
      fuelEfficiencyKmPerLitre: 'Sum of positive odometer refill intervals / Sum of litres over valid intervals (null if <2 valid chronological records)',
      costPerKilometer: '(Approved Expenses + Fuel Cost + Maintenance Cost) / Valid completed trip distance km (null if 0 km)',
    },
  };
}

export async function generateOperationalReport(user, query = {}) {
  const overview = await getOverviewAnalytics(user, query);
  const scopeFilter = buildScopeFilter(user, query);
  const [driverCount, branchCount] = await Promise.all([
    Driver.countDocuments({ ...scopeFilter, employmentStatus: 'ACTIVE' }),
    Branch.countDocuments(
      scopeFilter.organizationId
        ? { organizationId: scopeFilter.organizationId, ...(scopeFilter.branchId ? { _id: scopeFilter.branchId } : {}) }
        : {}
    ),
  ]);

  return {
    generatedAt: new Date().toISOString(),
    generatedBy: { id: user.id, email: user.email, role: user.role },
    activeDriverCount: driverCount,
    branchCount,
    ...overview,
  };
}
