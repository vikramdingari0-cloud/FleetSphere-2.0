import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { ROLES, VEHICLE_TRANSITIONS } from '@fleetsphere/shared/constants';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Select, Input } from '../../components/ui/Input.jsx';
import { formatCurrency, formatDate, formatNumber } from '../../utils/formatters.js';

export function VehicleDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [nextStatus, setNextStatus] = useState('');
  const [reason, setReason] = useState('');

  const canManage = [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER].includes(user?.role);

  const { data, isLoading, error } = useQuery({
    queryKey: ['vehicle', id, 'history'],
    queryFn: async () => (await api.get(`/vehicles/${id}/history`)).data.data,
  });

  const { data: effRes } = useQuery({
    queryKey: ['fuel', 'efficiency', id],
    queryFn: async () => (await api.get(`/fuel/efficiency/${id}`)).data.data,
  });

  const statusMutation = useMutation({
    mutationFn: () => api.post(`/vehicles/${id}/status`, { status: nextStatus, reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vehicle', id] });
      pushToast({ title: 'Vehicle status updated', variant: 'success' });
      setNextStatus('');
      setReason('');
    },
    onError: (err) => pushToast({ title: 'Transition rejected', description: getErrorMessage(err), variant: 'error' }),
  });

  if (isLoading) return <div className="h-48 animate-pulse rounded-2xl bg-[#EDE4D9]" />;
  if (error) return <p className="text-sm text-[#8F1428]">{getErrorMessage(error)}</p>;

  const { vehicle, assignments = [], trips = [], maintenance = [], fuel = [] } = data;
  const allowedNext = VEHICLE_TRANSITIONS[vehicle.status] || [];

  return (
    <div className="space-y-6">
      <Link to="/vehicles" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#303030] hover:text-[#B91F35]">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Vehicles
      </Link>

      <PageHeader
        eyebrow={vehicle.registrationNumber}
        title={`${vehicle.year} ${vehicle.make} ${vehicle.model}`}
        subtitle={`${vehicle.vehicleType} • ${vehicle.fuelType} • Branch: ${vehicle.branchId?.name || '—'}`}
        actions={<Badge status={vehicle.status} />}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6 space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-[#303030]">Specifications & Telemetry</h3>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-[#303030]/70">Odometer</dt><dd className="font-mono font-semibold">{formatNumber(vehicle.currentOdometer, 'km')}</dd></div>
            <div className="flex justify-between"><dt className="text-[#303030]/70">VIN</dt><dd className="font-mono text-xs">{vehicle.vin || '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-[#303030]/70">Capacity</dt><dd className="font-mono">{formatNumber(vehicle.capacityKg, 'kg')}</dd></div>
            <div className="flex justify-between"><dt className="text-[#303030]/70">Insurance Expiry</dt><dd>{formatDate(vehicle.insuranceExpiry)}</dd></div>
            <div className="flex justify-between">
              <dt className="text-[#303030]/70">Fuel Efficiency</dt>
              <dd className="font-mono font-semibold text-[#B91F35]">
                {effRes?.dataSufficient ? `${effRes.efficiencyKmPerLitre} km/L` : 'Insufficient data'}
              </dd>
            </div>
          </dl>
        </Card>

        {canManage ? (
          <Card className="p-6 lg:col-span-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-[#303030]">Lifecycle Status Transition</h3>
            <p className="mt-1 text-xs text-[#303030]/75">Allowed transitions from {vehicle.status}: {allowedNext.join(', ') || 'None (Terminal)'}</p>
            {allowedNext.length > 0 ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-3 items-end">
                <Select label="Target Status" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                  <option value="">Select transition...</option>
                  {allowedNext.map((s) => <option key={s} value={s}>{s}</option>)}
                </Select>
                <Input label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional audit note" />
                <Button disabled={!nextStatus} loading={statusMutation.isPending} onClick={() => statusMutation.mutate()}>
                  Apply Transition
                </Button>
              </div>
            ) : null}
          </Card>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Recent Trips" />
          <div className="divide-y divide-[#151515]/8">
            {trips.length === 0 ? <p className="p-5 text-xs text-[#303030]/70">No trips recorded.</p> : trips.map((t) => (
              <Link key={t._id} to={`/trips/${t._id}`} className="flex items-center justify-between px-5 py-3 hover:bg-[#F6F0E7]/60">
                <div>
                  <p className="font-mono text-xs font-semibold text-[#B91F35]">{t.tripReference}</p>
                  <p className="text-xs">{t.origin?.address} &rarr; {t.destination?.address}</p>
                </div>
                <Badge status={t.status} />
              </Link>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Maintenance & Fuel History" />
          <div className="divide-y divide-[#151515]/8">
            {maintenance.map((m) => (
              <div key={m._id} className="flex items-center justify-between px-5 py-3 text-xs">
                <div>
                  <p className="font-semibold">{m.title}</p>
                  <p className="text-[#303030]/70">{m.maintenanceType} &bull; {formatDate(m.scheduledDate)}</p>
                </div>
                <div className="text-right">
                  <Badge status={m.status} />
                  <p className="mt-1 font-mono">{formatCurrency(m.cost)}</p>
                </div>
              </div>
            ))}
            {fuel.slice(0, 5).map((f) => (
              <div key={f._id} className="flex items-center justify-between px-5 py-3 text-xs">
                <div>
                  <p className="font-semibold">Fuel Refill &bull; {f.stationName}</p>
                  <p className="text-[#303030]/70">{formatDate(f.fueledAt)} &bull; {formatNumber(f.odometer, 'km')}</p>
                </div>
                <span className="font-mono font-semibold">{f.quantityLitres} L ({formatCurrency(f.cost)})</span>
              </div>
            ))}
            {maintenance.length === 0 && fuel.length === 0 && assignments.length === 0 ? (
              <p className="p-5 text-xs text-[#303030]/70">No service or fuel logs yet.</p>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
