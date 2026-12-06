import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ROLES } from '@fleetsphere/shared/constants';
import { ToastProvider } from '../app/ToastContext.jsx';
import { LoginPage } from '../pages/auth/LoginPage.jsx';
import { DataTable } from '../components/ui/DataTable.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { AppShell } from '../layouts/AppShell.jsx';
import * as AuthModule from '../app/AuthContext.jsx';
import { api } from '../services/api.js';

vi.mock('../services/api.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    api: {
      get: vi.fn(),
      post: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    },
  };
});

function renderWithProviders(ui, { route = '/' } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={[route]}>
      <QueryClientProvider client={qc}>
        <ToastProvider>{ui}</ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

describe('FleetSphere Frontend Components & Role Navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates LoginPage form inputs and handles API error feedback', async () => {
    const loginMock = vi.fn().mockRejectedValue({
      response: { data: { error: { message: 'Invalid email or password' } } },
    });

    vi.spyOn(AuthModule, 'useAuth').mockReturnValue({
      user: null,
      isAuthenticated: false,
      isInitializing: false,
      login: loginMock,
      logout: vi.fn(),
    });

    renderWithProviders(<LoginPage />, { route: '/login' });
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /authenticate & enter/i }));
    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /fleet mgr/i }));
    await user.click(screen.getByRole('button', { name: /authenticate & enter/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith({
        email: 'fleet@apexlogistics.io',
        password: 'FleetSphere@2026',
      });
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('renders DataTable loading, empty, error, and populated pagination states', async () => {
    const columns = [{ key: 'name', label: 'Vehicle' }];

    const { rerender } = renderWithProviders(
      <DataTable columns={columns} data={[]} isLoading={true} />
    );
    expect(screen.queryByText('No records found')).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <ToastProvider>
            <DataTable columns={columns} data={[]} error="Gateway timeout" />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('Failed to load records')).toBeInTheDocument();
    expect(screen.getByText('Gateway timeout')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <ToastProvider>
            <DataTable columns={columns} data={[]} emptyTitle="Zero Vehicles" />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('Zero Vehicles')).toBeInTheDocument();

    const onPageChange = vi.fn();
    rerender(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <ToastProvider>
            <DataTable
              columns={columns}
              data={[{ _id: '1', name: 'CA-APEX-01' }]}
              meta={{ page: 1, totalPages: 3, total: 45 }}
              onPageChange={onPageChange}
            />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('CA-APEX-01')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('enforces role-specific navigation for DRIVER vs SUPER_ADMIN', async () => {
    api.get.mockResolvedValue({ data: { data: [], meta: { unreadCount: 2 } } });

    vi.spyOn(AuthModule, 'useAuth').mockReturnValue({
      user: {
        id: 'drv1',
        fullName: 'Devon Brooks',
        email: 'driver.devon@apexlogistics.io',
        role: ROLES.DRIVER,
      },
      isAuthenticated: true,
      isInitializing: false,
      logout: vi.fn(),
    });

    const { rerender } = renderWithProviders(<AppShell />);
    expect(screen.getByText('My Trips')).toBeInTheDocument();
    expect(screen.queryByText('Organizations')).not.toBeInTheDocument();
    expect(screen.queryByText('Audit Logs')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Driver quick navigation')).toBeInTheDocument();

    vi.spyOn(AuthModule, 'useAuth').mockReturnValue({
      user: {
        id: 'sa1',
        fullName: 'Elena Vance',
        email: 'admin@fleetsphere.io',
        role: ROLES.SUPER_ADMIN,
      },
      isAuthenticated: true,
      isInitializing: false,
      logout: vi.fn(),
    });

    rerender(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <ToastProvider>
            <AppShell />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>
    );
    expect(screen.getByText('Organizations')).toBeInTheDocument();
    expect(screen.getByText('Audit Logs')).toBeInTheDocument();
    expect(screen.queryByLabelText('Driver quick navigation')).not.toBeInTheDocument();
  });

  it('renders approved status badges clearly', () => {
    renderWithProviders(<Badge status="ON_TRIP" />);
    expect(screen.getByText('ON TRIP')).toBeInTheDocument();
  });
});
