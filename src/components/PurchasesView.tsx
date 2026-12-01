import React, { useState } from 'react';
import { Plus, PackageCheck, X } from 'lucide-react';
import type { ErpState, OrderLineItem, UserSession } from '../types/erp';
import { calculateDocumentTotals, formatMXN, getPendingBalance, hasPermission } from '../lib/business';

interface PurchasesViewProps {
  state: ErpState;
  currentUser: UserSession;
  onCreatePurchase: (supplierId: string, items: OrderLineItem[]) => void;
  onReceivePurchase: (purchaseId: string) => void;
}

export const PurchasesView: React.FC<PurchasesViewProps> = ({
  state,
  currentUser,
  onCreatePurchase,
  onReceivePurchase
}) => {
  const [showModal, setShowModal] = useState(false);
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id || '');
  const [selectedProdId, setSelectedProdId] = useState(state.products[0]?.id || '');
  const [qty, setQty] = useState('10');
  const [unitCost, setUnitCost] = useState(String(state.products[0]?.avgCost || 100));
  const [items, setItems] = useState<OrderLineItem[]>([]);

  const canCreate = hasPermission(currentUser.role, 'purchases:create');
  const canReceive = hasPermission(currentUser.role, 'purchases:receive');

  const addLine = () => {
    const p = state.products.find((x) => x.id === selectedProdId);
    const q = Math.max(1, Number(qty) || 1);
    const c = Math.max(0.01, Number(unitCost) || 0);
    if (!p) return;
    setItems((prev) => [
      ...prev.filter((i) => i.productId !== p.id),
      {
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        quantity: q,
        unitPrice: c,
        unitCost: c,
        lineTotal: q * c
      }
    ]);
  };

  const totals = calculateDocumentTotals(items, 0, state.org.ivaRate);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId || items.length === 0) return;
    onCreatePurchase(supplierId, items);
    setItems([]);
    setShowModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Compras a Proveedores</h2>
          <p className="text-sm text-slate-500">
            Al recibir mercancía se recalcula automáticamente el costo promedio ponderado y se registra entrada en Kardex.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" /> Nueva Orden de Compra
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Folio / Fecha</th>
                <th className="px-4 py-3">Proveedor</th>
                <th className="px-4 py-3">Partidas</th>
                <th className="px-4 py-3">Estatus</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Saldo CxP</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.purchases.map((oc) => {
                const pending = oc.status === 'RECIBIDA' ? getPendingBalance(oc) : 0;
                return (
                  <tr key={oc.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-slate-900">{oc.folio}</div>
                      <div className="text-xs text-slate-500">{oc.createdAt}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{oc.supplierName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {oc.items.map((it) => `${it.quantity}x ${it.sku}`).join(', ')}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          oc.status === 'RECIBIDA'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {oc.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">{formatMXN(oc.total)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-bold">
                      {oc.status === 'RECIBIDA' ? (
                        pending > 0 ? (
                          <span className="text-amber-700">{formatMXN(pending)}</span>
                        ) : (
                          <span className="text-emerald-600">Liquidada</span>
                        )
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {oc.status === 'BORRADOR' && canReceive && (
                        <button
                          type="button"
                          onClick={() => onReceivePurchase(oc.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <PackageCheck className="h-3.5 w-3.5" /> Recibir en Almacén
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleSubmit} className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Nueva Orden de Compra</h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Proveedor</label>
                <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  {state.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 text-xs font-bold uppercase text-slate-500">Partida de compra</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <select
                    value={selectedProdId}
                    onChange={(e) => {
                      setSelectedProdId(e.target.value);
                      const pr = state.products.find((x) => x.id === e.target.value);
                      if (pr) setUnitCost(String(pr.avgCost));
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs sm:col-span-6"
                  >
                    {state.products.map((p) => (
                      <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>
                    ))}
                  </select>
                  <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Cant." className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs sm:col-span-2" />
                  <input type="number" step="0.01" min="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} placeholder="Costo $" className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs sm:col-span-2" />
                  <button type="button" onClick={addLine} className="rounded-lg bg-sky-600 px-2 py-2 text-xs font-bold text-white sm:col-span-2">
                    + Añadir
                  </button>
                </div>
              </div>

              {items.length > 0 && (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs">
                  {items.map((it) => (
                    <div key={it.productId} className="flex items-center justify-between px-3 py-2">
                      <span><b>{it.quantity}x</b> {it.productName} ({formatMXN(it.unitCost)} c/u)</span>
                      <span className="font-mono font-bold">{formatMXN(it.lineTotal)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl bg-slate-900 p-3 text-right text-sm text-white">
                <div className="text-xs text-slate-300">Subtotal: {formatMXN(totals.subtotal)} • IVA: {formatMXN(totals.iva)}</div>
                <div className="font-extrabold text-sky-400">Total OC: {formatMXN(totals.total)}</div>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">
                Cancelar
              </button>
              <button type="submit" disabled={items.length === 0} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                Crear Orden de Compra
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
