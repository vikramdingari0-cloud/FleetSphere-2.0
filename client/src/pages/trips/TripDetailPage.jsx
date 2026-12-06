import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Play, XCircle } from 'lucide-react';
import { ROLES, TRIP_STATUS } from '@fleetsphere/shared/constants';
import { api, createIdempotencyKey, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Textarea } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { formatDateTime, formatNumber } from '../../utils/formatters.js';

export function TripDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [startOdometer, setStartOdometer] = useState('');
  const [endOdometer, setEndOdometer] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');
  const [checkpointNotes, setCheckpointNotes] = useState('');
  const [checkpointOdometer, setCheckpointOdometer] = useState('');
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustOdo, setAdjustOdo] = useState('');

  const { data: trip, isLoading, error } = useQuery({
    queryKey: ['trip', id],
    queryFn: async () => (await api.get(`/trips/${id}`)).data.data,
  });

  const refreshTrip = () => {
    queryClient.invalidateQueries({ queryKey: ['trip', id] });
    queryClient.invalidateQueries({ queryKey: ['trips'] });
  };

  const startMutation = useMutation({
    mutationFn: () =>
      api.post(
        `/trips/${id}/start`,
        { startOdometer: Number(startOdometer || trip.vehicleId?.currentOdometer || 0) },
        { headers: { 'Idempotency-Key': createIdempotencyKey('trip-start') } }
      ),
    onSuccess: () => {
      refreshTrip();
      pushToast({ title: 'Trip started', variant: 'success' });
    },
    onError: (err) => pushToast({ title: 'Cannot start trip', description: getErrorMessage(err), variant: 'error' }),
  });

  const completeMutation = useMutation({
    mutationFn: () =>
      api.post(
        `/trips/${id}/complete`,
        { endOdometer: Number(endOdometer), completionNotes },
        { headers: { 'Idempotency-Key': createIdempotencyKey('trip-complete') } }
      ),
    onSuccess: () => {
      refreshTrip();
      pushToast({ title: 'Trip completed & distance computed', variant: 'success' });
    },
    onError: (err) => pushToast({ title: 'Cannot complete trip', description: getErrorMessage(err), variant: 'error' }),
  });

  const checkpointMutation = useMutation({
    mutationFn: () =>
      api.post(`/trips/${id}/events`, {
        eventType: 'ODOMETER_CHECKPOINT',
        odometer: checkpointOdometer ? Number(checkpointOdometer) : undefined,
        notes: checkpointNotes,
      }),
    onSuccess: () => {
      refreshTrip();
      setCheckpointNotes('');
      setCheckpointOdometer('');
      pushToast({ title: 'Checkpoint logged', variant: 'success' });
    },
    onError: (err) => pushToast({ title: 'Checkpoint error', description: getErrorMessage(err), variant: 'error' }),
  });

  const cancelMutation = useMutation({
    mutationFn: () => api.post(`/trips/${id}/cancel`, { reason: 'Cancelled by operations' }),
    onSuccess: () => {
      refreshTrip();
      pushToast({ title: 'Trip cancelled', variant: 'success' });
    },
    onError: (err) => pushToast({ title: 'Cancel error', description: getErrorMessage(err), variant: 'error' }),
  });

  const adjustMutation = useMutation({
    mutationFn: () =>
      api.post(`/trips/${id}/adjust`, {
        reason: adjustReason,
        endOdometer: adjustOdo ? Number(adjustOdo) : undefined,
      }),
    onSuccess: () => {
      refreshTrip();
      setAdjustOpen(false);
      pushToast({ title: 'Auditable adjustment recorded', variant: 'success' });
    },
    onError: (err) => pushToast({ title: 'Adjustment rejected', description: getErrorMessage(err), variant: 'error' }),
  });

  if (isLoading) return <div className="h-48 animate-pulse rounded-2xl bg-[#EDE4D9]" />;
  if (error) return <p className="text-sm text-[#8F1428]">{getErrorMessage(error)}</p>;

  const canStart = [TRIP_STATUS.PLANNED, TRIP_STATUS.SCHEDULED].includes(trip.status);
  const canComplete = trip.status === TRIP_STATUS.IN_PROGRESS;
  const canCancel =
    [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER].includes(user?.role) &&
    ![TRIP_STATUS.COMPLETED, TRIP_STATUS.CANCELLED].includes(trip.status);
  const canAdjust =
    [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER].includes(user?.role) &&
    trip.status === TRIP_STATUS.COMPLETED;

  return (
    <div className="space-y-6">
      <Link to="/trips" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#303030] hover:text-[#B91F35]">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Trips
      </Link>

      <PageHeader
        eyebrow={trip.tripReference}
        title={`${trip.origin?.address} → ${trip.destination?.address}`}
        subtitle={`Vehicle: ${trip.vehicleId?.registrationNumber} • Driver: ${trip.driverId?.firstName} ${trip.driverId?.lastName}`}
        actions={
          <div className="flex items-center gap-2">
            <Badge status={trip.status} />
            {canCancel ? (
              <Button size="sm" variant="outline" loading={cancelMutation.isPending} onClick={() => cancelMutation.mutate()}>
                <XCircle className="h-3.5 w-3.5" />
                Cancel Trip
              </Button>
            ) : null}
            {canAdjust ? (
              <Button size="sm" variant="secondary" onClick={() => setAdjustOpen(true)}>
                Auditable Adjustment
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6 space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#303030]">Telemetry & Metrics</h3>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-[#303030]/70">Start Odometer</dt><dd className="font-mono">{formatNumber(trip.startOdometer, 'km')}</dd></div>
            <div className="flex justify-between"><dt className="text-[#303030]/70">End Odometer</dt><dd className="font-mono">{formatNumber(trip.endOdometer, 'km')}</dd></div>
            <div className="flex justify-between"><dt className="text-[#303030]/70">Actual Distance</dt><dd className="font-mono font-bold text-[#B91F35]">{formatNumber(trip.actualDistanceKm, 'km')}</dd></div>
            <div className="flex justify-between"><dt className="text-[#303030]/70">Planned Start</dt><dd className="text-xs">{formatDateTime(trip.plannedStartAt)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#303030]/70">Actual Start</dt><dd className="text-xs">{formatDateTime(trip.actualStartAt)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#303030]/70">Actual Completion</dt><dd className="text-xs">{formatDateTime(trip.actualCompletionAt)}</dd></div>
          </dl>
        </Card>

        <Card className="p-6 lg:col-span-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#303030]">Operational Controls</h3>

          {canStart ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 items-end">
              <Input
                label={`Starting Odometer (min ${trip.vehicleId?.currentOdometer ?? 0} km)`}
                type="number"
                value={startOdometer}
                onChange={(e) => setStartOdometer(e.target.value)}
                placeholder={String(trip.vehicleId?.currentOdometer ?? 0)}
              />
              <Button loading={startMutation.isPending} onClick={() => startMutation.mutate()}>
                <Play className="h-4 w-4" />
                Start Trip
              </Button>
            </div>
          ) : null}

          {canComplete ? (
            <div className="mt-4 space-y-5">
              <div className="grid gap-3 sm:grid-cols-3 items-end border-b border-[#151515]/10 pb-4">
                <Input
                  label="Checkpoint Odometer"
                  type="number"
                  value={checkpointOdometer}
                  onChange={(e) => setCheckpointOdometer(e.target.value)}
                />
                <Input
                  label="Checkpoint Notes"
                  value={checkpointNotes}
                  onChange={(e) => setCheckpointNotes(e.target.value)}
                  placeholder="Arrived intermediate hub"
                />
                <Button variant="outline" loading={checkpointMutation.isPending} onClick={() => checkpointMutation.mutate()}>
                  Log Checkpoint
                </Button>
              </div>

              <div className="space-y-3">
                <Input
                  label={`Ending Odometer (min ${trip.startOdometer} km)`}
                  type="number"
                  value={endOdometer}
                  onChange={(e) => setEndOdometer(e.target.value)}
                  placeholder={String((trip.startOdometer || 0) + 50)}
                />
                <Textarea
                  label="Completion Notes (Required)"
                  value={completionNotes}
                  onChange={(e) => setCompletionNotes(e.target.value)}
                  placeholder="Cargo delivered and signed off."
                />
                <Button loading={completeMutation.isPending} onClick={() => completeMutation.mutate()}>
                  <CheckCircle2 className="h-4 w-4" />
                  Complete Trip
                </Button>
              </div>
            </div>
          ) : null}

          {trip.status === TRIP_STATUS.COMPLETED ? (
            <div className="mt-4 rounded-xl bg-[#EDE4D9]/60 p-4 text-xs">
              <p className="font-semibold">Completion Notes</p>
              <p className="mt-1">{trip.completionNotes || '—'}</p>
            </div>
          ) : null}
        </Card>
      </div>

      <Card>
        <CardHeader title="Trip Event Timeline" subtitle="Chronological journey checkpoints and transitions" />
        <div className="divide-y divide-[#151515]/8">
          {(trip.events || []).map((ev) => (
            <div key={ev._id} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 text-xs">
              <div>
                <p className="font-semibold">{ev.eventType.replaceAll('_', ' ')}</p>
                <p className="text-[#303030]/75">{ev.notes || ev.location?.address || '—'}</p>
              </div>
              <div className="text-right font-mono">
                {ev.odometer != null ? <p>{formatNumber(ev.odometer, 'km')}</p> : null}
                <p className="text-[#303030]/65">{formatDateTime(ev.occurredAt)}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Modal open={adjustOpen} onClose={() => setAdjustOpen(false)} title="Auditable Trip Adjustment">
        <div className="space-y-4">
          <Input label="Corrected End Odometer" type="number" value={adjustOdo} onChange={(e) => setAdjustOdo(e.target.value)} placeholder={String(trip.endOdometer)} />
          <Textarea label="Mandatory Audit Reason" value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="Odometer digit transcription fix" />
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setAdjustOpen(false)}>Cancel</Button>
            <Button loading={adjustMutation.isPending} onClick={() => adjustMutation.mutate()}>Record Adjustment</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
