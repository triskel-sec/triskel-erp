import React, { useState } from 'react';
import {
  Plus,
  Search,
  FileSpreadsheet,
  Edit3,
  Printer,
  Lock,
  CheckCircle2,
  AlertTriangle,
  X
} from 'lucide-react';
import type { CreditStatus, Customer, ErpState, PriceTier, UserSession } from '../types/erp';
import {
  formatMXN,
  getCustomerCreditSummary,
  getOverdueDays,
  getPendingBalance,
  hasPermission,
  SAT_CFDI_USES,
  SAT_TAX_REGIMES,
  todayYmd,
  validateMexicanRfc
} from '../lib/business';

interface CustomersViewProps {
  state: ErpState;
  currentUser: UserSession;
  onSaveCustomer: (customer: Omit<Customer, 'id'> & { id?: string }) => void;
}

const EMPTY_FORM: Omit<Customer, 'id'> = {
  name: '',
  rfc: '',
  taxRegime: SAT_TAX_REGIMES[0],
  postalCode: '64000',
  cfdiUse: SAT_CFDI_USES[0],
  priceTier: 'MENUDEO',
  contactName: '',
  email: '',
  phone: '',
  creditLimit: 50000,
  creditDays: 15,
  creditStatus: 'ACTIVO',
  notes: ''
};

export const CustomersView: React.FC<CustomersViewProps> = ({
  state,
  currentUser,
  onSaveCustomer
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'OVERDUE' | 'BLOCKED'>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Omit<Customer, 'id'>>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [statementCustomer, setStatementCustomer] = useState<Customer | null>(null);

  const canEdit = hasPermission(currentUser.role, 'customers:edit');
  const canOverrideCredit = hasPermission(currentUser.role, 'customers:credit_override');
  const today = todayYmd();

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (c: Customer) => {
    setEditingId(c.id);
    setForm({
      name: c.name,
      rfc: c.rfc,
      taxRegime: c.taxRegime,
      postalCode: c.postalCode,
      cfdiUse: c.cfdiUse,
      priceTier: c.priceTier,
      contactName: c.contactName,
      email: c.email,
      phone: c.phone,
      creditLimit: c.creditLimit,
      creditDays: c.creditDays,
      creditStatus: c.creditStatus,
      notes: c.notes
    });
    setFormError(null);
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rfcRes = validateMexicanRfc(form.rfc);
    if (!rfcRes.valid) {
      setFormError(rfcRes.error || 'RFC inválido.');
      return;
    }
    if (!/^\d{5}$/.test(form.postalCode.trim())) {
      setFormError('El código postal fiscal debe tener 5 dígitos.');
      return;
    }

    onSaveCustomer({
      ...form,
      id: editingId || undefined,
      name: form.name.trim(),
      rfc: rfcRes.normalized,
      postalCode: form.postalCode.trim()
    });
    setShowForm(false);
  };

  const rows = state.customers
    .map((c) => ({ customer: c, credit: getCustomerCreditSummary(c, state.sales, today) }))
    .filter(({ customer, credit }) => {
      if (filter === 'OVERDUE' && credit.overdueBalance <= 0) return false;
      if (filter === 'BLOCKED' && customer.creditStatus !== 'BLOQUEADO') return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return `${customer.name} ${customer.rfc} ${customer.contactName} ${customer.email}`
        .toLowerCase()
        .includes(q);
    });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Clientes & Control de Crédito (CRM)</h2>
          <p className="text-sm text-slate-500">
            Datos fiscales SAT, listas de precios, monitoreo de línea de crédito y estados de cuenta en PDF.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" /> Nuevo Cliente
          </button>
        )}
      </div>

      {/* Filtros y buscador */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[260px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por razón social, RFC o contacto..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-sky-500"
          />
        </div>
        <div className="flex gap-1.5">
          {(
            [
              ['ALL', 'Todos'],
              ['OVERDUE', 'Con saldo vencido'],
              ['BLOCKED', 'Crédito bloqueado']
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                filter === id ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Tarjetas / Tabla de clientes */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Cliente / Datos Fiscales</th>
                <th className="px-4 py-3">Lista / Plazo</th>
                <th className="px-4 py-3">Uso de Línea de Crédito</th>
                <th className="px-4 py-3 text-right">Saldo Vencido</th>
                <th className="px-4 py-3">Estatus</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ customer: c, credit }) => (
                <tr key={c.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-700">{c.rfc}</span> • CP {c.postalCode} •{' '}
                      {c.contactName || 'Sin contacto'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span className="rounded-md bg-sky-50 px-2 py-0.5 font-bold text-sky-700">
                      {c.priceTier}
                    </span>
                    <div className="mt-1 text-slate-500">{c.creditDays} días crédito</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>{formatMXN(credit.usedCredit)}</span>
                      <span className="text-slate-400">de {formatMXN(c.creditLimit)}</span>
                    </div>
                    <div className="mt-1 h-2 w-44 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          credit.utilizationPct >= 90
                            ? 'bg-rose-500'
                            : credit.utilizationPct >= 70
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, credit.utilizationPct)}%` }}
                      />
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      Disponible: <b>{formatMXN(credit.availableCredit)}</b> ({credit.utilizationPct}%)
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-bold">
                    {credit.overdueBalance > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-700">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {formatMXN(credit.overdueBalance)}
                      </span>
                    ) : (
                      <span className="text-emerald-600">$0.00</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {c.creditStatus === 'BLOQUEADO' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                        <Lock className="h-3 w-3" /> BLOQUEADO
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> ACTIVO
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setStatementCustomer(c)}
                        title="Estado de Cuenta PDF"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5 text-sky-600" /> Estado Cuenta
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          title="Editar cliente"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Alta / Edición de Cliente */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleSubmit} className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-lg font-bold text-slate-900">
                {editingId ? 'Editar Expediente de Cliente' : 'Alta de Cliente (Datos Fiscales y Crédito)'}
              </h3>
              <button type="button" onClick={() => setShowForm(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-600">Razón Social / Nombre *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">RFC SAT *</label>
                  <input
                    required
                    value={form.rfc}
                    onChange={(e) => setForm({ ...form, rfc: e.target.value.toUpperCase() })}
                    placeholder="XAXX010101000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-600">Régimen Fiscal SAT</label>
                  <select
                    value={form.taxRegime}
                    onChange={(e) => setForm({ ...form, taxRegime: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {SAT_TAX_REGIMES.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">C.P. Fiscal (5 dígitos)</label>
                  <input
                    required
                    maxLength={5}
                    value={form.postalCode}
                    onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Uso CFDI 4.0</label>
                  <select
                    value={form.cfdiUse}
                    onChange={(e) => setForm({ ...form, cfdiUse: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {SAT_CFDI_USES.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Lista de Precios Asignada</label>
                  <select
                    value={form.priceTier}
                    onChange={(e) => setForm({ ...form, priceTier: e.target.value as PriceTier })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                  >
                    <option value="MENUDEO">MENUDEO (Precio base)</option>
                    <option value="MAYOREO">MAYOREO (-5% automático)</option>
                    <option value="DISTRIBUIDOR">DISTRIBUIDOR (-10% automático)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Contacto Compras/Pagos</label>
                  <input value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Correo Facturación</label>
                  <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Teléfono / WhatsApp</label>
                  <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Límite de Crédito ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    disabled={!canOverrideCredit && Boolean(editingId)}
                    value={form.creditLimit}
                    onChange={(e) => setForm({ ...form, creditLimit: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Plazo (días)</label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={form.creditDays}
                    onChange={(e) => setForm({ ...form, creditDays: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">Estatus de Crédito</label>
                  <select
                    disabled={!canOverrideCredit}
                    value={form.creditStatus}
                    onChange={(e) => setForm({ ...form, creditStatus: e.target.value as CreditStatus })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold disabled:bg-slate-100"
                  >
                    <option value="ACTIVO">ACTIVO</option>
                    <option value="BLOQUEADO">BLOQUEADO (Retener ventas)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
              <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">
                Cancelar
              </button>
              <button type="submit" className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800">
                Guardar Cliente
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Estado de Cuenta Ejecutivo PDF */}
      {statementCustomer && (() => {
        const credit = getCustomerCreditSummary(statementCustomer, state.sales, today);
        const custSales = state.sales.filter(
          (s) => s.customerId === statementCustomer.id && s.status === 'CONFIRMADA'
        );
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
            <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-8 shadow-2xl">
              <div className="no-print mb-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white"
                >
                  <Printer className="h-4 w-4" /> Imprimir / Guardar PDF
                </button>
                <button
                  type="button"
                  onClick={() => setStatementCustomer(null)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600"
                >
                  Cerrar
                </button>
              </div>

              <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
                <div>
                  <h2 className="text-lg font-black text-slate-900">ESTADO DE CUENTA DE CLIENTE</h2>
                  <p className="text-xs font-semibold text-slate-600">{state.org.name} • RFC: {state.org.rfc}</p>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <div>Fecha de corte: <b>{today}</b></div>
                  <div>Límite autorizado: <b>{formatMXN(statementCustomer.creditLimit)}</b></div>
                </div>
              </div>

              <div className="my-4 rounded-xl bg-slate-50 p-4 text-xs">
                <div className="text-sm font-bold text-slate-900">{statementCustomer.name}</div>
                <div className="mt-0.5 text-slate-600">
                  RFC: {statementCustomer.rfc} • {statementCustomer.taxRegime} • Plazo: {statementCustomer.creditDays} días
                </div>
              </div>

              {/* Antigüedad de saldos */}
              <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[11px] font-bold text-slate-500">AL CORRIENTE</div>
                  <div className="mt-1 font-mono text-sm font-extrabold text-emerald-700">{formatMXN(credit.aging.current)}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[11px] font-bold text-slate-500">1 - 15 DÍAS VENCIDO</div>
                  <div className="mt-1 font-mono text-sm font-extrabold text-amber-700">{formatMXN(credit.aging.d1_15)}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[11px] font-bold text-slate-500">16 - 30 DÍAS VENCIDO</div>
                  <div className="mt-1 font-mono text-sm font-extrabold text-orange-700">{formatMXN(credit.aging.d16_30)}</div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3">
                  <div className="text-[11px] font-bold text-slate-500">+30 DÍAS VENCIDO</div>
                  <div className="mt-1 font-mono text-sm font-extrabold text-rose-700">{formatMXN(credit.aging.d31_plus)}</div>
                </div>
              </div>

              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-300 text-slate-500">
                  <tr>
                    <th className="py-2">Folio</th>
                    <th className="py-2">Emisión</th>
                    <th className="py-2">Vencimiento</th>
                    <th className="py-2 text-right">Total</th>
                    <th className="py-2 text-right">Abonado</th>
                    <th className="py-2 text-right">Saldo Pendiente</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {custSales.map((s) => {
                    const pend = getPendingBalance(s);
                    const over = getOverdueDays(s.dueDate, today);
                    return (
                      <tr key={s.id}>
                        <td className="py-2 font-mono font-bold">{s.folio}</td>
                        <td className="py-2">{s.createdAt.slice(0, 10)}</td>
                        <td className="py-2">
                          {s.dueDate}{' '}
                          {pend > 0 && over > 0 && (
                            <span className="text-[10px] font-bold text-rose-600">({over}d venc.)</span>
                          )}
                        </td>
                        <td className="py-2 text-right font-mono">{formatMXN(s.total)}</td>
                        <td className="py-2 text-right font-mono text-emerald-700">{formatMXN(s.paidAmount)}</td>
                        <td className="py-2 text-right font-mono font-bold">{formatMXN(pend)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="mt-6 flex justify-end border-t border-slate-300 pt-3">
                <div className="text-right">
                  <div className="text-xs text-slate-500">SALDO TOTAL DEUDOR</div>
                  <div className="font-mono text-xl font-black text-slate-900">{formatMXN(credit.usedCredit)}</div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
