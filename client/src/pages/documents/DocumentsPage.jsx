import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Trash2, Upload } from 'lucide-react';
import { DOCUMENT_CATEGORIES, ROLES } from '@fleetsphere/shared/constants';
import { api, getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../app/AuthContext.jsx';
import { useToast } from '../../app/ToastContext.jsx';
import { PageHeader } from '../../components/ui/StatCard.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';
import { formatDate } from '../../utils/formatters.js';

export function DocumentsPage() {
  const { user } = useAuth();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('VEHICLE_REGISTRATION');
  const [relatedEntityType, setRelatedEntityType] = useState('Vehicle');
  const [relatedEntityId, setRelatedEntityId] = useState('');
  const [expiryDate, setExpiryDate] = useState('');

  const canDelete = [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER].includes(user?.role);

  const { data, isLoading, error } = useQuery({
    queryKey: ['documents', page, categoryFilter],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (categoryFilter) params.set('category', categoryFilter);
      return (await api.get(`/documents?${params.toString()}`)).data;
    },
  });

  const { data: vehiclesRes } = useQuery({
    queryKey: ['vehicles', 'select'],
    queryFn: async () => (await api.get('/vehicles?limit=100')).data,
  });

  const { data: driversRes } = useQuery({
    queryKey: ['drivers', 'select'],
    queryFn: async () => (await api.get('/drivers?limit=100')).data,
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      form.append('file', file);
      form.append('title', title);
      form.append('category', category);
      form.append('relatedEntityType', relatedEntityType);
      form.append('relatedEntityId', relatedEntityId);
      if (expiryDate) form.append('expiryDate', expiryDate);
      return api.post('/documents', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      pushToast({ title: 'Document uploaded and verified', variant: 'success' });
      setFile(null);
      setTitle('');
      setModalOpen(false);
    },
    onError: (err) => pushToast({ title: 'Upload rejected', description: getErrorMessage(err), variant: 'error' }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/documents/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      pushToast({ title: 'Document removed', variant: 'success' });
    },
    onError: (err) => pushToast({ title: 'Delete failed', description: getErrorMessage(err), variant: 'error' }),
  });

  async function handleDownload(doc) {
    try {
      const res = await api.get(`/documents/${doc._id}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalName;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      pushToast({ title: 'Download denied', description: getErrorMessage(err), variant: 'error' });
    }
  }

  const columns = [
    {
      key: 'title',
      label: 'Document',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <FileText className="h-4 w-4 text-[#B91F35]" />
          <div>
            <p className="font-semibold">{row.title}</p>
            <p className="text-xs text-[#303030]/70">{row.originalName} &bull; {Math.round(row.sizeBytes / 1024)} KB</p>
          </div>
        </div>
      ),
    },
    { key: 'category', label: 'Category', render: (row) => <span className="text-xs font-medium">{row.category.replaceAll('_', ' ')}</span> },
    { key: 'relatedEntityType', label: 'Entity', render: (row) => <span className="font-mono text-xs">{row.relatedEntityType}</span> },
    { key: 'expiryDate', label: 'Expiry', render: (row) => <span className="text-xs">{formatDate(row.expiryDate)}</span> },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => handleDownload(row)}>
            <Download className="h-3.5 w-3.5" />
            Download
          </Button>
          {canDelete ? (
            <Button size="sm" variant="ghost" onClick={() => deleteMutation.mutate(row._id)} aria-label="Delete document">
              <Trash2 className="h-3.5 w-3.5 text-[#8F1428]" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Compliance Vault"
        title="Documents"
        subtitle="Magic-byte validated uploads, expiry tracking, and authorized downloads."
        actions={
          <Button onClick={() => setModalOpen(true)}>
            <Upload className="h-4 w-4" />
            Upload Document
          </Button>
        }
      />

      <DataTable
        columns={columns}
        data={data?.data || []}
        meta={data?.meta}
        isLoading={isLoading}
        error={error ? getErrorMessage(error) : null}
        onPageChange={setPage}
        filters={
          <Select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }} aria-label="Filter category">
            <option value="">All categories</option>
            {DOCUMENT_CATEGORIES.map((c) => <option key={c} value={c}>{c.replaceAll('_', ' ')}</option>)}
          </Select>
        }
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Upload Verified Document">
        <div className="space-y-4">
          <Input label="Document Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="2026 Commercial Policy" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {DOCUMENT_CATEGORIES.map((c) => <option key={c} value={c}>{c.replaceAll('_', ' ')}</option>)}
            </Select>
            <Select label="Related Entity Type" value={relatedEntityType} onChange={(e) => { setRelatedEntityType(e.target.value); setRelatedEntityId(''); }}>
              <option value="Vehicle">Vehicle</option>
              <option value="Driver">Driver</option>
            </Select>
          </div>
          <Select label={`Target ${relatedEntityType}`} value={relatedEntityId} onChange={(e) => setRelatedEntityId(e.target.value)}>
            <option value="">Select {relatedEntityType}...</option>
            {relatedEntityType === 'Vehicle'
              ? (vehiclesRes?.data || []).map((v) => <option key={v._id} value={v._id}>{v.registrationNumber} — {v.make}</option>)
              : (driversRes?.data || []).map((d) => <option key={d._id} value={d._id}>{d.firstName} {d.lastName} ({d.employeeCode})</option>)}
          </Select>
          <Input label="Expiry Date (Optional)" type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#303030]">File (PDF, PNG, JPEG, WEBP, CSV, TXT)</label>
            <input
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block w-full text-xs file:mr-4 file:rounded-lg file:border-0 file:bg-[#151515] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[#FFFCF7] hover:file:bg-[#B91F35]"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button disabled={!file || !title || !relatedEntityId} loading={uploadMutation.isPending} onClick={() => uploadMutation.mutate()}>
              Upload Document
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
