import React, { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CreditCard, ShieldAlert, Landmark } from 'lucide-react';
import type { ErpState, PaymentMethod, Supplier, UserSession } from '../types/erp';
import { formatMXN, getOverdueDays, getPendingBalance, hasPermission, todayYmd } from '../lib/business';

interface FinanceViewProps {
  state: ErpState;
  currentUser: UserSession;
  onRegisterPayment: (payload: {
    direction: 'COBRO_CXC' | 'PAGO_CXP';
    referenceId: string;
    amount: number;
    method: PaymentMethod;
    notes: string;
  }) => void;
}

export const FinanceView: React.FC<FinanceViewProps> = ({ state, currentUser, onRegisterPayment }) => {
  const [payModal, setPayModal] = useState<{
    direction: 'COBRO_CXC' | 'PAGO_CXP';
    referenceId: string;
    folio: string;
    partyName: string;
    pending: number;
    supplier?: Supplier;
  } | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('TRANSFERENCIA');
  const [notes, setNotes] = useState('');

  const canPay = hasPermission(currentUser.role, 'finance:pay');
  const today = todayYmd();

  const openCxc = state.sales.filter((s) => s.status === 'CONFIRMADA' && getPendingBalance(s) > 0);
  const openCxp = state.purchases.filter((p) => p.status === 'RECIBIDA' && getPendingBalance(p) > 0);

  const handleConfirmPay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    const val = Number(amount);
    if (val <= 0 || val > payModal.pending + 0.01) return;
    onRegisterPayment({
      direction: payModal.direction,
      referenceId: payModal.referenceId,
      amount: Math.min(val, payModal.pending),
      method,
      notes: notes.trim()
    });
    setPayModal(null);
    setAmount('');
    setNotes('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Finanzas — Cuentas por Cobrar y Pagar</h2>
        <p className="text-sm text-slate-500">
          Control de cartera, verificación de cuenta CLABE verificada antes de dispersar SPEI y tesorería.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* CxC */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
            <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
            Cuentas por Cobrar ({openCxc.length})
          </h3>
          {openCxc.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Sin cobros pendientes.</p>
          ) : (
            <div className="space-y-2.5">
              {openCxc.map((s) => {
                const pending = getPendingBalance(s);
                const overdue = getOverdueDays(s.dueDate, today);
                return (
                  <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3.5 text-sm">
                    <div>
                      <div className="font-bold text-slate-900">
                        {s.folio} — {s.customerName}
                      </div>
                      <div className="text-xs text-slate-500">
                        Vence: {s.dueDate}{' '}
                        {overdue > 0 ? (
                          <span className="ml-1 rounded bg-rose-100 px-1.5 py-0.5 font-bold text-rose-700">
                            Vencida hace {overdue} días
                          </span>
                        ) : (
                          <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-700">
                            Vigente
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-extrabold text-slate-900">{formatMXN(pending)}</span>
                      {canPay && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayModal({ direction: 'COBRO_CXC', referenceId: s.id, folio: s.folio, partyName: s.customerName, pending });
                            setAmount(String(pending));
                          }}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          Cobrar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* CxP */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
            <ArrowUpRight className="h-4 w-4 text-amber-600" />
            Cuentas por Pagar a Proveedores ({openCxp.length})
          </h3>
          {openCxp.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Sin pagos pendientes a proveedores.</p>
          ) : (
            <div className="space-y-2.5">
              {openCxp.map((oc) => {
                const pending = getPendingBalance(oc);
                const sup = state.suppliers.find((s) => s.id === oc.supplierId);
                return (
                  <div key={oc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3.5 text-sm">
                    <div>
                      <div className="font-bold text-slate-900">
                        {oc.folio} — {oc.supplierName}
                      </div>
                      <div className="text-xs text-slate-500">
                        Vence: {oc.dueDate}
                        {sup?.pendingBankChange && (
                          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-800">
                            🔒 Cambio CLABE sin autorizar
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-extrabold text-slate-900">{formatMXN(pending)}</span>
                      {canPay && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayModal({
                              direction: 'PAGO_CXP',
                              referenceId: oc.id,
                              folio: oc.folio,
                              partyName: oc.supplierName,
                              pending,
                              supplier: sup
                            });
                            setAmount(String(pending));
                          }}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                        >
                          Pagar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Historial de pagos */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
          <CreditCard className="h-4 w-4 text-sky-600" />
          Historial de Cobros y Pagos
        </h3>
        <div className="divide-y divide-slate-100">
          {state.payments.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div>
                <div className="font-semibold text-slate-900">
                  {p.direction === 'COBRO_CXC' ? '🟢 Cobro' : '🟠 Pago'} • {p.referenceFolio} ({p.partyName})
                </div>
                <div className="text-xs text-slate-500">
                  {p.method} • {p.notes || 'Sin referencia'} • por {p.actorName} ({p.createdAt})
                </div>
              </div>
              <span className={`font-mono font-bold ${p.direction === 'COBRO_CXC' ? 'text-emerald-600' : 'text-amber-700'}`}>
                {p.direction === 'COBRO_CXC' ? '+' : '−'}
                {formatMXN(p.amount)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {payModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleConfirmPay} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">
              {payModal.direction === 'COBRO_CXC' ? 'Registrar Cobro de Cliente' : 'Dispersar Pago a Proveedor'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {payModal.folio} — {payModal.partyName} • Saldo pendiente: <b>{formatMXN(payModal.pending)}</b>
            </p>

            {/* Verificación bancaria anti-fraude para proveedores */}
            {payModal.direction === 'PAGO_CXP' && payModal.supplier && (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <Landmark className="h-3.5 w-3.5 text-sky-600" />
                  Cuenta Destino Verificada: {payModal.supplier.bankName}
                </div>
                <div className="mt-0.5 font-mono font-bold text-slate-900">{payModal.supplier.clabe}</div>
                {payModal.supplier.pendingBankChange && (
                  <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-100 p-2 font-semibold text-amber-900">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>
                      Alerta BEC: Existe un cambio de CLABE pendiente ({payModal.supplier.pendingBankChange.bankName}). Dispersa únicamente a la cuenta verificada superior.
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Monto ($)</label>
                <input type="number" step="0.01" min="0.01" max={payModal.pending} required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Método</label>
                <select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="TRANSFERENCIA">Transferencia SPEI</option>
                  <option value="EFECTIVO">Efectivo</option>
                  <option value="TARJETA">Tarjeta</option>
                  <option value="CHEQUE">Cheque</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Clave de Rastreo / Referencia</label>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. SPEI #91022" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setPayModal(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">
                Cancelar
              </button>
              <button type="submit" className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
                Confirmar Movimiento
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
