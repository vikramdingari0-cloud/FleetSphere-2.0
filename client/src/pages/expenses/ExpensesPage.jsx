import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, Plus, X } from 'lucide-react';
import { EXPENSE_CATEGORIES, EXPENSE_STATUS, ROLES } from '@fleetsphere/shared/constants';
import { api, createIdempotencyKey, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Input, Select, Textarea } from '../../components/ui/Input.jsx';
import { formatCurrency, formatDate } from '../../utils/formatters.js';

const expenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.coerce.number().positive('Amount must be > 0'),
  expenseDate: z.string().min(1, 'Date required'),
  description: z.string().trim().min(3, 'Description required'),
  vehicleId: z.string().optional(),
  branchId: z.string().optional(),
});

export function ExpensesPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [decision, setDecision] = useState('APPROVED');
  const [reviewComments, setReviewComments] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');

  const canReview = [ROLES.FINANCE_OFFICER, ROLES.SUPER_ADMIN].includes(user?.role);

  const { data, isLoading, error } = useQuery({
    queryKey: ['expenses', page, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (statusFilter) params.set('status', statusFilter);
      return (await api.get(`/expenses?${params.toString()}`)).data;
    },
  });

  const { data: vehiclesRes } = useQuery({
    queryKey: ['vehicles', 'select'],
    queryFn: async () => (await api.get('/vehicles?limit=100')).data,
  });

  const { data: branchesRes } = useQuery({
    queryKey: ['branches', 'select'],
    queryFn: async () => (await api.get('/branches?limit=100')).data,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(expenseSchema),
    defaultValues: { category: 'TOLLS', branchId: user?.branchId || '' },
  });

  const createMutation = useMutation({
    mutationFn: (v) =>
      api.post(
        '/expenses',
        {
          ...v,
          vehicleId: v.vehicleId || null,
          branchId: v.branchId || undefined,
        },
        { headers: { 'Idempotency-Key': createIdempotencyKey('exp') } }
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      pushToast({ title: 'Expense submitted for review', variant: 'success' });
      reset();
      setCreateOpen(false);
    },
    onError: (err) => pushToast({ title: 'Submission failed', description: getErrorMessage(err), variant: 'error' }),
  });

  const reviewMutation = useMutation({
    mutationFn: () =>
      api.post(`/expenses/${reviewTarget._id}/review`, {
        decision,
        reviewComments,
        rejectionReason: decision === 'REJECTED' ? rejectionReason : undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      pushToast({ title: `Expense ${decision.toLowerCase()}`, variant: 'success' });
      setReviewTarget(null);
      setReviewComments('');
      setRejectionReason('');
    },
    onError: (err) => pushToast({ title: 'Review rejected', description: getErrorMessage(err), variant: 'error' }),
  });

  const columns = [
    {
      key: 'description',
      label: 'Expense Claim',
      render: (row) => (
        <div>
          <p className="font-semibold">{row.description}</p>
          <p className="text-xs text-[#303030]/70">
            {row.category.replaceAll('_', ' ')} &bull; {row.submittedBy?.firstName} {row.submittedBy?.lastName}
          </p>
        </div>
      ),
    },
    { key: 'amount', label: 'Amount', render: (row) => <span className="font-mono text-sm font-bold tabular-nums">{formatCurrency(row.amount, row.currency)}</span> },
    { key: 'expenseDate', label: 'Date', render: (row) => <span className="text-xs">{formatDate(row.expenseDate)}</span> },
    { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} /> },
    {
      key: 'actions',
      label: 'Governance',
      render: (row) =>
        canReview && ['SUBMITTED', 'UNDER_REVIEW'].includes(row.status) ? (
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => {
                setReviewTarget(row);
                setDecision('APPROVED');
              }}
            >
              <Check className="h-3 w-3" /> Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setReviewTarget(row);
                setDecision('REJECTED');
              }}
            >
              <X className="h-3 w-3" /> Reject
            </Button>
          </div>
        ) : row.rejectionReason ? (
          <span className="text-xs text-[#8F1428]">{row.rejectionReason}</span>
        ) : (
          <span className="text-xs text-[#303030]/55">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Financial Governance"
        title="Expense Management"
        subtitle="Submit operating claims, enforce non-self-approval controls, and audit finalized ledgers."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Submit Expense
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={data?.data || []}
        meta={data?.meta}
        isLoading={isLoading}
        error={error ? getErrorMessage(error) : null}
        onPageChange={setPage}
        filters={
          <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} aria-label="Filter status">
            <option value="">All statuses</option>
            {Object.values(EXPENSE_STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        }
      />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Submit Operating Expense">
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Category" {...register('category')}>
              {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c.replaceAll('_', ' ')}</option>)}
            </Select>
            <Input label="Amount" type="number" step="0.01" error={errors.amount?.message} {...register('amount')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Expense Date" type="date" error={errors.expenseDate?.message} {...register('expenseDate')} />
            <Select label="Vehicle (Optional)" {...register('vehicleId')}>
              <option value="">General / Non-vehicle</option>
              {(vehiclesRes?.data || []).map((v) => <option key={v._id} value={v._id}>{v.registrationNumber}</option>)}
            </Select>
          </div>
          {!user?.branchId ? (
            <Select label="Branch" {...register('branchId')}>
              <option value="">Select branch...</option>
              {(branchesRes?.data || []).map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
            </Select>
          ) : null}
          <Textarea label="Description" error={errors.description?.message} {...register('description')} />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createMutation.isPending}>Submit Expense</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={decision === 'APPROVED' ? 'Approve Expense' : 'Reject Expense'}
        subtitle={`${reviewTarget?.description} — ${formatCurrency(reviewTarget?.amount)}`}
      >
        <div className="space-y-4">
          {decision === 'REJECTED' ? (
            <Textarea
              label="Mandatory Rejection Reason"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Missing itemized receipt or out-of-policy claim"
            />
          ) : null}
          <Textarea
            label="Review Comments (Optional)"
            value={reviewComments}
            onChange={(e) => setReviewComments(e.target.value)}
          />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setReviewTarget(null)}>Cancel</Button>
            <Button
              variant={decision === 'REJECTED' ? 'danger' : 'primary'}
              loading={reviewMutation.isPending}
              onClick={() => reviewMutation.mutate()}
            >
              Confirm {decision}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
