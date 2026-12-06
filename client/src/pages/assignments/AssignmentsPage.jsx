import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { ASSIGNMENT_STATUS, ROLES } from '@fleetsphere/shared/constants';
import { api, createIdempotencyKey, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ConfirmDialog, Modal } from '../../components/ui/Modal.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';
import { formatDateTime } from '../../utils/formatters.js';

const assignSchema = z.object({
  vehicleId: z.string().min(1, 'Vehicle required'),
  driverId: z.string().min(1, 'Driver required'),
  startTime: z.string().min(1, 'Start time required'),
  endTime: z.string().min(1, 'End time required'),
  purpose: z.string().trim().min(2, 'Purpose required'),
});

export function AssignmentsPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const cancelReason = 'Schedule reassigned';

  const canManage = [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER].includes(user?.role);

  const { data, isLoading, error } = useQuery({
    queryKey: ['assignments', page, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (statusFilter) params.set('status', statusFilter);
      return (await api.get(`/assignments?${params.toString()}`)).data;
    },
  });

  const { data: vehiclesRes } = useQuery({
    queryKey: ['vehicles', 'select'],
    queryFn: async () => (await api.get('/vehicles?limit=100')).data,
    enabled: canManage,
  });

  const { data: driversRes } = useQuery({
    queryKey: ['drivers', 'select'],
    queryFn: async () => (await api.get('/drivers?limit=100')).data,
    enabled: canManage,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(assignSchema),
  });

  const createMutation = useMutation({
    mutationFn: (values) =>
      api.post('/assignments', values, {
        headers: { 'Idempotency-Key': createIdempotencyKey('assign') },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      pushToast({ title: 'Assignment confirmed', variant: 'success' });
      reset();
      setModalOpen(false);
    },
    onError: (err) => pushToast({ title: 'Conflict or validation error', description: getErrorMessage(err), variant: 'error' }),
  });

  const cancelMutation = useMutation({
    mutationFn: () => api.post(`/assignments/${cancelTarget._id}/cancel`, { reason: cancelReason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assignments'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      pushToast({ title: 'Assignment cancelled', variant: 'success' });
      setCancelTarget(null);
    },
    onError: (err) => pushToast({ title: 'Cancel failed', description: getErrorMessage(err), variant: 'error' }),
  });

  const columns = [
    {
      key: 'vehicle',
      label: 'Vehicle & Driver',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-bold text-[#B91F35]">
            {row.vehicleId?.registrationNumber} &bull; {row.vehicleId?.make} {row.vehicleId?.model}
          </p>
          <p className="text-xs font-medium">
            {row.driverId?.firstName} {row.driverId?.lastName} ({row.driverId?.employeeCode})
          </p>
        </div>
      ),
    },
    { key: 'purpose', label: 'Purpose', render: (row) => <span className="text-xs font-medium">{row.purpose}</span> },
    {
      key: 'window',
      label: 'Schedule Window',
      render: (row) => (
        <span className="font-mono text-[11px]">
          {formatDateTime(row.startTime)} &rarr; {formatDateTime(row.endTime)}
        </span>
      ),
    },
    { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) =>
        canManage && ['SCHEDULED', 'ACTIVE'].includes(row.status) ? (
          <Button size="sm" variant="outline" onClick={() => setCancelTarget(row)}>
            Cancel
          </Button>
        ) : <span className="text-xs text-[#303030]/50">—</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Dispatch & Scheduling"
        title="Assignments"
        subtitle="Conflict-free vehicle and driver reservations protected by transactional schedule locking."
        actions={
          canManage ? (
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Create Assignment
            </Button>
          ) : null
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
            {Object.values(ASSIGNMENT_STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Reserve Vehicle & Driver">
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <Select label="Vehicle" error={errors.vehicleId?.message} {...register('vehicleId')}>
            <option value="">Select eligible vehicle...</option>
            {(vehiclesRes?.data || []).map((v) => (
              <option key={v._id} value={v._id}>{v.registrationNumber} — {v.make} {v.model} ({v.vehicleType}, {v.status})</option>
            ))}
          </Select>
          <Select label="Driver" error={errors.driverId?.message} {...register('driverId')}>
            <option value="">Select eligible driver...</option>
            {(driversRes?.data || []).map((d) => (
              <option key={d._id} value={d._id}>{d.firstName} {d.lastName} ({d.employeeCode}) [{(d.licenseClasses || []).join('/')}]</option>
            ))}
          </Select>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Start Time" type="datetime-local" error={errors.startTime?.message} {...register('startTime')} />
            <Input label="End Time" type="datetime-local" error={errors.endTime?.message} {...register('endTime')} />
          </div>
          <Input label="Purpose / Corridor" error={errors.purpose?.message} {...register('purpose')} placeholder="Regional Cargo Run" />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createMutation.isPending}>Confirm Reservation</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => cancelMutation.mutate()}
        loading={cancelMutation.isPending}
        title="Cancel Assignment"
        message={`Cancel assignment for ${cancelTarget?.vehicleId?.registrationNumber}?`}
        confirmLabel="Cancel Assignment"
      />
    </div>
  );
}
