import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Plus } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';
import { formatDate } from '../../utils/formatters.js';

const orgSchema = z.object({
  name: z.string().trim().min(2, 'Name is required'),
  code: z.string().trim().min(2, 'Code is required').toUpperCase(),
  industry: z.string().trim().optional(),
  contactEmail: z.string().trim().email('Valid contact email required'),
  contactPhone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  currency: z.string().trim().min(3).max(8).default('USD'),
});

export function OrganizationsPage() {
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['organizations', page, search, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search) params.set('search', search);
      if (statusFilter) params.set('isActive', statusFilter);
      return (await api.get(`/organizations?${params.toString()}`)).data;
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(orgSchema), defaultValues: { currency: 'USD' } });

  const createMutation = useMutation({
    mutationFn: (payload) => api.post('/organizations', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organizations'] });
      pushToast({ title: 'Organization provisioned', variant: 'success' });
      reset();
      setModalOpen(false);
    },
    onError: (err) => pushToast({ title: 'Creation failed', description: getErrorMessage(err), variant: 'error' }),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }) => api.patch(`/organizations/${id}`, { isActive }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organizations'] });
      pushToast({ title: 'Organization status updated', variant: 'success' });
    },
    onError: (err) => pushToast({ title: 'Update failed', description: getErrorMessage(err), variant: 'error' }),
  });

  const columns = [
    {
      key: 'name',
      label: 'Organization',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#151515]">{row.name}</p>
          <p className="font-mono text-xs text-[#303030]/70">{row.code} &bull; {row.industry}</p>
        </div>
      ),
    },
    { key: 'contactEmail', label: 'Contact', render: (row) => <span className="text-xs">{row.contactEmail}</span> },
    { key: 'currency', label: 'Currency', render: (row) => <span className="font-mono text-xs">{row.currency}</span> },
    { key: 'createdAt', label: 'Created', render: (row) => <span className="text-xs">{formatDate(row.createdAt)}</span> },
    {
      key: 'isActive',
      label: 'Status',
      render: (row) => <Badge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <Button
          size="sm"
          variant="outline"
          loading={toggleMutation.isPending}
          onClick={(e) => {
            e.stopPropagation();
            toggleMutation.mutate({ id: row._id, isActive: !row.isActive });
          }}
        >
          {row.isActive ? 'Deactivate' : 'Activate'}
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform Governance"
        title="Organizations"
        subtitle="Manage multi-tenant organizations, billing currencies, and operational policies."
        actions={
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            New Organization
          </Button>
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
        searchPlaceholder="Search organization name, code, or email..."
        onPageChange={setPage}
        filters={
          <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </Select>
        }
        emptyTitle="No organizations found"
        emptyDescription="Provision your first tenant organization to start assigning branches and fleet assets."
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Provision Organization" subtitle="Create an isolated tenant workspace">
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Organization Name" error={errors.name?.message} {...register('name')} placeholder="Apex Precision Logistics" />
            <Input label="Tenant Code" error={errors.code?.message} {...register('code')} placeholder="APEX" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Contact Email" type="email" error={errors.contactEmail?.message} {...register('contactEmail')} />
            <Input label="Currency" error={errors.currency?.message} {...register('currency')} placeholder="USD" />
          </div>
          <Input label="Industry" {...register('industry')} placeholder="Executive Mobility & Freight" />
          <Input label="Headquarters Address" {...register('address')} />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createMutation.isPending}>
              <Building2 className="h-4 w-4" />
              Provision Organization
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
