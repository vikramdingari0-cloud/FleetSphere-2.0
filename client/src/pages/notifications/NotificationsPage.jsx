import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Select } from '../../components/ui/Input.jsx';
import { formatDateTime } from '../../utils/formatters.js';

export function NotificationsPage() {
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [readFilter, setReadFilter] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['notifications', 'list', readFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '50' });
      if (readFilter) params.set('isRead', readFilter);
      return (await api.get(`/notifications?${params.toString()}`)).data;
    },
  });

  const markOneMutation = useMutation({
    mutationFn: (id) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => api.post('/notifications/mark-all-read'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      pushToast({ title: 'All notifications marked read', variant: 'success' });
    },
  });

  const items = data?.data || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operational Alerts"
        title="Notifications"
        subtitle="Assignment updates, trip transitions, compliance expiries, and expense decisions."
        actions={
          <div className="flex items-center gap-2.5">
            <Select value={readFilter} onChange={(e) => setReadFilter(e.target.value)} aria-label="Filter notifications">
              <option value="">All</option>
              <option value="false">Unread</option>
              <option value="true">Read</option>
            </Select>
            <Button variant="outline" loading={markAllMutation.isPending} onClick={() => markAllMutation.mutate()}>
              <CheckCheck className="h-4 w-4" /> Mark All Read
            </Button>
          </div>
        }
      />

      <Card>
        {isLoading ? (
          <div className="p-6 text-xs text-[#303030]/70">Loading notifications...</div>
        ) : error ? (
          <div className="p-6 text-xs text-[#8F1428]">{getErrorMessage(error)}</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center">
            <Bell className="mx-auto h-6 w-6 text-[#303030]/40" />
            <p className="mt-2 text-sm font-semibold">You are all caught up</p>
          </div>
        ) : (
          <div className="divide-y divide-[#151515]/8">
            {items.map((n) => (
              <div
                key={n._id}
                className={`flex flex-wrap items-center justify-between gap-4 px-6 py-4 ${
                  n.isRead ? 'opacity-75' : 'bg-[#F7E3E5]/25'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Badge status={n.isRead ? 'COMPLETED' : 'ON_TRIP'} label={n.type.replaceAll('_', ' ')} />
                    <span className="font-mono text-[11px] text-[#303030]/65">{formatDateTime(n.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold">{n.title}</p>
                  <p className="text-xs text-[#303030]/80">{n.message}</p>
                </div>
                {!n.isRead ? (
                  <Button size="sm" variant="outline" onClick={() => markOneMutation.mutate(n._id)}>
                    Mark Read
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
