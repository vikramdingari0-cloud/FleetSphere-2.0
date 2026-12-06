import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Fuel, Plus } from 'lucide-react';
import { api, createIdempotencyKey, getErrorMessage } from '../../services/api.js';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';
import { formatCurrency, formatDateTime, formatNumber } from '../../utils/formatters.js';

const fuelSchema = z.object({
  vehicleId: z.string().min(1, 'Vehicle required'),
  quantityLitres: z.coerce.number().positive('Quantity must be > 0'),
  cost: z.coerce.number().min(0, 'Cost cannot be negative'),
  odometer: z.coerce.number().min(0, 'Odometer required'),
  fueledAt: z.string().min(1, 'Date required'),
  stationName: z.string().trim().min(2, 'Station required'),
});

export function FuelPage() {
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['fuel', page, selectedVehicleId],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (selectedVehicleId) params.set('vehicleId', selectedVehicleId);
      return (await api.get(`/fuel?${params.toString()}`)).data;
    },
  });

  const { data: vehiclesRes } = useQuery({
    queryKey: ['vehicles', 'select'],
    queryFn: async () => (await api.get('/vehicles?limit=100')).data,
  });

  const { data: effData } = useQuery({
    queryKey: ['fuel', 'efficiency', selectedVehicleId],
    queryFn: async () => (await api.get(`/fuel/efficiency/${selectedVehicleId}`)).data.data,
    enabled: Boolean(selectedVehicleId),
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    resolver: zodResolver(fuelSchema),
  });

  const createMutation = useMutation({
    mutationFn: (values) =>
      api.post('/fuel', values, {
        headers: { 'Idempotency-Key': createIdempotencyKey('fuel') },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fuel'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles'] });
      pushToast({ title: 'Fuel record logged', variant: 'success' });
      reset();
      setModalOpen(false);
    },
    onError: (err) => pushToast({ title: 'Fuel submission rejected', description: getErrorMessage(err), variant: 'error' }),
  });

  const columns = [
    {
      key: 'vehicle',
      label: 'Vehicle',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-bold text-[#B91F35]">{row.vehicleId?.registrationNumber}</p>
          <p className="text-xs">{row.vehicleId?.make} {row.vehicleId?.model}</p>
        </div>
      ),
    },
    { key: 'stationName', label: 'Station', render: (row) => <span className="text-xs font-medium">{row.stationName}</span> },
    { key: 'quantityLitres', label: 'Volume', render: (row) => <span className="font-mono text-xs">{row.quantityLitres} L</span> },
    { key: 'cost', label: 'Cost', render: (row) => <span className="font-mono text-xs font-semibold">{formatCurrency(row.cost, row.currency)}</span> },
    { key: 'odometer', label: 'Odometer', render: (row) => <span className="font-mono text-xs">{formatNumber(row.odometer, 'km')}</span> },
    { key: 'fueledAt', label: 'Timestamp', render: (row) => <span className="text-xs">{formatDateTime(row.fueledAt)}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Energy & Economy"
        title="Fuel Management"
        subtitle="Chronology-validated fuel logs, duplicate guards, and interval efficiency analytics."
        actions={
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Log Fuel Refill
          </Button>
        }
      />

      {selectedVehicleId && effData ? (
        <Card dark className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Fuel className="h-5 w-5 text-[#B91F35]" />
            <div>
              <p className="text-xs uppercase tracking-widest text-[#EDE4D9]/70">{effData.registrationNumber} Efficiency</p>
              <p className="text-lg font-bold">
                {effData.dataSufficient ? `${effData.efficiencyKmPerLitre} km/L` : 'Insufficient Data'}
              </p>
            </div>
          </div>
          <p className="text-xs text-[#EDE4D9]/75 max-w-lg">
            {effData.dataSufficient
              ? `${effData.validDistanceKm} km / ${effData.validFuelLitres} L (${effData.methodology})`
              : effData.reason}
          </p>
        </Card>
      ) : null}

      <DataTable
        columns={columns}
        data={data?.data || []}
        meta={data?.meta}
        isLoading={isLoading}
        error={error ? getErrorMessage(error) : null}
        onPageChange={setPage}
        filters={
          <Select
            value={selectedVehicleId}
            onChange={(e) => { setSelectedVehicleId(e.target.value); setPage(1); }}
            aria-label="Filter by vehicle"
          >
            <option value="">All vehicles</option>
            {(vehiclesRes?.data || []).map((v) => (
              <option key={v._id} value={v._id}>{v.registrationNumber} — {v.make}</option>
            ))}
          </Select>
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Submit Fuel Log">
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <Select label="Vehicle" error={errors.vehicleId?.message} {...register('vehicleId')}>
            <option value="">Select vehicle...</option>
            {(vehiclesRes?.data || []).map((v) => (
              <option key={v._id} value={v._id}>{v.registrationNumber} ({v.currentOdometer} km)</option>
            ))}
          </Select>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Litres" type="number" step="0.01" error={errors.quantityLitres?.message} {...register('quantityLitres')} />
            <Input label="Total Cost" type="number" step="0.01" error={errors.cost?.message} {...register('cost')} />
            <Input label="Odometer (km)" type="number" error={errors.odometer?.message} {...register('odometer')} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Fueled At" type="datetime-local" error={errors.fueledAt?.message} {...register('fueledAt')} />
            <Input label="Station / Supplier" error={errors.stationName?.message} {...register('stationName')} placeholder="Shell Corridor Depot" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={createMutation.isPending}>Submit Fuel Log</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
