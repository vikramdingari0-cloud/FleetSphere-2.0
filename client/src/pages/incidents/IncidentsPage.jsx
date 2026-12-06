import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { INCIDENT_CATEGORIES, INCIDENT_STATUS, ROLES } from '@fleetsphere/shared/constants';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Input, Select, Textarea } from '../../components/ui/Input.jsx';
import { formatDateTime } from '../../utils/formatters.js';

const incidentSchema = z.object({
  vehicleId: z.string().optional(),
  category: z.enum(INCIDENT_CATEGORIES),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  title: z.string().trim().min(3, 'Title required'),
  description: z.string().trim().min(5, 'Description required'),
  occurredAt: z.string().min(1, 'Timestamp required'),
  address: z.string().trim().optional(),
});

export function IncidentsPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [resolveTarget, setResolveTarget] = useState(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const canResolve = [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER].includes(user?.role);

  const { data, isLoading, error } = useQuery({
    queryKey: ['incidents', page, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (statusFilter) params.set('status', statusFilter);
      return (await api.get(`/incidents?${params.toString()}`)).data;
    },
  });

  const { data: vehiclesRes } = useQuery({
    queryKey: ['vehicles', 'select'],
    queryFn: async () => (await api.get('/vehicles?limit=100')).data,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(incidentSchema),
    defaultValues: { category: 'MECHANICAL', severity: 'MEDIUM' },
  });

  const createMutation = useMutation({
    mutationFn: (v) =>
      api.post('/incidents', {
        vehicleId: v.vehicleId || null,
        branchId: user?.branchId || undefined,
        category: v.category,
        severity: v.severity,
        title: v.title,
        description: v.description,
        occurredAt: v.occurredAt,
        location: { address: v.address || '' },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
      pushToast({ title: 'Incident reported', variant: 'success' });
      reset();
      setCreateOpen(false);
    },
    onError: (err) => pushToast({ title: 'Submission failed', description: getErrorMessage(err), variant: 'error' }),
  });

  const resolveMutation = useMutation({
    mutationFn: () =>
      api.patch(`/incidents/${resolveTarget._id}`, {
        status: INCIDENT_STATUS.RESOLVED,
        resolutionNotes,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
      pushToast({ title: 'Incident resolved', variant: 'success' });
      setResolveTarget(null);
      setResolutionNotes('');
    },
    onError: (err) => pushToast({ title: 'Update failed', description: getErrorMessage(err), variant: 'error' }),
  });

  const columns = [
    {
      key: 'title',
      label: 'Incident',
      render: (row) => (
        <div>
          <p className="font-semibold">{row.title}</p>
          <p className="text-xs text-[#303030]/75">{row.category} &bull; {row.vehicleId?.registrationNumber || 'No vehicle'}</p>
        </div>
      ),
    },
    { key: 'severity', label: 'Severity', render: (row) => <Badge status={row.severity} /> },
    { key: 'occurredAt', label: 'Occurred', render: (row) => <span className="text-xs">{formatDateTime(row.occurredAt)}</span> },
    { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) =>
        canResolve && ['REPORTED', 'UNDER_INVESTIGATION'].includes(row.status) ? (
          <Button size="sm" variant="outline" onClick={() => setResolveTarget(row)}>
            Resolve
          </Button>
        ) : <span className="text-xs text-[#303030]/50">—</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Safety & Risk"
        title="Incidents"
        subtitle="Field incident reporting, severity triage, and auditable investigation closure."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Report Incident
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
            {Object.values(INCIDENT_STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        }
      />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Report Safety or Road Incident">
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Category" {...register('category')}>
              {INCIDENT_CATEGORIES.map((c) => <option key={c} value={c}>{c.replaceAll('_', ' ')}</option>)}
            </Select>
            <Select label="Severity" {...register('severity')}>
              {['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </div>
          <Select label="Related Vehicle (Optional)" {...register('vehicleId')}>
            <option value="">None / General</option>
            {(vehiclesRes?.data || []).map((v) => <option key={v._id} value={v._id}>{v.registrationNumber} — {v.make}</option>)}
          </Select>
          <Input label="Incident Title" error={errors.title?.message} {...register('title')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Occurred At" type="datetime-local" error={errors.occurredAt?.message} {...register('occurredAt')} />
            <Input label="Location Address" {...register('address')} />
          </div>
          <Textarea label="Description" error={errors.description?.message} {...register('description')} />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createMutation.isPending}>Submit Report</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(resolveTarget)} onClose={() => setResolveTarget(null)} title="Resolve Incident">
        <div className="space-y-4">
          <Textarea label="Resolution Notes" value={resolutionNotes} onChange={(e) => setResolutionNotes(e.target.value)} placeholder="Investigation complete and corrective action documented." />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setResolveTarget(null)}>Cancel</Button>
            <Button loading={resolveMutation.isPending} onClick={() => resolveMutation.mutate()}>Mark Resolved</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
