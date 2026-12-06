import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  Car,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Fuel,
  GitBranch,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Receipt,
  Route,
  Settings,
  ShieldCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { ROLE_LABELS, ROLES } from '@fleetsphere/shared/constants';
import { useAuth } from '../app/AuthContext.jsx';
import { api } from '../services/api.js';

function getNavItemsForRole(role) {
  const all = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: Object.values(ROLES) },
    { to: '/organizations', label: 'Organizations', icon: Building2, roles: [ROLES.SUPER_ADMIN] },
    {
      to: '/branches',
      label: 'Branches',
      icon: GitBranch,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER],
    },
    {
      to: '/users',
      label: 'Users & Roles',
      icon: Users,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER],
    },
    {
      to: '/vehicles',
      label: 'Vehicles',
      icon: Car,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER, ROLES.FINANCE_OFFICER],
    },
    {
      to: '/drivers',
      label: 'Drivers',
      icon: ShieldCheck,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER],
    },
    {
      to: '/assignments',
      label: 'Assignments',
      icon: CalendarClock,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER],
    },
    {
      to: '/trips',
      label: role === ROLES.DRIVER ? 'My Trips' : 'Trips',
      icon: Route,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER],
    },
    {
      to: '/fleet-map',
      label: 'Fleet Map',
      icon: MapPin,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER],
    },
    {
      to: '/fuel',
      label: 'Fuel Logs',
      icon: Fuel,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER, ROLES.FINANCE_OFFICER],
    },
    {
      to: '/maintenance',
      label: 'Maintenance',
      icon: Wrench,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.FINANCE_OFFICER],
    },
    {
      to: '/incidents',
      label: 'Incidents',
      icon: AlertTriangle,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER],
    },
    {
      to: '/expenses',
      label: role === ROLES.FINANCE_OFFICER ? 'Expense Review' : 'Expenses',
      icon: Receipt,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER, ROLES.FINANCE_OFFICER],
    },
    {
      to: '/documents',
      label: 'Documents',
      icon: FileText,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.DRIVER, ROLES.FINANCE_OFFICER],
    },
    {
      to: '/analytics',
      label: 'Analytics',
      icon: BarChart3,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.FINANCE_OFFICER],
    },
    {
      to: '/reports',
      label: 'Reports',
      icon: FileSpreadsheet,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.FINANCE_OFFICER],
    },
    { to: '/notifications', label: 'Notifications', icon: Bell, roles: Object.values(ROLES) },
    {
      to: '/audit-logs',
      label: 'Audit Logs',
      icon: ClipboardCheck,
      roles: [ROLES.SUPER_ADMIN, ROLES.FLEET_MANAGER, ROLES.BRANCH_MANAGER, ROLES.FINANCE_OFFICER],
    },
    { to: '/settings', label: 'Profile & Settings', icon: Settings, roles: Object.values(ROLES) },
  ];

  return all.filter((item) => item.roles.includes(role));
}

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = getNavItemsForRole(user?.role);

  const { data: notifData } = useQuery({
    queryKey: ['notifications', 'unread-badge'],
    queryFn: async () => {
      const res = await api.get('/notifications?isRead=false&limit=1');
      return res.data;
    },
    enabled: Boolean(user),
    refetchInterval: 60_000,
  });

  const unreadCount = notifData?.meta?.unreadCount || 0;

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#151515] text-[#F6F0E7]">
      <div className="flex items-center justify-between border-b border-[#303030] px-5 py-5">
        <Link to="/dashboard" onClick={() => setSidebarOpen(false)} className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#B91F35] text-xs font-bold tracking-widest text-[#FFFCF7]">
            FS
          </div>
          <div>
            <p className="text-sm font-bold tracking-[0.22em] text-[#FFFCF7]">FLEETSPHERE</p>
            <p className="text-[10px] uppercase tracking-widest text-[#EDE4D9]/60">
              {ROLE_LABELS[user?.role] || 'Workspace'}
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-[#EDE4D9]/70 hover:bg-[#202020] lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#202020] text-[#FFFCF7] border-l-2 border-[#B91F35]'
                    : 'text-[#EDE4D9]/75 hover:bg-[#202020]/70 hover:text-[#FFFCF7]'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 shrink-0 text-[#EDE4D9]/70 group-hover:text-[#B91F35]" />
                <span>{item.label}</span>
              </span>
              {item.to === '/notifications' && unreadCount > 0 ? (
                <span className="rounded-full bg-[#B91F35] px-2 py-0.5 text-[10px] font-bold text-[#FFFCF7] tabular-nums">
                  {unreadCount}
                </span>
              ) : null}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-[#303030] p-4">
        <div className="rounded-xl bg-[#202020] p-3">
          <p className="truncate text-xs font-semibold text-[#FFFCF7]">{user?.fullName}</p>
          <p className="truncate text-[11px] text-[#EDE4D9]/65">{user?.email}</p>
          <p className="mt-1 inline-block rounded bg-[#303030] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#F6F0E7]">
            {user?.role?.replaceAll('_', ' ')}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-[#303030] px-3 py-2 text-xs font-semibold text-[#EDE4D9] transition-colors hover:border-[#B91F35] hover:bg-[#8F1428] hover:text-[#FFFCF7]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F0E7] text-[#151515] lg:flex">
      {/* Desktop Black Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#151515]/70"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">{sidebarContent}</aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#151515]/10 bg-[#FFFCF7]/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-xl border border-[#151515]/15 bg-[#F6F0E7] p-2 text-[#151515] hover:bg-[#EDE4D9] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#B91F35]" />
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#303030]">
                {ROLE_LABELS[user?.role] || 'FleetSphere'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/notifications"
              className="relative rounded-xl border border-[#151515]/12 bg-[#F6F0E7] p-2 text-[#151515] hover:bg-[#EDE4D9]"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 ? (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B91F35] px-1 text-[10px] font-bold text-[#FFFCF7]">
                  {unreadCount}
                </span>
              ) : null}
            </Link>
            <Link
              to="/settings"
              className="hidden sm:flex items-center gap-2 rounded-xl border border-[#151515]/12 bg-[#F6F0E7] px-3 py-1.5 text-xs font-semibold hover:bg-[#EDE4D9]"
            >
              <span>{user?.fullName}</span>
            </Link>
          </div>
        </header>

        <main className={`flex-1 px-4 py-6 sm:px-6 lg:px-8 ${user?.role === ROLES.DRIVER ? 'pb-24 lg:pb-8' : ''}`}>
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>

        {/* Mobile-First Bottom Action Bar for Drivers */}
        {user?.role === ROLES.DRIVER ? (
          <nav
            aria-label="Driver quick navigation"
            className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#303030] bg-[#151515] px-1 py-2 text-[#F6F0E7] lg:hidden"
          >
            {[
              { to: '/dashboard', label: 'Journey', icon: LayoutDashboard },
              { to: '/trips', label: 'Trips', icon: Route },
              { to: '/fuel', label: 'Fuel', icon: Fuel },
              { to: '/expenses', label: 'Expense', icon: Receipt },
              { to: '/incidents', label: 'Incident', icon: AlertTriangle },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex flex-col items-center gap-1 rounded-lg py-1 text-[10px] font-semibold ${
                      isActive ? 'text-[#B91F35]' : 'text-[#EDE4D9]/75'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        ) : null}
      </div>
    </div>
  );
}
