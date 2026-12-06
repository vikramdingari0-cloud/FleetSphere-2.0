import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import { EMPLOYMENT_STATUS, LICENSE_CLASSES, ROLES } from '@fleetsphere/shared/constants';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';
import { formatDate } from '../../utils/formatters.js';

const driverSchema = z.object({
  branchId: z.string().min(1, 'Branch is required'),
  employeeCode: z.string().trim().min(2, 'Employee code required').toUpperCase(),
  firstName: z.string().trim().min(1, 'First name required'),
  lastName: z.string().trim().min(1, 'Last name required'),
  email: z.string().trim().email('Valid email required'),
  phone: z.string().trim().min(4, 'Phone required'),
  licenseNumber: z.string().trim().min(3, 'License number required').toUpperCase(),
  licenseClass: z.enum(LICENSE_CLASSES),
  licenseExpiry: z.string().min(1, 'License expiry required'),
});

export function DriversPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const canManage = [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER].includes(user?.role);

  const { data, isLoading, error } = useQuery({
    queryKey: ['drivers', page, search, statusFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search) params.set('search', search);
      if (statusFilter) params.set('employmentStatus', statusFilter);
      return (await api.get(`/drivers?${params.toString()}`)).data;
    },
  });

  const { data: branchesRes } = useQuery({
    queryKey: ['branches', 'select'],
    queryFn: async () => (await api.get('/branches?limit=100')).data,
    enabled: canManage,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(driverSchema),
    defaultValues: { branchId: user?.branchId || '', licenseClass: 'MEDIUM' },
  });

  const createMutation = useMutation({
    mutationFn: (values) => {
      const { licenseClass, ...rest } = values;
      return api.post('/drivers', { ...rest, licenseClasses: [licenseClass] });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['drivers'] });
      pushToast({ title: 'Driver registered', variant: 'success' });
      reset();
      setModalOpen(false);
    },
    onError: (err) => pushToast({ title: 'Registration failed', description: getErrorMessage(err), variant: 'error' }),
  });

  const columns = [
    {
      key: 'name',
      label: 'Driver',
      render: (row) => (
        <div>
          <p className="font-semibold">{row.firstName} {row.lastName}</p>
          <p className="font-mono text-xs text-[#B91F35]">{row.employeeCode}</p>
        </div>
      ),
    },
    {
      key: 'licenseNumber',
      label: 'License',
      render: (row) => (
        <div>
          <p className="font-mono text-xs">{row.licenseNumber}</p>
          <p className="text-[11px] text-[#303030]/70">{(row.licenseClasses || []).join(', ')}</p>
        </div>
      ),
    },
    { key: 'licenseExpiry', label: 'License Expiry', render: (row) => <span className="text-xs">{formatDate(row.licenseExpiry)}</span> },
    { key: 'branchId', label: 'Branch', render: (row) => <span className="text-xs">{row.branchId?.name || '—'}</span> },
    { key: 'employmentStatus', label: 'Status', render: (row) => <Badge status={row.employmentStatus} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Personnel & Compliance"
        title="Drivers"
        subtitle="Track driver licensing, eligibility status, branch assignments, and safety history."
        actions={
          canManage ? (
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Register Driver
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
        searchPlaceholder="Search driver name, code, or license..."
        onPageChange={setPage}
        onRowClick={(row) => navigate(`/drivers/${row._id}`)}
        filters={
          <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} aria-label="Filter status">
            <option value="">All statuses</option>
            {Object.values(EMPLOYMENT_STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register Driver">
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Employee Code" error={errors.employeeCode?.message} {...register('employeeCode')} placeholder="DRV-205" />
            <Select label="Branch" error={errors.branchId?.message} {...register('branchId')}>
              <option value="">Select branch...</option>
              {(branchesRes?.data || []).map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="First Name" error={errors.firstName?.message} {...register('firstName')} />
            <Input label="Last Name" error={errors.lastName?.message} {...register('lastName')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Email" type="email" error={errors.email?.message} {...register('email')} />
            <Input label="Phone" error={errors.phone?.message} {...register('phone')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="License Number" error={errors.licenseNumber?.message} {...register('licenseNumber')} />
            <Select label="Primary License Class" error={errors.licenseClass?.message} {...register('licenseClass')}>
              {LICENSE_CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
            <Input label="License Expiry" type="date" error={errors.licenseExpiry?.message} {...register('licenseExpiry')} />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createMutation.isPending}>Register Driver</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
