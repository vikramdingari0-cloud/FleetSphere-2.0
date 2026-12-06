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

const createUserSchema = z.object({
  organizationId: z.string().optional(),
  branchId: z.string().optional(),
  firstName: z.string().trim().min(1, 'First name required'),
  lastName: z.string().trim().min(1, 'Last name required'),
  email: z.string().trim().email('Valid email required'),
  phone: z.string().trim().optional(),
  password: z
    .string()
    .min(8, 'Min 8 characters')
    .regex(/[A-Z]/, 'Include uppercase')
    .regex(/[a-z]/, 'Include lowercase')
    .regex(/[0-9]/, 'Include number'),
  role: z.enum(Object.values(ROLES)),
});

export function UsersPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const canManage = [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER].includes(user?.role);

  const { data, isLoading, error } = useQuery({
    queryKey: ['users', page, search, roleFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search) params.set('search', search);
      if (roleFilter) params.set('role', roleFilter);
      return (await api.get(`/users?${params.toString()}`)).data;
    },
  });

  const { data: branchesRes } = useQuery({
    queryKey: ['branches', 'select'],
    queryFn: async () => (await api.get('/branches?limit=100')).data,
  });

  const { data: orgsRes } = useQuery({
    queryKey: ['organizations', 'select'],
    queryFn: async () => (await api.get('/organizations?limit=50')).data,
    enabled: user?.role === ROLES.SUPER_ADMIN,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(createUserSchema),
    defaultValues: { role: ROLES.BRANCH_MANAGER },
  });

  const createMutation = useMutation({
    mutationFn: (values) => api.post('/users', {
      ...values,
      organizationId: values.organizationId || undefined,
      branchId: values.branchId || undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      pushToast({ title: 'User account created', variant: 'success' });
      reset();
      setModalOpen(false);
    },
    onError: (err) => pushToast({ title: 'Creation failed', description: getErrorMessage(err), variant: 'error' }),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }) => api.patch(`/users/${id}`, { isActive }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      pushToast({ title: 'Account status updated', variant: 'success' });
    },
    onError: (err) => pushToast({ title: 'Update failed', description: getErrorMessage(err), variant: 'error' }),
  });

  const columns = [
    {
      key: 'fullName',
      label: 'User',
      render: (row) => (
        <div>
          <p className="font-semibold">{row.fullName}</p>
          <p className="text-xs text-[#303030]/70">{row.email}</p>
        </div>
      ),
    },
    { key: 'role', label: 'Role', render: (row) => <Badge status={row.role} label={row.role.replaceAll('_', ' ')} /> },
    { key: 'scope', label: 'Scope', render: (row) => <span className="text-xs">{row.branchName || row.organizationName || 'Platform-wide'}</span> },
    { key: 'isActive', label: 'Status', render: (row) => <Badge status={row.isActive ? 'ACTIVE' : 'INACTIVE'} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) =>
        canManage && row.id !== user?.id ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => toggleActiveMutation.mutate({ id: row.id, isActive: !row.isActive })}
          >
            {row.isActive ? 'Suspend' : 'Activate'}
          </Button>
        ) : <span className="text-xs text-[#303030]/50">—</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Identity & Access"
        title="Users & Roles"
        subtitle="Manage organizational users, role assignments, and branch access scopes."
        actions={
          canManage ? (
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Provision User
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
        searchPlaceholder="Search name or email..."
        onPageChange={setPage}
        filters={
          <Select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }} aria-label="Filter by role">
            <option value="">All roles</option>
            {Object.values(ROLES).map((r) => (
              <option key={r} value={r}>{r.replaceAll('_', ' ')}</option>
            ))}
          </Select>
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Provision User Account">
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="First Name" error={errors.firstName?.message} {...register('firstName')} />
            <Input label="Last Name" error={errors.lastName?.message} {...register('lastName')} />
          </div>
          <Input label="Email" type="email" error={errors.email?.message} {...register('email')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Initial Password" type="password" error={errors.password?.message} {...register('password')} />
            <Select label="Role" error={errors.role?.message} {...register('role')}>
              {Object.values(ROLES)
                .filter((r) => user?.role === ROLES.SUPER_ADMIN || r !== ROLES.SUPER_ADMIN)
                .map((r) => <option key={r} value={r}>{r.replaceAll('_', ' ')}</option>)}
            </Select>
          </div>
          {user?.role === ROLES.SUPER_ADMIN ? (
            <Select label="Organization (required except SUPER_ADMIN)" {...register('organizationId')}>
              <option value="">None (Platform-wide)</option>
              {(orgsRes?.data || []).map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
            </Select>
          ) : null}
          <Select label="Branch (required for Branch Manager / Driver)" {...register('branchId')}>
            <option value="">Organization-wide / None</option>
            {(branchesRes?.data || []).map((b) => <option key={b._id} value={b._id}>{b.name} ({b.code})</option>)}
          </Select>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createMutation.isPending}>Create User</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
