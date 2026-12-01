import React, { useState } from 'react';
import { Plus, Search, History, SlidersHorizontal, Edit3, X } from 'lucide-react';
import type { ErpState, Product, UserSession } from '../types/erp';
import { calculateMarginPct, formatMXN, hasPermission } from '../lib/business';

interface InventoryViewProps {
  state: ErpState;
  currentUser: UserSession;
  onAddProduct: (p: Omit<Product, 'id' | 'active'>) => void;
  onUpdatePrice: (productId: string, newPrice: number, reason: string) => void;
  onAdjustStock: (productId: string, delta: number, reason: string) => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  state,
  currentUser,
  onAddProduct,
  onUpdatePrice,
  onAdjustStock
}) => {
  const [query, setQuery] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [priceTarget, setPriceTarget] = useState<Product | null>(null);
  const [kardexTarget, setKardexTarget] = useState<Product | null>(null);

  // Form states
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('General');
  const [unit, setUnit] = useState('PZA');
  const [avgCost, setAvgCost] = useState('100');
  const [salePrice, setSalePrice] = useState('160');
  const [stock, setStock] = useState('10');
  const [minStock, setMinStock] = useState('5');
  const [warehouse, setWarehouse] = useState('Almacén A');

  const [adjustDelta, setAdjustDelta] = useState('-1');
  const [adjustReason, setAdjustReason] = useState('');

  const [newPriceVal, setNewPriceVal] = useState('');
  const [priceReason, setPriceReason] = useState('');

  const canEdit = hasPermission(currentUser.role, 'inventory:edit');
  const canAdjust = hasPermission(currentUser.role, 'inventory:adjust');

  const filtered = state.products.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${p.sku} ${p.name} ${p.category} ${p.warehouse}`.toLowerCase().includes(q);
  });

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sku.trim() || !name.trim()) return;
    onAddProduct({
      sku: sku.trim().toUpperCase(),
      name: name.trim(),
      category: category.trim() || 'General',
      unit: unit.trim().toUpperCase() || 'PZA',
      avgCost: Math.max(0, Number(avgCost) || 0),
      salePrice: Math.max(0, Number(salePrice) || 0),
      stock: Math.max(0, Number(stock) || 0),
      minStock: Math.max(0, Number(minStock) || 0),
      warehouse: warehouse.trim() || 'Almacén A'
    });
    setSku('');
    setName('');
    setShowNewModal(false);
  };

  const handleConfirmAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const delta = Number(adjustDelta);
    if (!delta || !adjustReason.trim()) return;
    onAdjustStock(adjustTarget.id, delta, adjustReason.trim());
    setAdjustTarget(null);
    setAdjustDelta('-1');
    setAdjustReason('');
  };

  const handleConfirmPrice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!priceTarget) return;
    const val = Number(newPriceVal);
    if (val <= 0 || !priceReason.trim()) return;
    onUpdatePrice(priceTarget.id, val, priceReason.trim());
    setPriceTarget(null);
    setNewPriceVal('');
    setPriceReason('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Inventario & Kardex</h2>
          <p className="text-sm text-slate-500">
            Control de existencias, costo promedio ponderado, márgenes y trazabilidad por movimiento.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" /> Nuevo Producto
          </button>
        )}
      </div>

      {/* Buscador */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por SKU, nombre, categoría o almacén..."
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-sky-500"
        />
      </div>

      {/* Tabla de inventario */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">SKU / Producto</th>
                <th className="px-4 py-3">Categoría</th>
                <th className="px-4 py-3 text-right">Costo Prom.</th>
                <th className="px-4 py-3 text-right">Precio Venta</th>
                <th className="px-4 py-3 text-right">Margen</th>
                <th className="px-4 py-3 text-right">Existencia</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => {
                const margin = calculateMarginPct(p.avgCost, p.salePrice);
                const isLow = p.stock <= p.minStock;
                return (
                  <tr key={p.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-600">{p.sku}</span> • {p.warehouse}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                        {p.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-600">{formatMXN(p.avgCost)}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                      {formatMXN(p.salePrice)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                          margin < 15
                            ? 'bg-rose-100 text-rose-700'
                            : margin < 30
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {margin.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          isLow ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {p.stock} {p.unit}
                      </span>
                      <div className="text-[11px] text-slate-400">Mín: {p.minStock}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setKardexTarget(p)}
                          title="Ver Kardex"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <History className="h-4 w-4" />
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setPriceTarget(p);
                              setNewPriceVal(String(p.salePrice));
                              setPriceReason('');
                            }}
                            title="Cambiar precio (auditado)"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                        )}
                        {canAdjust && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustTarget(p);
                              setAdjustDelta('-1');
                              setAdjustReason('');
                            }}
                            title="Ajuste manual de stock (auditado)"
                            className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100"
                          >
                            <SlidersHorizontal className="h-4 w-4" />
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

      {/* Modal Nuevo Producto */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleCreateProduct} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Alta de Producto en Catálogo</h3>
              <button type="button" onClick={() => setShowNewModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">SKU *</label>
                <input required value={sku} onChange={(e) => setSku(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="VAL-002" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Categoría</label>
                <input value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-600">Nombre del producto *</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Ej. Bomba Centrífuga 1 HP" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Costo Promedio ($)</label>
                <input type="number" step="0.01" min="0" value={avgCost} onChange={(e) => setAvgCost(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Precio Venta ($)</label>
                <input type="number" step="0.01" min="0" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Stock Inicial</label>
                <input type="number" step="1" min="0" value={stock} onChange={(e) => setStock(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Stock Mínimo</label>
                <input type="number" step="1" min="0" value={minStock} onChange={(e) => setMinStock(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Unidad</label>
                <input value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Almacén</label>
                <input value={warehouse} onChange={(e) => setWarehouse(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setShowNewModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">
                Cancelar
              </button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">
                Guardar Producto
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Ajuste Manual (Dispara alerta de auditoría Triskel) */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleConfirmAdjust} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">Ajuste Manual de Inventario</h3>
            <p className="mt-1 text-xs text-slate-500">
              {adjustTarget.sku} — {adjustTarget.name} (Stock actual: <b>{adjustTarget.stock}</b>). Todo ajuste manual queda grabado en la bitácora inmutable de Triskel.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Variación (+ entrada / - salida o merma)</label>
                <input type="number" required value={adjustDelta} onChange={(e) => setAdjustDelta(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Motivo obligatorio *</label>
                <input required value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="Ej. Conteo físico cíclico / Daño en tarima" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">
                Cancelar
              </button>
              <button type="submit" className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700">
                Aplicar y Auditar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Cambio de Precio */}
      {priceTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleConfirmPrice} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">Actualizar Precio de Venta</h3>
            <p className="mt-1 text-xs text-slate-500">
              {priceTarget.sku} — Costo promedio: <b>{formatMXN(priceTarget.avgCost)}</b> • Precio actual: <b>{formatMXN(priceTarget.salePrice)}</b>
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Nuevo Precio ($)</label>
                <input type="number" step="0.01" min="0.01" required value={newPriceVal} onChange={(e) => setNewPriceVal(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Justificación *</label>
                <input required value={priceReason} onChange={(e) => setPriceReason(e.target.value)} placeholder="Ej. Actualización de lista de proveedor" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setPriceTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">
                Cancelar
              </button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">
                Guardar Precio
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Kardex del Producto */}
      {kardexTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Kardex — {kardexTarget.name}</h3>
                <p className="text-xs text-slate-500">SKU: {kardexTarget.sku} • Existencia actual: {kardexTarget.stock} {kardexTarget.unit}</p>
              </div>
              <button type="button" onClick={() => setKardexTarget(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {state.kardex.filter((k) => k.productId === kardexTarget.id).length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">Sin movimientos registrados para este SKU.</p>
              ) : (
                <div className="space-y-2.5">
                  {state.kardex
                    .filter((k) => k.productId === kardexTarget.id)
                    .map((k) => (
                      <div key={k.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs">
                        <div>
                          <div className="font-bold text-slate-900">
                            {k.type} • Ref: {k.referenceFolio}
                          </div>
                          <div className="text-slate-500">
                            {k.reason} — por <b>{k.actorName}</b> ({k.createdAt})
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <div className={`text-sm font-extrabold ${k.quantity >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {k.quantity >= 0 ? `+${k.quantity}` : k.quantity}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {k.previousStock} → {k.newStock}
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
