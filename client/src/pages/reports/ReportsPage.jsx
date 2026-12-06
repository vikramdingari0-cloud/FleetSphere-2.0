import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { formatCurrency, formatDateTime, formatNumber } from '../../utils/formatters.js';

export function ReportsPage() {
  const { pushToast } = useToast();

  const { data, isLoading, error } = useQuery({
    queryKey: ['reports', 'operational'],
    queryFn: async () => (await api.get('/analytics/reports')).data.data,
  });

  async function downloadCsv() {
    try {
      const res = await api.get('/analytics/reports?format=csv', { responseType: 'blob' });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'fleetsphere-operational-report.csv';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      pushToast({ title: 'Export failed', description: getErrorMessage(err), variant: 'error' });
    }
  }

  function downloadJson() {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fleetsphere-operational-report.json';
    a.click();
    window.URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Executive Reporting"
        title="Operational & Financial Reports"
        subtitle="Audit-ready report summaries exportable to CSV and JSON."
        actions={
          <div className="flex gap-2.5">
            <Button variant="outline" onClick={downloadJson} disabled={!data}>
              <Download className="h-4 w-4" /> Export JSON
            </Button>
            <Button onClick={downloadCsv} disabled={!data}>
              <FileSpreadsheet className="h-4 w-4" /> Export CSV
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-[#EDE4D9]" />
      ) : error ? (
        <p className="text-sm text-[#8F1428]">{getErrorMessage(error)}</p>
      ) : (
        <Card>
          <CardHeader
            title="Executive Summary Snapshot"
            subtitle={`Generated ${formatDateTime(data.generatedAt)} by ${data.generatedBy?.email}`}
          />
          <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3 text-sm">
            <div className="rounded-xl bg-[#F6F0E7] p-4"><p className="text-xs text-[#303030]/70">Active Drivers</p><p className="mt-1 font-mono text-xl font-bold">{data.activeDriverCount}</p></div>
            <div className="rounded-xl bg-[#F6F0E7] p-4"><p className="text-xs text-[#303030]/70">Authorized Branches</p><p className="mt-1 font-mono text-xl font-bold">{data.branchCount}</p></div>
            <div className="rounded-xl bg-[#F6F0E7] p-4"><p className="text-xs text-[#303030]/70">Completed Distance</p><p className="mt-1 font-mono text-xl font-bold">{formatNumber(data.trips.totalDistanceKm, 'km')}</p></div>
            <div className="rounded-xl bg-[#F6F0E7] p-4"><p className="text-xs text-[#303030]/70">Fuel Expenditure</p><p className="mt-1 font-mono text-xl font-bold">{formatCurrency(data.fuel.totalExpenditure)}</p></div>
            <div className="rounded-xl bg-[#F6F0E7] p-4"><p className="text-xs text-[#303030]/70">Maintenance Spend</p><p className="mt-1 font-mono text-xl font-bold">{formatCurrency(data.maintenance.totalExpenditure)}</p></div>
            <div className="rounded-xl bg-[#F6F0E7] p-4"><p className="text-xs text-[#303030]/70">Qualifying Total Cost</p><p className="mt-1 font-mono text-xl font-bold text-[#B91F35]">{formatCurrency(data.financials.totalQualifyingOperationalCost)}</p></div>
          </div>
        </Card>
      )}
    </div>
  );
}
