import React, { useState } from 'react';
import { ShieldCheck, Lock, Database, Download, RotateCcw, Check, Minus } from 'lucide-react';
import type { AuditSeverity, ErpState, Permission, Role, SupabaseConfig, UserSession } from '../types/erp';
import { hasPermission, ROLE_LABELS } from '../lib/business';
import { testSupabaseConnection } from '../lib/supabaseClient';

interface SecurityViewProps {
  state: ErpState;
  currentUser: UserSession;
  supabaseConfig: SupabaseConfig;
  onSaveSupabase: (cfg: SupabaseConfig) => void;
  onUpdateThresholds: (maxDiscount: number, maxAdjust: number) => void;
  onResetDemo: () => void;
}

const MATRIX_ROWS: { label: string; perm: Permission }[] = [
  { label: 'Ver inventario y Kardex', perm: 'inventory:view' },
  { label: 'Alta / edición de precios', perm: 'inventory:edit' },
  { label: 'Ajustes manuales de stock', perm: 'inventory:adjust' },
  { label: 'Expedientes de clientes (CRM)', perm: 'customers:edit' },
  { label: 'Autorizar excepciones de crédito', perm: 'customers:credit_override' },
  { label: 'Aprobar cambios de CLABE proveedores', perm: 'suppliers:approve_clabe' },
  { label: 'Crear cotizaciones y ventas', perm: 'sales:create' },
  { label: 'Cancelar ventas confirmadas', perm: 'sales:cancel' },
  { label: 'Crear / recibir órdenes de compra', perm: 'purchases:receive' },
  { label: 'Registrar cobros y pagos (CxC/CxP)', perm: 'finance:pay' },
  { label: 'Ver bitácora de auditoría inmutable', perm: 'security:view' },
  { label: 'Configurar umbrales anti-fraude y BD', perm: 'security:manage' }
];

const ROLES: Role[] = ['admin', 'ventas', 'almacen', 'finanzas'];

export const SecurityView: React.FC<SecurityViewProps> = ({
  state,
  currentUser,
  supabaseConfig,
  onSaveSupabase,
  onUpdateThresholds,
  onResetDemo
}) => {
  const [sevFilter, setSevFilter] = useState<'ALL' | AuditSeverity>('ALL');
  const [maxDisc, setMaxDisc] = useState(String(state.org.maxDiscountWithoutAlert));
  const [maxAdj, setMaxAdj] = useState(String(state.org.maxManualAdjustWithoutAlert));

  const [sbUrl, setSbUrl] = useState(supabaseConfig.url);
  const [sbKey, setSbKey] = useState(supabaseConfig.anonKey);
  const [sbStatus, setSbStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);

  const canManage = hasPermission(currentUser.role, 'security:manage');

  const logs = state.auditLogs.filter((l) => sevFilter === 'ALL' || l.severity === sevFilter);

  const exportAuditJson = () => {
    const blob = new Blob([JSON.stringify(state.auditLogs, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `triskel-audit-log-${new Date().toISOString().substring(0, 10)}.json`;
    a.click();
  };

  const handleTestSupabase = async () => {
    setTesting(true);
    const res = await testSupabaseConnection({ url: sbUrl.trim(), anonKey: sbKey.trim() });
    setSbStatus(res);
    if (res.ok) onSaveSupabase({ url: sbUrl.trim(), anonKey: sbKey.trim() });
    setTesting(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <ShieldCheck className="h-6 w-6 text-sky-600" />
            Centro de Seguridad & Auditoría Triskel
          </h2>
          <p className="text-sm text-slate-500">
            Control interno anti-fraude, políticas RBAC / RLS y registro inmutable de operaciones sensibles.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={exportAuditJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" /> Exportar Bitácora JSON
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                if (confirm('¿Restablecer los datos de demostración de Triskel ERP?')) onResetDemo();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
            >
              <RotateCcw className="h-4 w-4" /> Reiniciar Demo
            </button>
          )}
        </div>
      </div>

      {/* Bitácora Inmutable */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Lock className="h-4 w-4 text-sky-600" />
              Bitácora Inmutable de Eventos ({logs.length})
            </h3>
            <p className="text-xs text-slate-500">
              Protegida en PostgreSQL por trigger <code>trg_audit_logs_immutable</code> (prohíbe UPDATE/DELETE).
            </p>
          </div>
          <div className="flex gap-1.5">
            {(['ALL', 'CRITICAL', 'WARN', 'INFO'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSevFilter(sev)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  sevFilter === sev
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {sev === 'ALL' ? 'Todos' : sev}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {logs.map((log) => (
            <div
              key={log.id}
              className={`rounded-xl border p-3 text-xs ${
                log.severity === 'CRITICAL'
                  ? 'border-rose-200 bg-rose-50/70'
                  : log.severity === 'WARN'
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                      log.severity === 'CRITICAL'
                        ? 'bg-rose-600 text-white'
                        : log.severity === 'WARN'
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-700 text-white'
                    }`}
                  >
                    {log.severity}
                  </span>
                  <span className="font-mono font-bold text-slate-700">{log.action}</span>
                  <span className="text-slate-500">({log.module})</span>
                </div>
                <span className="font-mono text-[11px] text-slate-500">{log.createdAt}</span>
              </div>
              <p className="mt-1.5 text-slate-800">{log.summary}</p>
              <div className="mt-1 text-[11px] text-slate-500">
                Ejecutado por: <b>{log.actorName}</b> • Rol: <b>{ROLE_LABELS[log.actorRole]}</b>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Matriz RBAC + Umbrales Anti-Fraude */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <h3 className="mb-3 text-sm font-bold text-slate-900">Matriz de Permisos RBAC (UI + PostgreSQL RLS)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Capacidad</th>
                  {ROLES.map((r) => (
                    <th key={r} className="px-2 py-2 text-center font-bold uppercase">
                      {ROLE_LABELS[r]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MATRIX_ROWS.map((row) => (
                  <tr key={row.perm}>
                    <td className="py-2 pr-3 font-medium text-slate-700">{row.label}</td>
                    {ROLES.map((r) => {
                      const ok = hasPermission(r, row.perm);
                      return (
                        <td key={r} className="px-2 py-2 text-center">
                          {ok ? (
                            <Check className="mx-auto h-4 w-4 text-emerald-600" />
                          ) : (
                            <Minus className="mx-auto h-4 w-4 text-slate-300" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          {/* Umbrales */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-slate-900">Umbrales de Alerta Anti-Fraude</h3>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Descuento máximo sin alerta (%)
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  disabled={!canManage}
                  value={maxDisc}
                  onChange={(e) => setMaxDisc(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Ajuste negativo de stock para alerta CRÍTICA (unidades)
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  disabled={!canManage}
                  value={maxAdj}
                  onChange={(e) => setMaxAdj(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                />
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => onUpdateThresholds(Number(maxDisc) || 10, Number(maxAdj) || 5)}
                  className="w-full rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Guardar Políticas de Control
                </button>
              )}
            </div>
          </div>

          {/* Conexión Supabase PostgreSQL */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900">
              <Database className="h-4 w-4 text-emerald-600" />
              Conexión Supabase (PostgreSQL + RLS)
            </h3>
            <p className="mb-3 text-xs text-slate-500">
              Aplica <code>supabase/schema.sql</code> en tu proyecto Supabase y conecta tus llaves públicas para producción.
            </p>
            <div className="space-y-2.5">
              <input
                type="url"
                disabled={!canManage}
                value={sbUrl}
                onChange={(e) => setSbUrl(e.target.value)}
                placeholder="https://tu-proyecto.supabase.co"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-100"
              />
              <input
                type="password"
                disabled={!canManage}
                value={sbKey}
                onChange={(e) => setSbKey(e.target.value)}
                placeholder="Supabase Anon Public Key"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-100"
              />
              {sbStatus && (
                <div
                  className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                    sbStatus.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {sbStatus.message}
                </div>
              )}
              {canManage && (
                <button
                  type="button"
                  disabled={testing}
                  onClick={handleTestSupabase}
                  className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {testing ? 'Verificando...' : 'Probar y Conectar Supabase'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
