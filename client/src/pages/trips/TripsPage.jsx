import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { ROLES, TRIP_STATUS } from '@fleetsphere/shared/constants';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';
import { formatDateTime, formatNumber } from '../../utils/formatters.js';

const tripSchema = z.object({
  assignmentId: z.string().optional(),
  vehicleId: z.string().min(1, 'Vehicle required'),
  driverId: z.string().min(1, 'Driver required'),
  originAddress: z.string().trim().min(2, 'Origin required'),
  originLat: z.string().optional(),
  originLng: z.string().optional(),
  destAddress: z.string().trim().min(2, 'Destination required'),
  destLat: z.string().optional(),
  destLng: z.string().optional(),
  plannedDistanceKm: z.coerce.number().min(0).optional(),
  plannedStartAt: z.string().min(1, 'Planned start required'),
  plannedCompletionAt: z.string().min(1, 'Planned completion required'),
  notes: z.string().optional(),
});

export function TripsPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const canCreate = [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER].includes(user?.role);

  const { data, isLoading, error } = useQuery({
    queryKey: ['trips', page, search, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search) params.set('search', search);
      if (statusFilter) params.set('status', statusFilter);
      return (await api.get(`/trips?${params.toString()}`)).data;
    },
  });

  const { data: vehiclesRes } = useQuery({
    queryKey: ['vehicles', 'select'],
    queryFn: async () => (await api.get('/vehicles?limit=100')).data,
    enabled: canCreate,
  });

  const { data: driversRes } = useQuery({
    queryKey: ['drivers', 'select'],
    queryFn: async () => (await api.get('/drivers?limit=100')).data,
    enabled: canCreate,
  });

  const { data: assignmentsRes } = useQuery({
    queryKey: ['assignments', 'select'],
    queryFn: async () => (await api.get('/assignments?limit=50')).data,
    enabled: canCreate,
  });

  const { register, handleSubmit, reset, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(tripSchema),
  });

  const createMutation = useMutation({
    mutationFn: (v) =>
      api.post('/trips', {
        assignmentId: v.assignmentId || null,
        vehicleId: v.vehicleId,
        driverId: v.driverId,
        origin: {
          address: v.originAddress,
          lat: v.originLat ? Number(v.originLat) : null,
          lng: v.originLng ? Number(v.originLng) : null,
        },
        destination: {
          address: v.destAddress,
          lat: v.destLat ? Number(v.destLat) : null,
          lng: v.destLng ? Number(v.destLng) : null,
        },
        plannedDistanceKm: v.plannedDistanceKm || null,
        plannedStartAt: v.plannedStartAt,
        plannedCompletionAt: v.plannedCompletionAt,
        notes: v.notes,
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      pushToast({ title: 'Trip dispatched', variant: 'success' });
      reset();
      setModalOpen(false);
      navigate(`/trips/${res.data.data._id}`);
    },
    onError: (err) => pushToast({ title: 'Trip creation failed', description: getErrorMessage(err), variant: 'error' }),
  });

  function onAssignmentChange(assignmentId) {
    const found = (assignmentsRes?.data || []).find((a) => a._id === assignmentId);
    if (found) {
      setValue('vehicleId', found.vehicleId?._id || found.vehicleId);
      setValue('driverId', found.driverId?._id || found.driverId);
    }
  }

  const columns = [
    {
      key: 'tripReference',
      label: 'Reference',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-bold text-[#B91F35]">{row.tripReference}</p>
          <p className="text-xs text-[#303030]/75">{row.vehicleId?.registrationNumber}</p>
        </div>
      ),
    },
    {
      key: 'route',
      label: 'Corridor',
      render: (row) => (
        <div className="max-w-xs">
          <p className="truncate text-xs font-semibold">{row.origin?.address}</p>
          <p className="truncate text-xs text-[#303030]/70">&rarr; {row.destination?.address}</p>
        </div>
      ),
    },
    {
      key: 'driver',
      label: 'Driver',
      render: (row) => <span className="text-xs">{row.driverId?.firstName} {row.driverId?.lastName}</span>,
    },
    {
      key: 'distance',
      label: 'Distance',
      render: (row) => (
        <span className="font-mono text-xs tabular-nums">
          {row.actualDistanceKm != null
            ? `${formatNumber(row.actualDistanceKm, 'km')} (actual)`
            : row.plannedDistanceKm != null
              ? `${formatNumber(row.plannedDistanceKm, 'km')} (plan)`
              : '—'}
        </span>
      ),
    },
    { key: 'plannedStartAt', label: 'Planned Start', render: (row) => <span className="text-xs">{formatDateTime(row.plannedStartAt)}</span> },
    { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Journey Operations"
        title={user?.role === ROLES.DRIVER ? 'My Trips' : 'Trips'}
        subtitle="Manage trip dispatches, start/completion odometer checkpoints, and corridor tracking."
        actions={
          canCreate ? (
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Dispatch Trip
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
        search={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Search trip reference, origin, or destination..."
        onPageChange={setPage}
        onRowClick={(row) => navigate(`/trips/${row._id}`)}
        filters={
          <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} aria-label="Filter status">
            <option value="">All statuses</option>
            {Object.values(TRIP_STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Dispatch New Trip" size="lg">
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <Select
            label="Link Active / Scheduled Assignment (Optional)"
            {...register('assignmentId')}
            onChange={(e) => {
              register('assignmentId').onChange(e);
              onAssignmentChange(e.target.value);
            }}
          >
            <option value="">None (Plan first, link before start)</option>
            {(assignmentsRes?.data || [])
              .filter((a) => ['ACTIVE', 'SCHEDULED'].includes(a.status))
              .map((a) => (
                <option key={a._id} value={a._id}>
                  {a.vehicleId?.registrationNumber} / {a.driverId?.firstName} {a.driverId?.lastName} — {a.purpose}
                </option>
              ))}
          </Select>

          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Vehicle" error={errors.vehicleId?.message} {...register('vehicleId')}>
              <option value="">Select vehicle...</option>
              {(vehiclesRes?.data || []).map((v) => <option key={v._id} value={v._id}>{v.registrationNumber} — {v.make}</option>)}
            </Select>
            <Select label="Driver" error={errors.driverId?.message} {...register('driverId')}>
              <option value="">Select driver...</option>
              {(driversRes?.data || []).map((d) => <option key={d._id} value={d._id}>{d.firstName} {d.lastName}</option>)}
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <Input label="Origin Address" error={errors.originAddress?.message} {...register('originAddress')} placeholder="San Francisco Hub" />
            </div>
            <Input label="Origin Lat (opt)" type="number" step="any" {...register('originLat')} placeholder="37.7799" />
            <Input label="Origin Lng (opt)" type="number" step="any" {...register('originLng')} placeholder="-122.4014" />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <Input label="Destination Address" error={errors.destAddress?.message} {...register('destAddress')} placeholder="San Jose Terminal" />
            </div>
            <Input label="Dest Lat (opt)" type="number" step="any" {...register('destLat')} placeholder="37.3382" />
            <Input label="Dest Lng (opt)" type="number" step="any" {...register('destLng')} placeholder="-121.8863" />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Planned Distance (km)" type="number" {...register('plannedDistanceKm')} />
            <Input label="Planned Start" type="datetime-local" error={errors.plannedStartAt?.message} {...register('plannedStartAt')} />
            <Input label="Planned Completion" type="datetime-local" error={errors.plannedCompletionAt?.message} {...register('plannedCompletionAt')} />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createMutation.isPending}>Create Trip</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
