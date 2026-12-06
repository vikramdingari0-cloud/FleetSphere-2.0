import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Shield, Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { formatDateTime } from '../../utils/formatters.js';

export function ProfileSettingsPage() {
  const { user, refreshMe, logout } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [phone, setPhone] = useState(user?.phone || '');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const { data: sessions = [] } = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: async () => (await api.get('/auth/sessions')).data.data,
  });

  const profileMutation = useMutation({
    mutationFn: () => api.patch('/users/me/profile', { firstName, lastName, phone }),
    onSuccess: async () => {
      await refreshMe();
      pushToast({ title: 'Profile updated', variant: 'success' });
    },
    onError: (err) => pushToast({ title: 'Update failed', description: getErrorMessage(err), variant: 'error' }),
  });

  const passwordMutation = useMutation({
    mutationFn: () => api.post('/auth/change-password', { currentPassword, newPassword }),
    onSuccess: async () => {
      pushToast({ title: 'Password updated — please sign in again', variant: 'success' });
      await logout();
    },
    onError: (err) => pushToast({ title: 'Password change failed', description: getErrorMessage(err), variant: 'error' }),
  });

  const revokeMutation = useMutation({
    mutationFn: (sessionId) => api.delete(`/auth/sessions/${sessionId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
      pushToast({ title: 'Session revoked', variant: 'success' });
    },
  });

  const logoutAllMutation = useMutation({
    mutationFn: () => api.post('/auth/logout-all'),
    onSuccess: async () => {
      pushToast({ title: 'All active sessions revoked', variant: 'success' });
      await logout();
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account Security"
        title="Profile & Settings"
        subtitle="Manage personal contact details, password rotation, and active refresh sessions."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-[#303030]">Personal Identity</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="First Name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            <Input label="Last Name" value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </div>
          <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Input label="Corporate Email" value={user?.email || ''} disabled />
          <Button loading={profileMutation.isPending} onClick={() => profileMutation.mutate()}>
            Save Profile
          </Button>
        </Card>

        <Card className="p-6 space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-[#303030]">Change Password</h3>
          <Input label="Current Password" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          <Input label="New Password (8+ chars, upper/lower/number)" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          <Button variant="secondary" loading={passwordMutation.isPending} onClick={() => passwordMutation.mutate()}>
            Update Password & Re-Authenticate
          </Button>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Active Refresh Sessions"
          subtitle="Devices holding active refresh token families"
          action={
            <Button size="sm" variant="danger" loading={logoutAllMutation.isPending} onClick={() => logoutAllMutation.mutate()}>
              Revoke All Sessions
            </Button>
          }
        />
        <div className="divide-y divide-[#151515]/8">
          {sessions.length === 0 ? (
            <p className="p-6 text-xs text-[#303030]/70">No active sessions found.</p>
          ) : sessions.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-xs">
              <div className="flex items-center gap-3">
                <Shield className="h-4 w-4 text-[#B91F35]" />
                <div>
                  <p className="font-mono font-semibold">{s.ipAddress || 'Unknown IP'}</p>
                  <p className="text-[#303030]/70 truncate max-w-md">{s.userAgent || 'Browser Session'} &bull; Issued {formatDateTime(s.createdAt)}</p>
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => revokeMutation.mutate(s.id)}>
                <Trash2 className="h-3.5 w-3.5" /> Revoke
              </Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
