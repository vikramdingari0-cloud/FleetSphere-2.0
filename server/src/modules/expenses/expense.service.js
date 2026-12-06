import { EXPENSE_STATUS, ROLES } from '@fleetsphere/shared/constants';
import { Expense } from './expense.model.js';
import { Vehicle } from '../vehicles/vehicle.model.js';
import { Organization } from '../organizations/organization.model.js';
import { Branch } from '../branches/branch.model.js';
import { recordAuditEvent } from '../auditLogs/auditLog.service.js';
import { createNotification } from '../notifications/notification.service.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { escapeRegex, parsePagination } from '../../utils/pagination.js';
import { assertRecordScope, buildScopeFilter, resolveScope, toObjectId } from '../../utils/scope.js';

export async function listExpenses(user, query = {}) {
  const filter = buildScopeFilter(user, query);

  if (user.role === ROLES.DRIVER) {
    filter.submittedBy = toObjectId(user.id, 'userId');
  }

  if (query.category) filter.category = query.category;
  if (query.status) filter.status = query.status;
  if (query.vehicleId) filter.vehicleId = toObjectId(query.vehicleId, 'vehicleId');
  if (query.from || query.to) {
    filter.expenseDate = {};
    if (query.from) filter.expenseDate.$gte = new Date(query.from);
    if (query.to) filter.expenseDate.$lte = new Date(query.to);
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ description: rx }, { reviewComments: rx }];
  }

  const { page, limit, skip, sort } = parsePagination(query, ['expenseDate', 'amount', 'status', 'createdAt'], 'expenseDate');
  const [items, total] = await Promise.all([
    Expense.find(filter)
      .populate('vehicleId', 'registrationNumber make model')
      .populate('driverId', 'firstName lastName employeeCode')
      .populate('branchId', 'name code')
      .populate('submittedBy', 'firstName lastName email role')
      .populate('reviewedBy', 'firstName lastName email role')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Expense.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total } };
}

export async function getExpenseById(user, id) {
  const expense = await Expense.findById(toObjectId(id, 'expenseId'))
    .populate('vehicleId', 'registrationNumber make model')
    .populate('driverId', 'firstName lastName employeeCode')
    .populate('branchId', 'name code')
    .populate('submittedBy', 'firstName lastName email role')
    .populate('reviewedBy', 'firstName lastName email role')
    .lean();

  if (!expense) throw new NotFoundError('Expense not found');
  assertRecordScope(user, expense);

  if (user.role === ROLES.DRIVER && String(expense.submittedBy?._id || expense.submittedBy) !== String(user.id)) {
    throw new ForbiddenError('Drivers may only view expenses they submitted');
  }

  return expense;
}

export async function createExpense(user, payload, context) {
  const scope = resolveScope(user, null, payload.branchId);
  if (!scope.organizationId) {
    throw new BadRequestError('Organization scope is required');
  }

  let branchId = scope.branchId || (payload.branchId ? toObjectId(payload.branchId, 'branchId') : null);
  let vehicleId = null;

  if (payload.vehicleId) {
    const vehicle = await Vehicle.findById(toObjectId(payload.vehicleId, 'vehicleId'));
    if (!vehicle) throw new NotFoundError('Referenced vehicle not found');
    assertRecordScope(user, vehicle);
    vehicleId = vehicle._id;
    branchId = branchId || vehicle.branchId;
  }

  if (!branchId) {
    throw new BadRequestError('branchId is required when submitting an expense');
  }

  const branch = await Branch.findOne({ _id: branchId, organizationId: scope.organizationId });
  if (!branch) {
    throw new BadRequestError('Branch does not belong to the organization');
  }

  const expense = await Expense.create({
    organizationId: scope.organizationId,
    branchId: branch._id,
    category: payload.category,
    amount: payload.amount,
    currency: payload.currency || 'USD',
    expenseDate: payload.expenseDate,
    description: payload.description,
    vehicleId,
    driverId:
      user.role === ROLES.DRIVER && user.driverId
        ? toObjectId(user.driverId, 'driverId')
        : payload.driverId
          ? toObjectId(payload.driverId, 'driverId')
          : null,
    tripId: payload.tripId ? toObjectId(payload.tripId, 'tripId') : null,
    maintenanceId: payload.maintenanceId ? toObjectId(payload.maintenanceId, 'maintenanceId') : null,
    fuelRecordId: payload.fuelRecordId ? toObjectId(payload.fuelRecordId, 'fuelRecordId') : null,
    receiptDocumentId: payload.receiptDocumentId ? toObjectId(payload.receiptDocumentId, 'receiptDocumentId') : null,
    status: EXPENSE_STATUS.SUBMITTED,
    submittedBy: user.id,
  });

  await recordAuditEvent({
    actor: user,
    organizationId: expense.organizationId,
    branchId: expense.branchId,
    action: 'EXPENSE_SUBMITTED',
    resourceType: 'Expense',
    resourceId: expense._id,
    changes: { after: { category: expense.category, amount: expense.amount, status: expense.status } },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return expense.toObject();
}

export async function reviewExpense(user, id, payload, context) {
  const expense = await Expense.findById(toObjectId(id, 'expenseId'));
  if (!expense) throw new NotFoundError('Expense not found');
  assertRecordScope(user, expense);

  if ([EXPENSE_STATUS.APPROVED, EXPENSE_STATUS.REJECTED].includes(expense.status)) {
    throw new ConflictError(`Expense is already finalized as ${expense.status} and cannot be overwritten`);
  }

  // Enforce self-approval policy
  if (String(expense.submittedBy) === String(user.id)) {
    const org = await Organization.findById(expense.organizationId).lean();
    const allowSelf = org?.settings?.allowFinanceSelfApproval && user.role === ROLES.SUPER_ADMIN;
    if (!allowSelf) {
      throw new ForbiddenError('Self-approval of expenses is prohibited by financial control policy');
    }
  }

  const previousStatus = expense.status;
  expense.status = payload.decision;
  expense.reviewedBy = user.id;
  expense.reviewedAt = new Date();
  if (payload.reviewComments !== undefined) expense.reviewComments = payload.reviewComments;
  if (payload.decision === EXPENSE_STATUS.REJECTED) {
    expense.rejectionReason = payload.rejectionReason;
  }

  await expense.save();

  await createNotification({
    organizationId: expense.organizationId,
    branchId: expense.branchId,
    userId: expense.submittedBy,
    type: 'EXPENSE_DECISION',
    title: `Expense ${expense.status}`,
    message: `Your ${expense.category} expense ($${expense.amount}) was marked ${expense.status}.${
      expense.rejectionReason ? ` Reason: ${expense.rejectionReason}` : ''
    }`,
    resourceType: 'Expense',
    resourceId: expense._id,
  });

  await recordAuditEvent({
    actor: user,
    organizationId: expense.organizationId,
    branchId: expense.branchId,
    action: `EXPENSE_${expense.status}`,
    resourceType: 'Expense',
    resourceId: expense._id,
    changes: {
      before: { status: previousStatus },
      after: {
        status: expense.status,
        amount: expense.amount,
        rejectionReason: expense.rejectionReason || null,
      },
    },
    correlationId: context.correlationId,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return expense.toObject();
}
