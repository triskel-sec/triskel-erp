import React from 'react';
import {
  TrendingUp,
  Package,
  AlertTriangle,
  ShieldAlert,
  Wallet,
  ArrowRight
} from 'lucide-react';
import type { ErpState } from '../types/erp';
import {
  formatMXN,
  getInventoryValuation,
  getOverdueDays,
  getPendingBalance,
  todayYmd
} from '../lib/business';
import type { NavSection } from './Layout';

interface DashboardViewProps {
  state: ErpState;
  onNavigate: (s: NavSection) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ state, onNavigate }) => {
  const today = todayYmd();
  const confirmedSales = state.sales.filter((s) => s.status === 'CONFIRMADA');
  const totalSales = confirmedSales.reduce((acc, s) => acc + s.total, 0);
  const totalPurchases = state.purchases
    .filter((p) => p.status === 'RECIBIDA')
    .reduce((acc, p) => acc + p.total, 0);

  const totalCxc = confirmedSales.reduce((acc, s) => acc + getPendingBalance(s), 0);
  const overdueCxc = confirmedSales
    .filter((s) => getPendingBalance(s) > 0 && getOverdueDays(s.dueDate, today) > 0)
    .reduce((acc, s) => acc + getPendingBalance(s), 0);

  const valuation = getInventoryValuation(state.products);
  const lowStockProducts = state.products.filter((p) => p.active && p.stock <= p.minStock);
  const securityAlerts = state.auditLogs.filter((a) => a.severity === 'CRITICAL' || a.severity === 'WARN');

  // Agrupación de inventario por categoría para gráfica horizontal
  const byCategory: Record<string, number> = {};
  state.products.forEach((p) => {
    if (!p.active) return;
    byCategory[p.category] = (byCategory[p.category] || 0) + p.stock * p.avgCost;
  });
  const catRows = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  const maxCatVal = Math.max(1, ...catRows.map((c) => c[1]));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Panel Ejecutivo</h2>
        <p className="text-sm text-slate-500">
          Visión consolidada de operación comercial, inventario y postura de control interno.
        </p>
      </div>

      {/* KPIs principales */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">Ventas Confirmadas</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">{formatMXN(totalSales)}</div>
          <div className="mt-1 text-xs text-slate-500">
            {confirmedSales.length} órdenes • Compras recibidas: {formatMXN(totalPurchases)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">Cuentas por Cobrar</span>
            <Wallet className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">{formatMXN(totalCxc)}</div>
          <div className={`mt-1 text-xs font-semibold ${overdueCxc > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
            {overdueCxc > 0 ? `⚠️ Vencido: ${formatMXN(overdueCxc)}` : '✅ Cartera al corriente'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">Valor Inventario (Costo)</span>
            <Package className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">{formatMXN(valuation.totalCostValue)}</div>
          <div className="mt-1 text-xs text-slate-500">
            Valor venta potencial: <span className="font-semibold">{formatMXN(valuation.totalRetailValue)}</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">Alertas Anti-Fraude</span>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900">{securityAlerts.length}</div>
          <div className="mt-1 text-xs text-slate-500">
            Descuentos altos, ajustes manuales y precios
          </div>
        </div>
      </div>

      {/* Gráfica de valuación por categoría + Alertas de stock */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Capital en Inventario por Categoría</h3>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700"
            >
              Ver Kardex <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="space-y-3">
            {catRows.map(([cat, val]) => (
              <div key={cat}>
                <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700">
                  <span>{cat}</span>
                  <span>{formatMXN(val)}</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-sky-600"
                    style={{ width: `${Math.max(4, Math.round((val / maxCatVal) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Reposición Urgente ({lowStockProducts.length} SKUs)
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('purchases')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700"
            >
              Generar Compra <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Todos los productos están sobre su stock mínimo.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {lowStockProducts.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500">
                      SKU: {p.sku} • {p.warehouse}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                      Stock: {p.stock} {p.unit}
                    </span>
                    <div className="mt-0.5 text-[11px] text-slate-500">Mínimo: {p.minStock}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Últimas alertas de seguridad Triskel */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShieldAlert className="h-4 w-4 text-sky-600" />
            Bitácora de Control Interno (Eventos Recientes)
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('security')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700"
          >
            Centro de Seguridad <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="space-y-2">
          {state.auditLogs.slice(0, 4).map((log) => (
            <div
              key={log.id}
              className={`flex flex-wrap items-start justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-sm ${
                log.severity === 'CRITICAL'
                  ? 'border-rose-200 bg-rose-50/70'
                  : log.severity === 'WARN'
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                      log.severity === 'CRITICAL'
                        ? 'bg-rose-600 text-white'
                        : log.severity === 'WARN'
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-600 text-white'
                    }`}
                  >
                    {log.severity}
                  </span>
                  <span className="text-xs font-bold text-slate-600">{log.module}</span>
                  <span className="text-xs text-slate-400">• {log.actorName}</span>
                </div>
                <p className="mt-1 text-xs text-slate-800">{log.summary}</p>
              </div>
              <span className="text-[11px] font-medium text-slate-500">{log.createdAt}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
