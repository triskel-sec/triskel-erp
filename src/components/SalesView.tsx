import React, { useState } from 'react';
import { Plus, Printer, CheckCircle2, XCircle, AlertTriangle, ShieldAlert, X } from 'lucide-react';
import type { ErpState, OrderLineItem, SalesOrder, UserSession } from '../types/erp';
import {
  calculateDocumentTotals,
  evaluateSaleCreditGate,
  formatMXN,
  getPendingBalance,
  getUnitPriceForTier,
  hasPermission,
  todayYmd
} from '../lib/business';

interface SalesViewProps {
  state: ErpState;
  currentUser: UserSession;
  onCreateSale: (payload: {
    customerId: string;
    asConfirmed: boolean;
    discountPct: number;
    notes: string;
    creditOverrideApproved: boolean;
    items: OrderLineItem[];
  }) => void;
  onConfirmQuote: (saleId: string, creditOverrideApproved: boolean) => void;
  onCancelSale: (saleId: string, reason: string) => void;
}

export const SalesView: React.FC<SalesViewProps> = ({
  state,
  currentUser,
  onCreateSale,
  onConfirmQuote,
  onCancelSale
}) => {
  const [showModal, setShowModal] = useState(false);
  const [printDoc, setPrintDoc] = useState<SalesOrder | null>(null);

  const [customerId, setCustomerId] = useState(state.customers[0]?.id || '');
  const [asConfirmed, setAsConfirmed] = useState(true);
  const [discountPct, setDiscountPct] = useState('0');
  const [notes, setNotes] = useState('');
  const [creditOverride, setCreditOverride] = useState(false);
  const [draftItems, setDraftItems] = useState<OrderLineItem[]>([]);
  const [selectedProductId, setSelectedProductId] = useState(state.products[0]?.id || '');
  const [selectedQty, setSelectedQty] = useState('1');

  const canCreate = hasPermission(currentUser.role, 'sales:create');
  const canCancel = hasPermission(currentUser.role, 'sales:cancel');
  const canOverrideCredit = hasPermission(currentUser.role, 'customers:credit_override');

  const selectedCustomer = state.customers.find((c) => c.id === customerId) || state.customers[0];

  const addLine = () => {
    const prod = state.products.find((p) => p.id === selectedProductId);
    const qty = Math.max(1, Number(selectedQty) || 1);
    if (!prod || !selectedCustomer) return;

    const tierPrice = getUnitPriceForTier(prod, selectedCustomer.priceTier);

    setDraftItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === prod.id);
      if (idx >= 0) {
        const copy = [...prev];
        const nextQty = copy[idx].quantity + qty;
        copy[idx] = { ...copy[idx], quantity: nextQty, unitPrice: tierPrice, lineTotal: nextQty * tierPrice };
        return copy;
      }
      return [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          quantity: qty,
          unitPrice: tierPrice,
          unitCost: prod.avgCost,
          lineTotal: qty * tierPrice
        }
      ];
    });
  };

  const totals = calculateDocumentTotals(draftItems, Number(discountPct) || 0, state.org.ivaRate);
  const overDiscount = (Number(discountPct) || 0) > state.org.maxDiscountWithoutAlert;

  const creditGate = selectedCustomer
    ? evaluateSaleCreditGate(selectedCustomer, state.sales, totals.total, todayYmd())
    : null;

  const isBlockedByCredit = Boolean(asConfirmed && creditGate && !creditGate.allowed && !creditOverride);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || draftItems.length === 0 || isBlockedByCredit) return;
    onCreateSale({
      customerId: selectedCustomer.id,
      asConfirmed,
      discountPct: Number(discountPct) || 0,
      notes: notes.trim(),
      creditOverrideApproved: Boolean(asConfirmed && creditGate && !creditGate.allowed && creditOverride),
      items: draftItems
    });
    setDraftItems([]);
    setDiscountPct('0');
    setNotes('');
    setCreditOverride(false);
    setShowModal(false);
  };

  const handleConfirmQuoteClick = (s: SalesOrder) => {
    const cust = state.customers.find((c) => c.id === s.customerId);
    if (cust) {
      const gate = evaluateSaleCreditGate(cust, state.sales, s.total, todayYmd());
      if (!gate.allowed) {
        if (!canOverrideCredit) {
          alert(
            `⛔ VENTA RETENIDA POR POLÍTICA DE CRÉDITO:\n\n- ${gate.reasons.join('\n- ')}\n\nSolicita cobro previo o autorización de Dirección / Finanzas.`
          );
          return;
        }
        const ok = confirm(
          `⚠️ El cliente presenta bloqueo crediticio:\n- ${gate.reasons.join('\n- ')}\n\n¿Autorizar excepción bajo tu firma (${currentUser.name})? Quedará grabado como CRITICAL en la bitácora.`
        );
        if (!ok) return;
        onConfirmQuote(s.id, true);
        return;
      }
    }
    onConfirmQuote(s.id, false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Ventas & Cotizaciones</h2>
          <p className="text-sm text-slate-500">
            Precios automáticos por lista del cliente, validación dura de crédito, IVA 16% y PDF ejecutivo.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setCustomerId(state.customers[0]?.id || '');
              setDraftItems([]);
              setCreditOverride(false);
              setShowModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" /> Nueva Venta / Cotización
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Folio / Fecha</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Estatus</th>
                <th className="px-4 py-3 text-right">Desc.</th>
                <th className="px-4 py-3 text-right">Total (IVA inc.)</th>
                <th className="px-4 py-3 text-right">Saldo CxC</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.sales.map((s) => {
                const pending = s.status === 'CONFIRMADA' ? getPendingBalance(s) : 0;
                return (
                  <tr key={s.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-slate-900">{s.folio}</div>
                      <div className="text-xs text-slate-500">{s.createdAt}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{s.customerName}</div>
                      <div className="text-xs text-slate-500">
                        RFC: {s.customerRfc}
                        {s.creditOverrideBy && (
                          <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                            Excepción crédito: {s.creditOverrideBy}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          s.status === 'CONFIRMADA'
                            ? 'bg-emerald-100 text-emerald-700'
                            : s.status === 'COTIZACION'
                              ? 'bg-sky-100 text-sky-700'
                              : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {s.discountPct > 0 ? (
                        <span
                          className={`rounded px-1.5 py-0.5 text-xs font-bold ${
                            s.discountPct > state.org.maxDiscountWithoutAlert
                              ? 'bg-amber-100 text-amber-800'
                              : 'text-slate-600'
                          }`}
                        >
                          {s.discountPct}%
                        </span>
                      ) : (
                        <span className="text-slate-400">0%</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">{formatMXN(s.total)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-bold">
                      {s.status === 'CONFIRMADA' ? (
                        pending > 0 ? (
                          <span className="text-amber-700">{formatMXN(pending)}</span>
                        ) : (
                          <span className="text-emerald-600">Pagada</span>
                        )
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPrintDoc(s)}
                          title="Imprimir / PDF"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Printer className="h-4 w-4" />
                        </button>
                        {s.status === 'COTIZACION' && canCreate && (
                          <button
                            type="button"
                            onClick={() => handleConfirmQuoteClick(s)}
                            title="Confirmar venta y descontar inventario"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Confirmar
                          </button>
                        )}
                        {s.status === 'CONFIRMADA' && canCancel && (
                          <button
                            type="button"
                            onClick={() => {
                              const reason = prompt(`Motivo de cancelación para ${s.folio} (se devolverá el stock y se auditará):`);
                              if (reason && reason.trim()) onCancelSale(s.id, reason.trim());
                            }}
                            title="Cancelar venta (Solo Admin)"
                            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                          >
                            <XCircle className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Nueva Venta / Cotización */}
      {showModal && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleSubmit} className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-lg font-bold text-slate-900">Nueva Cotización / Orden de Venta</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Cliente</label>
                  <select
                    value={selectedCustomer.id}
                    onChange={(e) => {
                      setCustomerId(e.target.value);
                      setDraftItems([]);
                      setCreditOverride(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {state.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.priceTier})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Tipo de documento</label>
                  <select
                    value={asConfirmed ? 'CONFIRMADA' : 'COTIZACION'}
                    onChange={(e) => setAsConfirmed(e.target.value === 'CONFIRMADA')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="CONFIRMADA">Venta Confirmada (descuenta stock y valida crédito)</option>
                    <option value="COTIZACION">Cotización (no afecta stock ni crédito)</option>
                  </select>
                </div>
              </div>

              {/* Resumen crediticio del cliente elegido */}
              {creditGate && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <span>
                    Lista aplicable: <b className="text-sky-700">{selectedCustomer.priceTier}</b> • Plazo: <b>{selectedCustomer.creditDays} días</b>
                  </span>
                  <span>
                    Disponible: <b>{formatMXN(creditGate.summary.availableCredit)}</b> de {formatMXN(selectedCustomer.creditLimit)}
                  </span>
                </div>
              )}

              {/* Alerta de bloqueo duro de crédito */}
              {asConfirmed && creditGate && !creditGate.allowed && (
                <div className="rounded-xl border-2 border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900">
                  <div className="flex items-center gap-1.5 font-extrabold text-rose-700">
                    <ShieldAlert className="h-4 w-4" />
                    VENTA RETENIDA POR CONTROL DE CRÉDITO TRISKEL
                  </div>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                    {creditGate.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  {canOverrideCredit ? (
                    <label className="mt-2.5 flex cursor-pointer items-center gap-2 rounded-lg bg-white p-2 font-bold text-slate-800 ring-1 ring-rose-200">
                      <input
                        type="checkbox"
                        checked={creditOverride}
                        onChange={(e) => setCreditOverride(e.target.checked)}
                        className="h-4 w-4"
                      />
                      Autorizo excepción crediticia bajo mi firma ({currentUser.name}) — se auditará como CRITICAL
                    </label>
                  ) : (
                    <p className="mt-2 font-bold text-rose-700">
                      Tu rol ({currentUser.role}) no puede saltar bloqueos de crédito. Puedes guardarla como Cotización o solicitar firma a Dirección / Finanzas.
                    </p>
                  )}
                </div>
              )}

              {/* Agregar partidas */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 text-xs font-bold uppercase text-slate-500">Agregar partidas</div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {state.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.name} ({formatMXN(getUnitPriceForTier(p, selectedCustomer.priceTier))} | Stock: {p.stock})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={selectedQty}
                    onChange={(e) => setSelectedQty(e.target.value)}
                    className="w-20 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={addLine}
                    className="rounded-lg bg-sky-600 px-3.5 py-2 text-sm font-bold text-white hover:bg-sky-700"
                  >
                    + Agregar
                  </button>
                </div>
              </div>

              {draftItems.length > 0 && (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {draftItems.map((it) => (
                    <div key={it.productId} className="flex items-center justify-between px-3 py-2 text-sm">
                      <div>
                        <span className="font-semibold">{it.productName}</span>
                        <span className="ml-2 text-xs text-slate-500">
                          {it.quantity} × {formatMXN(it.unitPrice)}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold">{formatMXN(it.lineTotal)}</span>
                        <button
                          type="button"
                          onClick={() => setDraftItems((prev) => prev.filter((x) => x.productId !== it.productId))}
                          className="text-xs font-bold text-rose-600 hover:underline"
                        >
                          Quitar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Descuento adicional (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    value={discountPct}
                    onChange={(e) => setDiscountPct(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  {overDiscount && (
                    <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-amber-700">
                      <AlertTriangle className="h-3.5 w-3.5" /> Supera el {state.org.maxDiscountWithoutAlert}%: generará alerta en Seguridad Triskel.
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Notas / Orden de Compra Cliente</label>
                  <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="rounded-xl bg-slate-900 p-4 text-right text-sm text-white">
                <div className="text-slate-300">Subtotal neto: <span className="font-mono">{formatMXN(totals.subtotal)}</span></div>
                <div className="text-slate-300">IVA (16%): <span className="font-mono">{formatMXN(totals.iva)}</span></div>
                <div className="mt-1 text-lg font-extrabold text-sky-400">Total: {formatMXN(totals.total)}</div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
              <button type="button" onClick={() => setShowModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={draftItems.length === 0 || isBlockedByCredit}
                className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                {isBlockedByCredit ? '⛔ Bloqueado por Crédito' : asConfirmed ? 'Emitir Venta' : 'Guardar Cotización'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Vista Previa / PDF Ejecutivo */}
      {printDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-8 shadow-2xl">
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
                onClick={() => setPrintDoc(null)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600"
              >
                Cerrar
              </button>
            </div>

            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
              <div>
                <h2 className="text-lg font-black text-slate-900">{state.org.name}</h2>
                <p className="text-xs text-slate-600">RFC: {state.org.rfc}</p>
                <p className="text-xs text-slate-600">{state.org.address}</p>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold uppercase text-sky-700">{printDoc.status}</div>
                <div className="font-mono text-xl font-black text-slate-900">{printDoc.folio}</div>
                <div className="text-xs text-slate-500">Fecha: {printDoc.createdAt}</div>
              </div>
            </div>

            <div className="my-4 rounded-xl bg-slate-50 p-3 text-xs">
              <div className="font-bold text-slate-900">Cliente: {printDoc.customerName}</div>
              <div className="text-slate-600">RFC: {printDoc.customerRfc} • Vencimiento: {printDoc.dueDate}</div>
              {printDoc.notes && <div className="mt-1 text-slate-600">Notas: {printDoc.notes}</div>}
            </div>

            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-300 text-slate-500">
                <tr>
                  <th className="py-2">SKU</th>
                  <th className="py-2">Descripción</th>
                  <th className="py-2 text-right">Cant.</th>
                  <th className="py-2 text-right">P. Unit.</th>
                  <th className="py-2 text-right">Importe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {printDoc.items.map((it) => (
                  <tr key={it.productId}>
                    <td className="py-2 font-mono">{it.sku}</td>
                    <td className="py-2 font-medium">{it.productName}</td>
                    <td className="py-2 text-right">{it.quantity}</td>
                    <td className="py-2 text-right font-mono">{formatMXN(it.unitPrice)}</td>
                    <td className="py-2 text-right font-mono font-semibold">{formatMXN(it.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-6 flex justify-end">
              <div className="w-60 space-y-1 text-right text-xs">
                {printDoc.discountPct > 0 && <div className="text-slate-600">Descuento aplicado: {printDoc.discountPct}%</div>}
                <div className="text-slate-600">Subtotal: <span className="font-mono">{formatMXN(printDoc.subtotal)}</span></div>
                <div className="text-slate-600">IVA (16%): <span className="font-mono">{formatMXN(printDoc.iva)}</span></div>
                <div className="border-t border-slate-300 pt-1 text-base font-black text-slate-900">
                  Total: {formatMXN(printDoc.total)}
                </div>
              </div>
            </div>
            <div className="mt-8 border-t border-slate-200 pt-3 text-center text-[11px] text-slate-400">
              Documento generado por Triskel ERP • Control de trazabilidad y auditoría activa.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
