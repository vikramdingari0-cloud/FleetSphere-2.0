import * as expenseService from './expense.service.js';
import { sendPaginated, sendSuccess } from '../../utils/errors.js';

function getContext(req) {
  return {
    correlationId: req.correlationId,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || null,
  };
}

export async function list(req, res) {
  const result = await expenseService.listExpenses(req.user, req.validatedQuery || req.query);
  return sendPaginated(res, result.items, result.meta);
}

export async function getOne(req, res) {
  const expense = await expenseService.getExpenseById(req.user, req.params.id);
  return sendSuccess(res, expense);
}

export async function create(req, res) {
  const expense = await expenseService.createExpense(req.user, req.body, getContext(req));
  return sendSuccess(res, expense, 201);
}

export async function review(req, res) {
  const expense = await expenseService.reviewExpense(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, expense);
}
