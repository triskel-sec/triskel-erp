import React, { useState } from 'react';
import {
  LayoutDashboard,
  Package,
  Users,
  Building2,
  FileText,
  ShoppingCart,
  Wallet,
  ShieldAlert,
  Menu,
  X,
  Database,
  UserCheck,
  LogOut
} from 'lucide-react';
import type { Role, UserSession } from '../types/erp';
import { DEMO_USERS } from '../lib/seed';
import { hasPermission, ROLE_LABELS } from '../lib/business';

export type NavSection =
  | 'dashboard'
  | 'inventory'
  | 'customers'
  | 'suppliers'
  | 'sales'
  | 'purchases'
  | 'finance'
  | 'security';

interface LayoutProps {
  activeSection: NavSection;
  onSelectSection: (s: NavSection) => void;
  currentUser: UserSession;
  onChangeUser: (u: UserSession) => void;
  orgName: string;
  criticalAlertsCount: number;
  lowStockCount: number;
  pendingClabeCount: number;
  isCloudSession: boolean;
  onLogout: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: React.FC<{ className?: string }>;
  permission: Parameters<typeof hasPermission>[1];
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard:view' },
  { id: 'inventory', label: 'Inventario & Kardex', icon: Package, permission: 'inventory:view' },
  { id: 'customers', label: 'Clientes (CRM)', icon: Users, permission: 'customers:view' },
  { id: 'suppliers', label: 'Proveedores (SRM)', icon: Building2, permission: 'suppliers:view' },
  { id: 'sales', label: 'Ventas & Cotizaciones', icon: FileText, permission: 'sales:view' },
  { id: 'purchases', label: 'Compras', icon: ShoppingCart, permission: 'purchases:view' },
  { id: 'finance', label: 'Finanzas (CxC / CxP)', icon: Wallet, permission: 'finance:view' },
  { id: 'security', label: 'Seguridad Triskel', icon: ShieldAlert, permission: 'security:view' }
];

const ROLE_BADGE_STYLES: Record<Role, string> = {
  admin: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
  ventas: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  almacen: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  finanzas: 'bg-violet-500/20 text-violet-300 border-violet-500/30'
};

export const Layout: React.FC<LayoutProps> = ({
  activeSection,
  onSelectSection,
  currentUser,
  onChangeUser,
  orgName,
  criticalAlertsCount,
  lowStockCount,
  pendingClabeCount,
  isCloudSession,
  onLogout,
  children
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => hasPermission(currentUser.role, item.permission));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 ring-1 ring-sky-400/40">
            <ShieldAlert className="h-5 w-5 text-sky-400" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-wide text-white">TRISKEL ERP</div>
            <div className="text-[11px] font-medium text-sky-400">v2.0 • Secure PyME</div>
          </div>
        </div>
        <button
          type="button"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className={`h-4 w-4 ${isActive ? 'text-sky-400' : 'text-slate-400'}`} />
                {item.label}
              </span>
              {item.id === 'inventory' && lowStockCount > 0 && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                  {lowStockCount}
                </span>
              )}
              {item.id === 'suppliers' && pendingClabeCount > 0 && (
                <span className="rounded-full bg-rose-500/25 px-2 py-0.5 text-[11px] font-bold text-rose-300">
                  {pendingClabeCount}
                </span>
              )}
              {item.id === 'security' && criticalAlertsCount > 0 && (
                <span className="rounded-full bg-rose-500/25 px-2 py-0.5 text-[11px] font-bold text-rose-300">
                  {criticalAlertsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-4">
        {!isCloudSession && (
          <>
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <UserCheck className="h-3.5 w-3.5 text-sky-400" />
              Simular Rol RBAC
            </div>
            <select
              aria-label="Seleccionar rol de usuario"
              value={currentUser.id}
              onChange={(e) => {
                const next = DEMO_USERS.find((u) => u.id === e.target.value);
                if (next) onChangeUser(next);
              }}
              className="mb-2.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-medium text-slate-100 outline-none focus:border-sky-500"
            >
              {DEMO_USERS.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </>
        )}

        <div className="flex items-center justify-between text-[11px]">
          <span className={`rounded-md border px-2 py-0.5 font-semibold ${ROLE_BADGE_STYLES[currentUser.role]}`}>
            {ROLE_LABELS[currentUser.role]}
          </span>
          <span className="flex items-center gap-1 text-slate-400">
            <Database className="h-3 w-3" />
            {isCloudSession ? 'PostgreSQL RLS' : 'Modo Demo'}
          </span>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          {isCloudSession ? 'Cerrar Sesión' : 'Salir a Login / Supabase'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="no-print hidden w-64 shrink-0 md:block">{sidebarContent}</aside>

      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex md:hidden">
          <div className="w-72 max-w-[85vw] shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900 md:text-base">{orgName}</h1>
              <p className="truncate text-xs text-slate-500">
                Sesión activa: <span className="font-semibold text-slate-700">{currentUser.name}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold sm:inline-flex ${
                isCloudSession
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-sky-200 bg-sky-50 text-sky-700'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${isCloudSession ? 'bg-emerald-500' : 'bg-sky-500'}`} />
              {isCloudSession ? 'Producción Supabase RLS' : 'Modo Demo Interactivo'}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
};
