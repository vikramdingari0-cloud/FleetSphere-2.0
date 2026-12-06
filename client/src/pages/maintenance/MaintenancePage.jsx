import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Play, Plus } from 'lucide-react';
import { MAINTENANCE_STATUS, MAINTENANCE_TYPES, ROLES } from '@fleetsphere/shared/constants';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Input, Select, Textarea } from '../../components/ui/Input.jsx';
import { formatCurrency, formatDate } from '../../utils/formatters.js';

const maintSchema = z.object({
  vehicleId: z.string().min(1, 'Vehicle required'),
  maintenanceType: z.enum(MAINTENANCE_TYPES),
  title: z.string().trim().min(2, 'Title required'),
  description: z.string().trim().optional(),
  scheduledDate: z.string().min(1, 'Date required'),
  vendorName: z.string().trim().optional(),
  startImmediately: z.boolean().optional(),
});

export function MaintenancePage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [completeTarget, setCompleteTarget] = useState(null);
  const [completeCost, setCompleteCost] = useState('');
  const [completeOdo, setCompleteOdo] = useState('');
  const [repairNotes, setRepairNotes] = useState('');

  const canManage = [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER].includes(user?.role);

  const { data, isLoading, error } = useQuery({
    queryKey: ['maintenance', page, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (statusFilter) params.set('status', statusFilter);
      return (await api.get(`/maintenance?${params.toString()}`)).data;
    },
  });

  const { data: vehiclesRes } = useQuery({
    queryKey: ['vehicles', 'select'],
    queryFn: async () => (await api.get('/vehicles?limit=100')).data,
    enabled: canManage,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(maintSchema),
    defaultValues: { maintenanceType: 'PREVENTIVE', startImmediately: false },
  });

  const createMutation = useMutation({
    mutationFn: (v) => api.post('/maintenance', v),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      pushToast({ title: 'Maintenance scheduled', variant: 'success' });
      reset();
      setCreateOpen(false);
    },
    onError: (err) => pushToast({ title: 'Error', description: getErrorMessage(err), variant: 'error' }),
  });

  const startMutation = useMutation({
    mutationFn: (id) => api.post(`/maintenance/${id}/start`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      pushToast({ title: 'Vehicle placed in MAINTENANCE', variant: 'success' });
    },
    onError: (err) => pushToast({ title: 'Cannot start maintenance', description: getErrorMessage(err), variant: 'error' }),
  });

  const completeMutation = useMutation({
    mutationFn: () =>
      api.post(`/maintenance/${completeTarget._id}/complete`, {
        odometerAtService: Number(completeOdo),
        cost: Number(completeCost),
        repairNotes,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      pushToast({ title: 'Maintenance completed & vehicle released', variant: 'success' });
      setCompleteTarget(null);
    },
    onError: (err) => pushToast({ title: 'Completion error', description: getErrorMessage(err), variant: 'error' }),
  });

  const columns = [
    {
      key: 'title',
      label: 'Service Work Order',
      render: (row) => (
        <div>
          <p className="font-semibold">{row.title}</p>
          <p className="font-mono text-xs text-[#B91F35]">
            {row.vehicleId?.registrationNumber} &bull; {row.maintenanceType}
          </p>
        </div>
      ),
    },
    { key: 'scheduledDate', label: 'Scheduled', render: (row) => <span className="text-xs">{formatDate(row.scheduledDate)}</span> },
    { key: 'cost', label: 'Cost', render: (row) => <span className="font-mono text-xs">{formatCurrency(row.cost)}</span> },
    { key: 'downtimeHours', label: 'Downtime', render: (row) => <span className="font-mono text-xs">{row.downtimeHours || 0} hrs</span> },
    { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) =>
        canManage ? (
          <div className="flex gap-2">
            {row.status === 'SCHEDULED' ? (
              <Button size="sm" variant="outline" onClick={() => startMutation.mutate(row._id)}>
                <Play className="h-3 w-3" /> Start
              </Button>
            ) : null}
            {['SCHEDULED', 'IN_PROGRESS'].includes(row.status) ? (
              <Button
                size="sm"
                onClick={() => {
                  setCompleteTarget(row);
                  setCompleteOdo(String(row.vehicleId?.currentOdometer || row.odometerAtService || 0));
                  setCompleteCost(String(row.cost || 0));
                  setRepairNotes('');
                }}
              >
                <CheckCircle2 className="h-3 w-3" /> Complete
              </Button>
            ) : null}
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Service & Reliability"
        title="Maintenance"
        subtitle="Preventive, corrective, and emergency servicing with vehicle eligibility interlocking."
        actions={
          canManage ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Schedule Service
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
            {Object.values(MAINTENANCE_STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        }
      />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Schedule Maintenance">
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <Select label="Vehicle" error={errors.vehicleId?.message} {...register('vehicleId')}>
            <option value="">Select vehicle...</option>
            {(vehiclesRes?.data || []).map((v) => (
              <option key={v._id} value={v._id}>{v.registrationNumber} — {v.make} {v.model} ({v.status})</option>
            ))}
          </Select>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Type" {...register('maintenanceType')}>
              {MAINTENANCE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
            <Input label="Scheduled Date" type="date" error={errors.scheduledDate?.message} {...register('scheduledDate')} />
          </div>
          <Input label="Work Order Title" error={errors.title?.message} {...register('title')} placeholder="Brake & Hydraulic Inspection" />
          <Input label="Service Vendor" {...register('vendorName')} />
          <label className="flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" {...register('startImmediately')} className="accent-[#B91F35]" />
            Begin maintenance immediately (locks vehicle out of dispatch)
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createMutation.isPending}>Save Record</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(completeTarget)} onClose={() => setCompleteTarget(null)} title="Complete Maintenance">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Odometer at Service (km)" type="number" value={completeOdo} onChange={(e) => setCompleteOdo(e.target.value)} />
            <Input label="Final Service Cost" type="number" step="0.01" value={completeCost} onChange={(e) => setCompleteCost(e.target.value)} />
          </div>
          <Textarea label="Mandatory Repair Notes" value={repairNotes} onChange={(e) => setRepairNotes(e.target.value)} placeholder="Replaced pads, flushed brake lines, road-tested." />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setCompleteTarget(null)}>Cancel</Button>
            <Button loading={completeMutation.isPending} onClick={() => completeMutation.mutate()}>
              Complete & Release Vehicle
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
