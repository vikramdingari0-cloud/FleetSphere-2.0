import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Building2,
  Car,
  ClipboardCheck,
  DollarSign,
  Fuel,
  Gauge,
  Route,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { ROLES } from '@fleetsphere/shared/constants';
import { useAuth } from '../../app/AuthContext.jsx';
import { api } from '../../services/api.js';
import { PageHeader, StatCard } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { formatCurrency, formatDateTime, formatNumber } from '../../utils/formatters.js';

function SuperAdminDashboard({ analytics }) {
  const { data: orgsRes } = useQuery({
    queryKey: ['organizations', 'dashboard'],
    queryFn: async () => (await api.get('/organizations?limit=5')).data,
  });
  const { data: auditsRes } = useQuery({
    queryKey: ['audit-logs', 'dashboard'],
    queryFn: async () => (await api.get('/audit-logs?limit=6')).data,
  });

  const orgs = orgsRes?.data || [];
  const audits = auditsRes?.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SUPER_ADMIN"
        title="Platform Control Center"
        subtitle="Cross-organization governance, tenant provisioning, and security audit telemetry."
        actions={
          <Link to="/organizations">
            <Button>Manage Organizations</Button>
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Organizations" value={orgsRes?.meta?.total ?? '—'} hint="Active tenant workspaces" icon={Building2} accent />
        <StatCard label="Fleet Assets" value={analytics?.vehicles?.total ?? 0} hint={`${analytics?.vehicles?.byStatus?.ON_TRIP ?? 0} actively on trip`} icon={Car} />
        <StatCard label="Completed Distance" value={formatNumber(analytics?.trips?.totalDistanceKm ?? 0, 'km')} hint={`${analytics?.trips?.completedTrips ?? 0} trips completed`} icon={Route} />
        <StatCard label="Platform Cost / km" value={analytics?.financials?.costPerKilometer != null ? formatCurrency(analytics.financials.costPerKilometer) : '—'} hint="Aggregated operating ratio" icon={DollarSign} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Tenant Organizations"
            subtitle="Provisioned organizations on FleetSphere"
            action={<Link to="/organizations" className="text-xs font-semibold text-[#B91F35] hover:underline">View all</Link>}
          />
          <div className="divide-y divide-[#151515]/8">
            {orgs.map((org) => (
              <div key={org._id} className="flex items-center justify-between px-6 py-3.5">
                <div>
                  <p className="text-sm font-semibold">{org.name}</p>
                  <p className="font-mono text-xs text-[#303030]/70">{org.code} &bull; {org.contactEmail}</p>
                </div>
                <Badge status={org.isActive ? 'ACTIVE' : 'INACTIVE'} />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Recent Platform Audit Stream"
            subtitle="Immutable security and operational events"
            action={<Link to="/audit-logs" className="text-xs font-semibold text-[#B91F35] hover:underline">Full trail</Link>}
          />
          <div className="divide-y divide-[#151515]/8">
            {audits.map((log) => (
              <div key={log._id} className="flex items-center justify-between gap-4 px-6 py-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{log.action}</p>
                  <p className="truncate text-[11px] text-[#303030]/70">
                    {log.actorEmail || 'System'} &bull; {log.resourceType}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-[#303030]/65">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function FleetManagerDashboard({ analytics }) {
  const { data: remindersRes } = useQuery({
    queryKey: ['maintenance', 'reminders'],
    queryFn: async () => (await api.get('/maintenance/reminders')).data,
  });
  const reminders = remindersRes?.data || [];

  const statusData = Object.entries(analytics?.vehicles?.byStatus || {}).map(([name, count]) => ({
    status: name.replaceAll('_', ' '),
    count,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="FLEET_MANAGER"
        title="Fleet Operations Center"
        subtitle="Real-time operational health, utilization, and dispatch velocity across all branches."
        actions={
          <div className="flex gap-2.5">
            <Link to="/assignments"><Button variant="secondary">New Assignment</Button></Link>
            <Link to="/trips"><Button>Dispatch Trip</Button></Link>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Fleet Availability"
          value={analytics?.vehicles?.availabilityRatePct != null ? `${analytics.vehicles.availabilityRatePct}%` : '—'}
          hint={`${analytics?.vehicles?.eligible ?? 0} eligible of ${analytics?.vehicles?.total ?? 0} total`}
          icon={Car}
          accent
        />
        <StatCard
          label="Active Trips"
          value={analytics?.trips?.activeTrips ?? 0}
          hint={`${analytics?.trips?.completionRatePct ?? '—'}% completion rate`}
          icon={Route}
        />
        <StatCard
          label="Fuel Efficiency"
          value={analytics?.fuel?.efficiencyKmPerLitre != null ? `${analytics.fuel.efficiencyKmPerLitre} km/L` : 'Insufficient Data'}
          hint={formatCurrency(analytics?.fuel?.totalExpenditure ?? 0)}
          icon={Fuel}
        />
        <StatCard
          label="Cost Per Kilometer"
          value={analytics?.financials?.costPerKilometer != null ? formatCurrency(analytics.financials.costPerKilometer) : '—'}
          hint={`${formatNumber(analytics?.trips?.totalDistanceKm ?? 0, 'km')} logged`}
          icon={Gauge}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader title="Monthly Operational Expenditure" subtitle="Approved expenses, fuel, and maintenance (6 months)" />
          <div className="h-72 p-5">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics?.monthlyOperationalExpenditure || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDE4D9" />
                <XAxis dataKey="month" stroke="#303030" fontSize={11} />
                <YAxis stroke="#303030" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#151515', border: '1px solid #303030', color: '#FFFCF7', borderRadius: 12 }} />
                <Area type="monotone" dataKey="total" name="Total Spend" stroke="#B91F35" fill="#F7E3E5" strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader title="Fleet Lifecycle Distribution" subtitle="Current vehicle status counts" />
          <div className="h-72 p-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusData} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDE4D9" />
                <XAxis type="number" stroke="#303030" fontSize={11} allowDecimals={false} />
                <YAxis type="category" dataKey="status" stroke="#303030" fontSize={10} width={90} />
                <Tooltip contentStyle={{ backgroundColor: '#151515', border: '1px solid #303030', color: '#FFFCF7', borderRadius: 12 }} />
                <Bar dataKey="count" name="Vehicles" fill="#151515" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Maintenance & Compliance Reminders"
          subtitle="Date-based and odometer-based thresholds"
          action={<Link to="/maintenance" className="text-xs font-semibold text-[#B91F35] hover:underline">Open Maintenance</Link>}
        />
        {reminders.length === 0 ? (
          <p className="px-6 py-6 text-sm text-[#303030]/75">All vehicles are within service and compliance intervals.</p>
        ) : (
          <div className="divide-y divide-[#151515]/8">
            {reminders.slice(0, 6).map((rem, i) => (
              <div key={i} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5">
                <div>
                  <p className="text-sm font-semibold">{rem.registrationNumber} &mdash; {rem.message}</p>
                  <p className="text-xs text-[#303030]/70">{rem.type.replaceAll('_', ' ')}</p>
                </div>
                <Badge status={rem.overdue ? 'CRITICAL' : 'MAINTENANCE'} label={rem.overdue ? 'OVERDUE' : 'DUE SOON'} />
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function BranchManagerDashboard({ analytics }) {
  const { data: tripsRes } = useQuery({
    queryKey: ['trips', 'branch-dashboard'],
    queryFn: async () => (await api.get('/trips?limit=5')).data,
  });
  const trips = tripsRes?.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="BRANCH_MANAGER"
        title="Branch Operations"
        subtitle="Authorized branch fleet readiness, active dispatches, and local compliance."
        actions={
          <div className="flex gap-2.5">
            <Link to="/vehicles"><Button variant="outline">Branch Vehicles</Button></Link>
            <Link to="/assignments"><Button>Assign Vehicle</Button></Link>
          </div>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Branch Vehicles" value={analytics?.vehicles?.total ?? 0} hint={`${analytics?.vehicles?.byStatus?.AVAILABLE ?? 0} available`} icon={Car} accent />
        <StatCard label="Active Trips" value={analytics?.trips?.activeTrips ?? 0} hint={`${analytics?.trips?.scheduledTrips ?? 0} scheduled`} icon={Route} />
        <StatCard label="In Maintenance" value={analytics?.vehicles?.byStatus?.MAINTENANCE ?? 0} hint={`${analytics?.vehicles?.downtimeHours ?? 0} hrs downtime`} icon={Wrench} />
        <StatCard label="Open Incidents" value={(analytics?.incidents?.REPORTED ?? 0) + (analytics?.incidents?.UNDER_INVESTIGATION ?? 0)} hint="Branch incident queue" icon={AlertTriangle} />
      </div>

      <Card>
        <CardHeader
          title="Recent Branch Trips"
          action={<Link to="/trips" className="text-xs font-semibold text-[#B91F35] hover:underline">Manage Trips</Link>}
        />
        <div className="divide-y divide-[#151515]/8">
          {trips.length === 0 ? (
            <p className="px-6 py-6 text-sm text-[#303030]/75">No trips logged for this branch yet.</p>
          ) : trips.map((t) => (
            <Link key={t._id} to={`/trips/${t._id}`} className="flex items-center justify-between px-6 py-3.5 hover:bg-[#F6F0E7]/60">
              <div>
                <p className="font-mono text-xs font-semibold text-[#B91F35]">{t.tripReference}</p>
                <p className="text-sm font-medium">{t.origin?.address} &rarr; {t.destination?.address}</p>
              </div>
              <Badge status={t.status} />
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}

function DriverDashboard() {
  const { data: tripsRes } = useQuery({
    queryKey: ['trips', 'driver-dashboard'],
    queryFn: async () => (await api.get('/trips?limit=5')).data,
  });
  const { data: assignRes } = useQuery({
    queryKey: ['assignments', 'driver-dashboard'],
    queryFn: async () => (await api.get('/assignments?limit=5')).data,
  });

  const trips = tripsRes?.data || [];
  const activeTrip = trips.find((t) => t.status === 'IN_PROGRESS') || trips.find((t) => t.status === 'SCHEDULED' || t.status === 'PLANNED');
  const activeAssignment = (assignRes?.data || []).find((a) => a.status === 'ACTIVE' || a.status === 'SCHEDULED');

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="DRIVER"
        title="My Journey"
        subtitle="Mobile-first trip command, vehicle telemetry, and field submissions."
      />

      {activeTrip ? (
        <Card dark className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-[#B91F35]">
                {activeTrip.tripReference}
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-[#FFFCF7]">
                {activeTrip.origin?.address} &rarr; {activeTrip.destination?.address}
              </h2>
              <p className="mt-1 text-xs text-[#EDE4D9]/75">
                Vehicle: {activeTrip.vehicleId?.registrationNumber} ({activeTrip.vehicleId?.make} {activeTrip.vehicleId?.model})
              </p>
            </div>
            <Badge status={activeTrip.status} />
          </div>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link to={`/trips/${activeTrip._id}`}>
              <Button>Open Trip Controls</Button>
            </Link>
            <Link to="/fleet-map">
              <Button variant="outline">View Route Map</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <Card className="p-6">
          <p className="text-sm font-semibold">No active trip assigned right now</p>
          <p className="mt-1 text-xs text-[#303030]/75">Check your scheduled assignments or review completed trips.</p>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Link to="/fuel" className="rounded-2xl border border-[#151515]/10 bg-[#FFFCF7] p-4 hover:border-[#B91F35]">
          <Fuel className="h-5 w-5 text-[#B91F35]" />
          <p className="mt-2 text-sm font-semibold">Log Fuel</p>
          <p className="text-[11px] text-[#303030]/70">Odometer & receipt</p>
        </Link>
        <Link to="/expenses" className="rounded-2xl border border-[#151515]/10 bg-[#FFFCF7] p-4 hover:border-[#B91F35]">
          <DollarSign className="h-5 w-5 text-[#B91F35]" />
          <p className="mt-2 text-sm font-semibold">Submit Expense</p>
          <p className="text-[11px] text-[#303030]/70">Tolls & allowances</p>
        </Link>
        <Link to="/incidents" className="rounded-2xl border border-[#151515]/10 bg-[#FFFCF7] p-4 hover:border-[#B91F35]">
          <AlertTriangle className="h-5 w-5 text-[#B91F35]" />
          <p className="mt-2 text-sm font-semibold">Report Incident</p>
          <p className="text-[11px] text-[#303030]/70">Safety & road events</p>
        </Link>
        <Link to="/drivers" className="rounded-2xl border border-[#151515]/10 bg-[#FFFCF7] p-4 hover:border-[#B91F35]">
          <ShieldCheck className="h-5 w-5 text-[#B91F35]" />
          <p className="mt-2 text-sm font-semibold">My License</p>
          <p className="text-[11px] text-[#303030]/70">Eligibility & profile</p>
        </Link>
      </div>

      {activeAssignment ? (
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#303030]/70">Assigned Vehicle</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-base font-bold">
                {activeAssignment.vehicleId?.make} {activeAssignment.vehicleId?.model}
              </p>
              <p className="font-mono text-xs text-[#B91F35]">
                {activeAssignment.vehicleId?.registrationNumber} &bull; {activeAssignment.purpose}
              </p>
            </div>
            <Badge status={activeAssignment.status} />
          </div>
        </Card>
      ) : null}
    </div>
  );
}

function FinanceOfficerDashboard({ analytics }) {
  const { data: pendingRes } = useQuery({
    queryKey: ['expenses', 'pending-dashboard'],
    queryFn: async () => (await api.get('/expenses?status=SUBMITTED&limit=6')).data,
  });
  const pendingExpenses = pendingRes?.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="FINANCE_OFFICER"
        title="Financial Control Center"
        subtitle="Expense governance, cost-per-kilometer analysis, and expenditure auditing."
        actions={
          <div className="flex gap-2.5">
            <Link to="/reports"><Button variant="outline">Export Reports</Button></Link>
            <Link to="/expenses"><Button>Review Expense Queue</Button></Link>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pending Approvals" value={analytics?.expenses?.pendingCount ?? 0} hint={formatCurrency(analytics?.expenses?.SUBMITTED ?? 0)} icon={ClipboardCheck} accent />
        <StatCard label="Approved Expenses" value={formatCurrency(analytics?.expenses?.APPROVED ?? 0)} hint="Verified operating claims" icon={DollarSign} />
        <StatCard label="Fuel Expenditure" value={formatCurrency(analytics?.fuel?.totalExpenditure ?? 0)} hint={`${analytics?.fuel?.totalLitres ?? 0} litres`} icon={Fuel} />
        <StatCard label="Maintenance Spend" value={formatCurrency(analytics?.maintenance?.totalExpenditure ?? 0)} hint={analytics?.financials?.costPerKilometer != null ? `${formatCurrency(analytics.financials.costPerKilometer)} / km` : 'No km logged'} icon={Wrench} />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader title="Monthly Expenditure Breakdown" subtitle="Fuel, maintenance, and approved expenses" />
          <div className="h-72 p-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics?.monthlyOperationalExpenditure || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDE4D9" />
                <XAxis dataKey="month" stroke="#303030" fontSize={11} />
                <YAxis stroke="#303030" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#151515', border: '1px solid #303030', color: '#FFFCF7', borderRadius: 12 }} />
                <Bar dataKey="fuel" name="Fuel" stackId="a" fill="#151515" />
                <Bar dataKey="maintenance" name="Maintenance" stackId="a" fill="#303030" />
                <Bar dataKey="expenses" name="Expenses" stackId="a" fill="#B91F35" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader
            title="Awaiting Finance Decision"
            action={<Link to="/expenses" className="text-xs font-semibold text-[#B91F35] hover:underline">Open Queue</Link>}
          />
          <div className="divide-y divide-[#151515]/8">
            {pendingExpenses.length === 0 ? (
              <p className="px-6 py-8 text-sm text-[#303030]/75">No pending expense submissions.</p>
            ) : pendingExpenses.map((exp) => (
              <div key={exp._id} className="flex items-center justify-between px-6 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{exp.description}</p>
                  <p className="text-xs text-[#303030]/70">{exp.category} &bull; {exp.submittedBy?.firstName} {exp.submittedBy?.lastName}</p>
                </div>
                <span className="font-mono text-sm font-bold text-[#B91F35] tabular-nums">
                  {formatCurrency(exp.amount, exp.currency)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();

  const { data: analyticsRes, isLoading } = useQuery({
    queryKey: ['analytics', 'overview', user?.role],
    queryFn: async () => (await api.get('/analytics/overview')).data,
    enabled: Boolean(user && user.role !== ROLES.DRIVER),
  });

  if (user?.role === ROLES.DRIVER) {
    return <DriverDashboard />;
  }

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-10 w-64 rounded-xl bg-[#EDE4D9]" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[...Array(4)].map((_, i) => <div key={i} className="h-32 rounded-2xl bg-[#EDE4D9]" />)}
        </div>
      </div>
    );
  }

  const analytics = analyticsRes?.data;

  switch (user?.role) {
    case ROLES.SUPER_ADMIN:
      return <SuperAdminDashboard analytics={analytics} />;
    case ROLES.BRANCH_MANAGER:
      return <BranchManagerDashboard analytics={analytics} />;
    case ROLES.FINANCE_OFFICER:
      return <FinanceOfficerDashboard analytics={analytics} />;
    case ROLES.FLEET_MANAGER:
    default:
      return <FleetManagerDashboard analytics={analytics} />;
  }
}
