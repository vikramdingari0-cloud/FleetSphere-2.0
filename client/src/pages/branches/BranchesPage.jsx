import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { ROLES } from '@fleetsphere/shared/constants';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';

const branchSchema = z.object({
  organizationId: z.string().optional(),
  name: z.string().trim().min(2, 'Branch name required'),
  code: z.string().trim().min(2, 'Branch code required').toUpperCase(),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  country: z.string().trim().optional(),
  address: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  email: z.string().trim().email().or(z.literal('')).optional(),
  lat: z.string().optional(),
  lng: z.string().optional(),
});

export function BranchesPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const canManage = [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER].includes(user?.role);

  const { data, isLoading, error } = useQuery({
    queryKey: ['branches', page, search],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search) params.set('search', search);
      return (await api.get(`/branches?${params.toString()}`)).data;
    },
  });

  const { data: orgsRes } = useQuery({
    queryKey: ['organizations', 'select'],
    queryFn: async () => (await api.get('/organizations?limit=50')).data,
    enabled: user?.role === ROLES.SUPER_ADMIN,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm({ resolver: zodResolver(branchSchema) });

  const createMutation = useMutation({
    mutationFn: (values) => {
      const payload = { ...values };
      if (values.lat && values.lng) {
        payload.coordinates = { lat: Number(values.lat), lng: Number(values.lng) };
      }
      delete payload.lat;
      delete payload.lng;
      return api.post('/branches', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] });
      pushToast({ title: 'Branch created', variant: 'success' });
      reset();
      setModalOpen(false);
    },
    onError: (err) => pushToast({ title: 'Error', description: getErrorMessage(err), variant: 'error' }),
  });

  const columns = [
    {
      key: 'name',
      label: 'Branch Hub',
      render: (row) => (
        <div>
          <p className="font-semibold">{row.name}</p>
          <p className="font-mono text-xs text-[#303030]/70">{row.code}</p>
        </div>
      ),
    },
    { key: 'location', label: 'Location', render: (row) => <span className="text-xs">{[row.city, row.state, row.country].filter(Boolean).join(', ') || '—'}</span> },
    { key: 'contact', label: 'Contact', render: (row) => <span className="text-xs">{row.email || row.phone || '—'}</span> },
    {
      key: 'coordinates',
      label: 'Depot Coordinates',
      render: (row) => (
        <span className="font-mono text-xs">
          {row.coordinates?.lat != null ? `${row.coordinates.lat.toFixed(4)}, ${row.coordinates.lng.toFixed(4)}` : 'Unset'}
        </span>
      ),
    },
    { key: 'isActive', label: 'Status', render: (row) => <Badge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Regional Hubs"
        title="Branches"
        subtitle="Manage regional depots, branch scope boundaries, and depot coordinates."
        actions={
          canManage ? (
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Add Branch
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
        searchPlaceholder="Search branch name, code, or city..."
        onPageChange={setPage}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Branch">
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          {user?.role === ROLES.SUPER_ADMIN ? (
            <Select label="Organization" error={errors.organizationId?.message} {...register('organizationId')}>
              <option value="">Select organization...</option>
              {(orgsRes?.data || []).map((o) => (
                <option key={o._id} value={o._id}>{o.name} ({o.code})</option>
              ))}
            </Select>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Branch Name" error={errors.name?.message} {...register('name')} placeholder="San Francisco Hub" />
            <Input label="Branch Code" error={errors.code?.message} {...register('code')} placeholder="SFO-01" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="City" {...register('city')} />
            <Input label="State" {...register('state')} />
            <Input label="Country" {...register('country')} />
          </div>
          <Input label="Street Address" {...register('address')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Depot Latitude (Optional)" type="number" step="any" {...register('lat')} placeholder="37.7799" />
            <Input label="Depot Longitude (Optional)" type="number" step="any" {...register('lng')} placeholder="-122.4014" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createMutation.isPending}>Create Branch</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
