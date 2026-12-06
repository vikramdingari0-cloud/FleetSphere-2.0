import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, getErrorMessage } from '../../services/api.js';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { formatDateTime } from '../../utils/formatters.js';

export function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['audit-logs', page, search],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search) params.set('search', search);
      return (await api.get(`/audit-logs?${params.toString()}`)).data;
    },
  });

  const columns = [
    {
      key: 'action',
      label: 'Event',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-bold text-[#B91F35]">{row.action}</p>
          <p className="text-[11px] text-[#303030]/75">{row.resourceType} &bull; {row.resourceId || '—'}</p>
        </div>
      ),
    },
    {
      key: 'actor',
      label: 'Actor',
      render: (row) => (
        <div>
          <p className="text-xs font-semibold">{row.actorEmail || 'System'}</p>
          {row.actorRole ? <Badge status={row.actorRole} label={row.actorRole} /> : null}
        </div>
      ),
    },
    {
      key: 'correlationId',
      label: 'Correlation ID',
      render: (row) => <span className="font-mono text-[11px] text-[#303030]/75">{row.correlationId || '—'}</span>,
    },
    { key: 'createdAt', label: 'Timestamp', render: (row) => <span className="text-xs">{formatDateTime(row.createdAt)}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Security & Compliance"
        title="Audit Logs"
        subtitle="Immutable record of authentication, dispatch, lifecycle transitions, and financial decisions."
      />

      <DataTable
        columns={columns}
        data={data?.data || []}
        meta={data?.meta}
        isLoading={isLoading}
        error={error ? getErrorMessage(error) : null}
        search={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchPlaceholder="Search action, actor email, resource, or correlation ID..."
        onPageChange={setPage}
      />
    </div>
  );
}
