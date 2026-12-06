import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { FUEL_TYPES, ROLES, VEHICLE_STATUS, VEHICLE_TYPES } from '@fleetsphere/shared/constants';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';
import { formatNumber } from '../../utils/formatters.js';

const vehicleSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  registrationNumber: z.string().trim().min(2, 'Registration number required').toUpperCase(),
  vin: z.string().trim().optional(),
  make: z.string().trim().min(1, 'Make required'),
  model: z.string().trim().min(1, 'Model required'),
  year: z.coerce.number().int().min(1950).max(2100),
  vehicleType: z.enum(VEHICLE_TYPES),
  fuelType: z.enum(FUEL_TYPES),
  currentOdometer: z.coerce.number().min(0).default(0),
  capacityKg: z.coerce.number().min(0).default(0),
});

export function VehiclesPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [modalOpen, setModalOpen] = useState(false);

  const canCreate = [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER].includes(user?.role);

  const { data, isLoading, error } = useQuery({
    queryKey: ['vehicles', page, search, statusFilter, typeFilter, sortBy, sortOrder],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        sortBy,
        sortOrder,
      });
      if (search) params.set('search', search);
      if (statusFilter) params.set('status', statusFilter);
      if (typeFilter) params.set('vehicleType', typeFilter);
      return (await api.get(`/vehicles?${params.toString()}`)).data;
    },
  });

  const { data: branchesRes } = useQuery({
    queryKey: ['branches', 'select'],
    queryFn: async () => (await api.get('/branches?limit=100')).data,
    enabled: canCreate,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(vehicleSchema),
    defaultValues: {
      branchId: user?.branchId || '',
      year: 2025,
      vehicleType: 'VAN',
      fuelType: 'DIESEL',
      currentOdometer: 0,
      capacityKg: 1500,
    },
  });

  const createMutation = useMutation({
    mutationFn: (values) => api.post('/vehicles', values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      pushToast({ title: 'Vehicle registered', variant: 'success' });
      reset();
      setModalOpen(false);
    },
    onError: (err) => pushToast({ title: 'Registration failed', description: getErrorMessage(err), variant: 'error' }),
  });

  const columns = [
    {
      key: 'registrationNumber',
      label: 'Asset',
      sortKey: 'registrationNumber',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-bold text-[#B91F35]">{row.registrationNumber}</p>
          <p className="font-semibold text-[#151515]">{row.year} {row.make} {row.model}</p>
        </div>
      ),
    },
    { key: 'vehicleType', label: 'Class / Fuel', render: (row) => <span className="text-xs">{row.vehicleType} &bull; {row.fuelType}</span> },
    { key: 'branchId', label: 'Branch', render: (row) => <span className="text-xs">{row.branchId?.name || '—'}</span> },
    {
      key: 'currentOdometer',
      label: 'Odometer',
      sortKey: 'currentOdometer',
      render: (row) => <span className="font-mono text-xs tabular-nums">{formatNumber(row.currentOdometer, 'km')}</span>,
    },
    { key: 'status', label: 'Lifecycle Status', sortKey: 'status', render: (row) => <Badge status={row.status} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Fleet Registry"
        title="Vehicles"
        subtitle="Manage vehicle specifications, lifecycle readiness, odometer telemetry, and compliance."
        actions={
          canCreate ? (
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Register Vehicle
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
        searchPlaceholder="Search plate, make, model, or VIN..."
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSortChange={(k, o) => { setSortBy(k); setSortOrder(o); }}
        onPageChange={setPage}
        onRowClick={(row) => navigate(`/vehicles/${row._id}`)}
        filters={
          <>
            <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} aria-label="Filter status">
              <option value="">All statuses</option>
              {Object.values(VEHICLE_STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <Select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} aria-label="Filter type">
              <option value="">All classes</option>
              {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </>
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register Fleet Vehicle">
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Registration Plate" error={errors.registrationNumber?.message} {...register('registrationNumber')} placeholder="CA-APEX-09" />
            <Select label="Branch" error={errors.branchId?.message} {...register('branchId')}>
              <option value="">Select branch...</option>
              {(branchesRes?.data || []).map((b) => <option key={b._id} value={b._id}>{b.name} ({b.code})</option>)}
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Make" error={errors.make?.message} {...register('make')} placeholder="Mercedes-Benz" />
            <Input label="Model" error={errors.model?.message} {...register('model')} placeholder="Sprinter" />
            <Input label="Year" type="number" error={errors.year?.message} {...register('year')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Vehicle Type" error={errors.vehicleType?.message} {...register('vehicleType')}>
              {VEHICLE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
            <Select label="Fuel Type" error={errors.fuelType?.message} {...register('fuelType')}>
              {FUEL_TYPES.map((f) => <option key={f} value={f}>{f}</option>)}
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Current Odometer (km)" type="number" error={errors.currentOdometer?.message} {...register('currentOdometer')} />
            <Input label="VIN (Optional)" {...register('vin')} />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createMutation.isPending}>Register Vehicle</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
