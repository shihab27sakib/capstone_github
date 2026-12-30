import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FilePlus2,
  Files,
  QrCode,
  ShieldCheck,
  Blocks,
  UserCircle,
  LogOut,
  Menu,
  X,
  Home,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface DashboardLayoutProps {
  title: string;
  breadcrumbs: string[];
  action?: ReactNode;
  children: ReactNode;
}

export function DashboardLayout({ title, breadcrumbs, action, children }: DashboardLayoutProps) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navLinks =
    user?.role === 'admin'
      ? [
          { label: 'Admin Overview', to: '/admin/dashboard', icon: LayoutDashboard },
          { label: 'Certificates', to: '/certificates', icon: Files },
          { label: 'Blockchain Ledger', to: '/transactions', icon: Blocks },
          { label: 'Public Verifier', to: '/verify', icon: ShieldCheck },
          { label: 'QR Scanner', to: '/scan', icon: QrCode },
          { label: 'My Profile', to: '/profile', icon: UserCircle },
        ]
      : user?.role === 'institution'
        ? [
            { label: 'Institution Overview', to: '/institution/dashboard', icon: LayoutDashboard },
            { label: 'Issue Certificate', to: '/institution/issue', icon: FilePlus2 },
            { label: 'Certificates', to: '/certificates', icon: Files },
            { label: 'Blockchain Ledger', to: '/transactions', icon: Blocks },
            { label: 'Public Verifier', to: '/verify', icon: ShieldCheck },
            { label: 'My Profile', to: '/profile', icon: UserCircle },
          ]
        : [
            { label: 'Student Dashboard', to: '/student/dashboard', icon: LayoutDashboard },
            { label: 'My Certificates', to: '/certificates', icon: Files },
            { label: 'Verify Document', to: '/verify', icon: ShieldCheck },
            { label: 'QR Scanner', to: '/scan', icon: QrCode },
            { label: 'Blockchain Ledger', to: '/transactions', icon: Blocks },
            { label: 'My Profile', to: '/profile', icon: UserCircle },
          ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-[#F5F7FB] text-slate-900">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#142B4A] text-slate-100 border-r border-[#1c3960]">
        <div className="h-16 px-6 flex items-center justify-between border-b border-white/10">
          <Link to="/" className="font-display text-lg font-bold tracking-tight text-white">
            VeriLedger
          </Link>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <Link
            to="/"
            className="flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>Public Portal</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#142B4A] text-slate-100 flex flex-col h-full">
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
              <Link
                to="/"
                onClick={() => setSidebarOpen(false)}
                className="font-display text-lg font-bold text-white"
              >
                VeriLedger
              </Link>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {navLinks.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      active ? 'bg-[#2563EB] text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:bg-white/10"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
                {breadcrumbs.map((crumb, idx) => (
                  <span key={crumb} className="flex items-center gap-2">
                    {idx > 0 && <span aria-hidden="true">/</span>}
                    <span className={idx === breadcrumbs.length - 1 ? 'text-slate-700 font-medium' : ''}>
                      {crumb}
                    </span>
                  </span>
                ))}
              </div>
              <h1 className="font-display text-base sm:text-lg font-bold text-[#142B4A] truncate">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {action}
            <Link
              to="/profile"
              className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-slate-200 text-sm text-slate-700 hover:text-[#142B4A]"
            >
              <img
                src="/src/assets/images/registrar_portrait_avatar_1796716577493.jpg"
                alt={user?.name || 'User profile'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-slate-200"
              />
              <div className="text-left leading-tight">
                <div className="font-medium text-slate-900 max-w-[140px] truncate">{user?.name}</div>
                <div className="text-xs text-slate-500 capitalize">{user?.role}</div>
              </div>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
