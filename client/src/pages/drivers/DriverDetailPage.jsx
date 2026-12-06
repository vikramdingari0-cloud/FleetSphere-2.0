import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { formatDate } from '../../utils/formatters.js';

export function DriverDetailPage() {
  const { id } = useParams();

  const { data, isLoading, error } = useQuery({
    queryKey: ['driver', id, 'history'],
    queryFn: async () => (await api.get(`/drivers/${id}/history`)).data.data,
  });

  if (isLoading) return <div className="h-48 animate-pulse rounded-2xl bg-[#EDE4D9]" />;
  if (error) return <p className="text-sm text-[#8F1428]">{getErrorMessage(error)}</p>;

  const { driver, eligibility, assignments = [], trips = [], incidents = [] } = data;

  return (
    <div className="space-y-6">
      <Link to="/drivers" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#303030] hover:text-[#B91F35]">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Drivers
      </Link>

      <PageHeader
        eyebrow={driver.employeeCode}
        title={`${driver.firstName} ${driver.lastName}`}
        subtitle={`Branch: ${driver.branchId?.name || '—'} • License: ${driver.licenseNumber}`}
        actions={<Badge status={driver.employmentStatus} />}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-[#303030]">Driver Credentials & Eligibility</h3>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-[#303030]/70">License Classes</dt><dd className="font-mono">{(driver.licenseClasses || []).join(', ')}</dd></div>
            <div className="flex justify-between"><dt className="text-[#303030]/70">License Expiry</dt><dd>{formatDate(driver.licenseExpiry)}</dd></div>
            <div className="flex justify-between"><dt className="text-[#303030]/70">Dispatch Eligible</dt><dd><Badge status={eligibility?.eligible ? 'ACTIVE' : 'SUSPENDED'} label={eligibility?.eligible ? 'ELIGIBLE' : 'INELIGIBLE'} /></dd></div>
            <div className="flex justify-between"><dt className="text-[#303030]/70">Emergency Contact</dt><dd>{driver.emergencyContact?.name ? `${driver.emergencyContact.name} (${driver.emergencyContact.phone})` : '—'}</dd></div>
          </dl>
          {!eligibility?.eligible && eligibility?.reasons?.length ? (
            <div className="rounded-xl border border-[#B91F35]/40 bg-[#F7E3E5] p-3 text-xs text-[#8F1428]">
              {eligibility.reasons.join('; ')}
            </div>
          ) : null}
        </Card>

        <Card>
          <CardHeader title="Recent Assignments & Incidents" />
          <div className="divide-y divide-[#151515]/8">
            {assignments.map((a) => (
              <div key={a._id} className="flex items-center justify-between px-5 py-3 text-xs">
                <div>
                  <p className="font-semibold">{a.purpose}</p>
                  <p className="text-[#303030]/70">{a.vehicleId?.registrationNumber} &bull; {formatDate(a.startTime)}</p>
                </div>
                <Badge status={a.status} />
              </div>
            ))}
            {incidents.map((inc) => (
              <div key={inc._id} className="flex items-center justify-between px-5 py-3 text-xs">
                <div>
                  <p className="font-semibold text-[#8F1428]">{inc.title}</p>
                  <p className="text-[#303030]/70">{inc.category} &bull; {formatDate(inc.occurredAt)}</p>
                </div>
                <Badge status={inc.status} />
              </div>
            ))}
            {assignments.length === 0 && incidents.length === 0 && trips.length === 0 ? (
              <p className="p-5 text-xs text-[#303030]/70">No assignments or incident history recorded.</p>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
