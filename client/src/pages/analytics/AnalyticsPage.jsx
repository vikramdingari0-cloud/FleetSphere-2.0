import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, DollarSign, Fuel, Gauge } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { PageHeader, StatCard } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { formatCurrency, formatNumber } from '../../utils/formatters.js';

export function AnalyticsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['analytics', 'full', from, to],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      return (await api.get(`/analytics/overview?${params.toString()}`)).data.data;
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operational Intelligence"
        title="Fleet Analytics"
        subtitle="MongoDB aggregation metrics derived strictly from verified operational and financial records."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
          </div>
        }
      />

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-2xl bg-[#EDE4D9]" />
      ) : error ? (
        <p className="text-sm text-[#8F1428]">{getErrorMessage(error)}</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Fleet Utilization" value={data.vehicles.utilizationRatePct != null ? `${data.vehicles.utilizationRatePct}%` : '—'} hint={`${data.vehicles.availabilityRatePct ?? '—'}% available`} icon={Activity} accent />
            <StatCard label="Trip Completion Rate" value={data.trips.completionRatePct != null ? `${data.trips.completionRatePct}%` : '—'} hint={`${data.trips.delayedTrips} delayed trips`} icon={Gauge} />
            <StatCard label="Fuel Efficiency" value={data.fuel.efficiencyKmPerLitre != null ? `${data.fuel.efficiencyKmPerLitre} km/L` : 'Insufficient Data'} hint={`${data.fuel.totalLitres} L consumed`} icon={Fuel} />
            <StatCard label="Cost Per Kilometer" value={data.financials.costPerKilometer != null ? formatCurrency(data.financials.costPerKilometer) : '—'} hint={formatCurrency(data.financials.totalQualifyingOperationalCost)} icon={DollarSign} />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader title="Monthly Expenditure Comparison" subtitle="Fuel, Maintenance, and Approved Expenses" />
              <div className="h-72 p-5">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlyOperationalExpenditure || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EDE4D9" />
                    <XAxis dataKey="month" stroke="#303030" fontSize={11} />
                    <YAxis stroke="#303030" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#151515', border: '1px solid #303030', color: '#FFFCF7', borderRadius: 12 }} />
                    <Legend />
                    <Bar dataKey="fuel" name="Fuel" fill="#151515" />
                    <Bar dataKey="maintenance" name="Maintenance" fill="#303030" />
                    <Bar dataKey="expenses" name="Approved Expenses" fill="#B91F35" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader title="Driver Activity Leaderboard" subtitle="Completed trips and verified distance" />
              <div className="divide-y divide-[#151515]/8">
                {(data.driverActivity || []).length === 0 ? (
                  <p className="p-6 text-xs text-[#303030]/70">No completed driver trips in period.</p>
                ) : (data.driverActivity || []).map((drv) => (
                  <div key={drv.driverId} className="flex items-center justify-between px-6 py-3 text-xs">
                    <div>
                      <p className="font-semibold">{drv.name}</p>
                      <p className="font-mono text-[#303030]/70">{drv.employeeCode || '—'}</p>
                    </div>
                    <div className="text-right font-mono">
                      <p className="font-bold text-[#B91F35]">{formatNumber(drv.totalDistanceKm, 'km')}</p>
                      <p className="text-[#303030]/70">{drv.completedTrips} trips</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader title="Branch Performance Matrix" />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#EDE4D9]/60 uppercase tracking-wider text-[#303030]">
                  <tr>
                    <th className="px-6 py-3">Branch</th>
                    <th className="px-6 py-3">Vehicles</th>
                    <th className="px-6 py-3">Completed Trips</th>
                    <th className="px-6 py-3">Distance</th>
                    <th className="px-6 py-3">Approved Expenses</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#151515]/8">
                  {(data.branchPerformance || []).map((b) => (
                    <tr key={b.branchId}>
                      <td className="px-6 py-3 font-semibold">{b.name} ({b.code})</td>
                      <td className="px-6 py-3 font-mono">{b.vehicleCount}</td>
                      <td className="px-6 py-3 font-mono">{b.completedTrips}</td>
                      <td className="px-6 py-3 font-mono">{formatNumber(b.totalDistanceKm, 'km')}</td>
                      <td className="px-6 py-3 font-mono">{formatCurrency(b.approvedExpenditure)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#B91F35]">Documented Calculation Methodology</h3>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2 text-xs">
              {Object.entries(data.calculationMethodology || {}).map(([k, desc]) => (
                <div key={k} className="rounded-xl bg-[#F6F0E7] p-3">
                  <dt className="font-mono font-semibold text-[#151515]">{k}</dt>
                  <dd className="mt-1 text-[#303030]/80">{desc}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </>
      )}
    </div>
  );
}
