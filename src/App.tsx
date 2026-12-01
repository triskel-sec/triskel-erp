import React, { useEffect, useState } from 'react';
import { Layout, type NavSection } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { SalesView } from './components/SalesView';
import { PurchasesView } from './components/PurchasesView';
import { FinanceView } from './components/FinanceView';
import { SecurityView } from './components/SecurityView';
import type {
  AuditLogEntry,
  ErpState,
  OrderLineItem,
  PaymentMethod,
  Product,
  SupabaseConfig,
  UserSession
} from './types/erp';
import { DEMO_USERS } from './lib/seed';
import { loadErpState, resetErpState, saveErpState } from './lib/storage';
import { loadSupabaseConfig, saveSupabaseConfig } from './lib/supabaseClient';
import {
  calculateDocumentTotals,
  calculateWeightedAverageCost,
  evaluateDiscountSeverity,
  evaluatePriceChangeSeverity,
  evaluateStockAdjustSeverity,
  formatMXN,
  hasPermission,
  roundMoney,
  todayYmd
} from './lib/business';

function nowTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const App: React.FC = () => {
  const [state, setState] = useState<ErpState>(() => loadErpState());
  const [currentUser, setCurrentUser] = useState<UserSession>(DEMO_USERS[0]);
  const [section, setSection] = useState<NavSection>('dashboard');
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() => loadSupabaseConfig());
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    saveErpState(state);
  }, [state]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  // Si el usuario cambia a un rol sin permiso en la sección actual, regresar a Dashboard
  const handleChangeUser = (nextUser: UserSession) => {
    setCurrentUser(nextUser);
    const permMap: Record<NavSection, Parameters<typeof hasPermission>[1]> = {
      dashboard: 'dashboard:view',
      inventory: 'inventory:view',
      sales: 'sales:view',
      purchases: 'purchases:view',
      finance: 'finance:view',
      security: 'security:view'
    };
    if (!hasPermission(nextUser.role, permMap[section])) {
      setSection('dashboard');
    }
    showToast(`Sesión simulada como ${nextUser.name}`);
  };

  const makeAudit = (
    severity: AuditLogEntry['severity'],
    module: AuditLogEntry['module'],
    action: string,
    summary: string,
    metadata?: AuditLogEntry['metadata']
  ): AuditLogEntry => ({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    severity,
    module,
    action,
    summary,
    actorName: currentUser.name,
    actorRole: currentUser.role,
    metadata,
    createdAt: nowTimestamp()
  });

  // 1. INVENTARIO
  const handleAddProduct = (p: Omit<Product, 'id' | 'active'>) => {
    const newProd: Product = { ...p, id: `prd-${Date.now()}`, active: true };
    const ts = nowTimestamp();
    setState((prev) => ({
      ...prev,
      products: [newProd, ...prev.products],
      kardex:
        newProd.stock > 0
          ? [
              {
                id: `kdx-${Date.now()}`,
                productId: newProd.id,
                sku: newProd.sku,
                productName: newProd.name,
                type: 'AJUSTE_MANUAL',
                quantity: newProd.stock,
                previousStock: 0,
                newStock: newProd.stock,
                unitCost: newProd.avgCost,
                referenceFolio: 'ALTA-INI',
                reason: 'Alta de inventario inicial',
                actorName: currentUser.name,
                createdAt: ts
              },
              ...prev.kardex
            ]
          : prev.kardex,
      auditLogs: [
        makeAudit('INFO', 'INVENTARIO', 'ALTA_PRODUCTO', `Nuevo producto ${newProd.sku} (${newProd.name}) con stock inicial ${newProd.stock}.`),
        ...prev.auditLogs
      ]
    }));
    showToast(`Producto ${newProd.sku} agregado al catálogo.`);
  };

  const handleUpdatePrice = (productId: string, newPrice: number, reason: string) => {
    const prod = state.products.find((p) => p.id === productId);
    if (!prod) return;
    const sev = evaluatePriceChangeSeverity(prod.salePrice, newPrice, prod.avgCost);
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === productId ? { ...p, salePrice: roundMoney(newPrice) } : p)),
      auditLogs: [
        makeAudit(
          sev,
          'INVENTARIO',
          sev === 'CRITICAL' ? 'PRECIO_BAJO_COSTO' : 'CAMBIO_PRECIO',
          `Precio de ${prod.sku} modificado de ${formatMXN(prod.salePrice)} a ${formatMXN(newPrice)} (costo: ${formatMXN(prod.avgCost)}). Motivo: ${reason}`,
          { sku: prod.sku, oldPrice: prod.salePrice, newPrice }
        ),
        ...prev.auditLogs
      ]
    }));
    showToast(sev === 'CRITICAL' ? '⚠️ Alerta CRÍTICA registrada: precio debajo del costo.' : 'Precio actualizado y auditado.');
  };

  const handleAdjustStock = (productId: string, delta: number, reason: string) => {
    const prod = state.products.find((p) => p.id === productId);
    if (!prod) return;
    const nextStock = Math.max(0, prod.stock + delta);
    const sev = evaluateStockAdjustSeverity(delta, state.org.maxManualAdjustWithoutAlert);
    const folio = `AJU-${String(state.kardex.length + 1).padStart(3, '0')}`;

    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === productId ? { ...p, stock: nextStock } : p)),
      kardex: [
        {
          id: `kdx-${Date.now()}`,
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          type: 'AJUSTE_MANUAL',
          quantity: delta,
          previousStock: prod.stock,
          newStock: nextStock,
          unitCost: prod.avgCost,
          referenceFolio: folio,
          reason,
          actorName: currentUser.name,
          createdAt: nowTimestamp()
        },
        ...prev.kardex
      ],
      auditLogs: [
        makeAudit(
          sev,
          'INVENTARIO',
          sev === 'CRITICAL' ? 'AJUSTE_NEGATIVO_ALTO' : 'AJUSTE_MANUAL_STOCK',
          `Ajuste manual (${delta >= 0 ? `+${delta}` : delta}) en ${prod.sku} (${prod.stock} → ${nextStock}). Motivo: ${reason}`,
          { sku: prod.sku, delta }
        ),
        ...prev.auditLogs
      ]
    }));
    showToast(`Ajuste ${folio} aplicado (${delta >= 0 ? `+${delta}` : delta} u.) y registrado en bitácora.`);
  };

  // 2. VENTAS Y COTIZACIONES
  const handleCreateSale = (payload: {
    customerId: string;
    asConfirmed: boolean;
    discountPct: number;
    notes: string;
    items: OrderLineItem[];
  }) => {
    const customer = state.customers.find((c) => c.id === payload.customerId);
    if (!customer) return;

    if (payload.asConfirmed) {
      for (const it of payload.items) {
        const prod = state.products.find((p) => p.id === it.productId);
        if (!prod || prod.stock < it.quantity) {
          showToast(`❌ Stock insuficiente para ${it.sku} (disponible: ${prod?.stock ?? 0}).`);
          return;
        }
      }
    }

    const totals = calculateDocumentTotals(payload.items, payload.discountPct, state.org.ivaRate);
    const num = String(state.sales.length + 1).padStart(3, '0');
    const folio = `${payload.asConfirmed ? 'VTA' : 'COT'}-2026-${num}`;
    const ts = nowTimestamp();

    const newSale = {
      id: `vta-${Date.now()}`,
      folio,
      customerId: customer.id,
      customerName: customer.name,
      customerRfc: customer.rfc,
      status: payload.asConfirmed ? ('CONFIRMADA' as const) : ('COTIZACION' as const),
      items: payload.items,
      discountPct: payload.discountPct,
      subtotal: totals.subtotal,
      iva: totals.iva,
      total: totals.total,
      paidAmount: 0,
      dueDate: todayYmd(customer.creditDays),
      notes: payload.notes,
      createdBy: currentUser.name,
      createdAt: ts
    };

    const discSev = evaluateDiscountSeverity(payload.discountPct, state.org.maxDiscountWithoutAlert);

    setState((prev) => {
      let nextProducts = prev.products;
      const newKardex = [...prev.kardex];

      if (payload.asConfirmed) {
        nextProducts = prev.products.map((p) => {
          const line = payload.items.find((i) => i.productId === p.id);
          if (!line) return p;
          const newStock = p.stock - line.quantity;
          newKardex.unshift({
            id: `kdx-${Date.now()}-${p.id}`,
            productId: p.id,
            sku: p.sku,
            productName: p.name,
            type: 'SALIDA_VENTA',
            quantity: -line.quantity,
            previousStock: p.stock,
            newStock,
            unitCost: p.avgCost,
            referenceFolio: folio,
            reason: `Venta confirmada a ${customer.name}`,
            actorName: currentUser.name,
            createdAt: ts
          });
          return { ...p, stock: newStock };
        });
      }

      return {
        ...prev,
        products: nextProducts,
        kardex: newKardex,
        sales: [newSale, ...prev.sales],
        auditLogs: [
          makeAudit(
            discSev,
            'VENTAS',
            discSev === 'INFO' ? 'EMISION_DOCUMENTO' : 'DESCUENTO_SOBRE_UMBRAL',
            `${folio} para ${customer.name} por ${formatMXN(totals.total)} (descuento: ${payload.discountPct}%).`,
            { folio, discountPct: payload.discountPct, total: totals.total }
          ),
          ...prev.auditLogs
        ]
      };
    });

    showToast(`✅ ${folio} emitida correctamente (${formatMXN(totals.total)}).`);
  };

  const handleConfirmQuote = (saleId: string) => {
    const quote = state.sales.find((s) => s.id === saleId && s.status === 'COTIZACION');
    if (!quote) return;

    for (const it of quote.items) {
      const prod = state.products.find((p) => p.id === it.productId);
      if (!prod || prod.stock < it.quantity) {
        showToast(`❌ Stock insuficiente en ${it.sku} para confirmar esta cotización.`);
        return;
      }
    }

    const newFolio = quote.folio.replace(/^COT-/, 'VTA-');
    const ts = nowTimestamp();

    setState((prev) => {
      const newKardex = [...prev.kardex];
      const nextProducts = prev.products.map((p) => {
        const line = quote.items.find((i) => i.productId === p.id);
        if (!line) return p;
        const newStock = p.stock - line.quantity;
        newKardex.unshift({
          id: `kdx-${Date.now()}-${p.id}`,
          productId: p.id,
          sku: p.sku,
          productName: p.name,
          type: 'SALIDA_VENTA',
          quantity: -line.quantity,
          previousStock: p.stock,
          newStock,
          unitCost: p.avgCost,
          referenceFolio: newFolio,
          reason: `Conversión de cotización ${quote.folio}`,
          actorName: currentUser.name,
          createdAt: ts
        });
        return { ...p, stock: newStock };
      });

      return {
        ...prev,
        products: nextProducts,
        kardex: newKardex,
        sales: prev.sales.map((s) => (s.id === saleId ? { ...s, folio: newFolio, status: 'CONFIRMADA' } : s)),
        auditLogs: [
          makeAudit('INFO', 'VENTAS', 'CONVERSION_COTIZACION', `Cotización ${quote.folio} convertida a venta ${newFolio} y stock descontado.`),
          ...prev.auditLogs
        ]
      };
    });
    showToast(`✅ Cotización confirmada como ${newFolio}.`);
  };

  const handleCancelSale = (saleId: string, reason: string) => {
    const sale = state.sales.find((s) => s.id === saleId && s.status === 'CONFIRMADA');
    if (!sale) return;
    const ts = nowTimestamp();

    setState((prev) => {
      const newKardex = [...prev.kardex];
      const nextProducts = prev.products.map((p) => {
        const line = sale.items.find((i) => i.productId === p.id);
        if (!line) return p;
        const newStock = p.stock + line.quantity;
        newKardex.unshift({
          id: `kdx-${Date.now()}-${p.id}`,
          productId: p.id,
          sku: p.sku,
          productName: p.name,
          type: 'DEVOLUCION',
          quantity: line.quantity,
          previousStock: p.stock,
          newStock,
          unitCost: p.avgCost,
          referenceFolio: sale.folio,
          reason: `Cancelación de venta: ${reason}`,
          actorName: currentUser.name,
          createdAt: ts
        });
        return { ...p, stock: newStock };
      });

      return {
        ...prev,
        products: nextProducts,
        kardex: newKardex,
        sales: prev.sales.map((s) => (s.id === saleId ? { ...s, status: 'CANCELADA' } : s)),
        auditLogs: [
          makeAudit('CRITICAL', 'VENTAS', 'CANCELACION_VENTA', `Venta ${sale.folio} (${formatMXN(sale.total)}) cancelada. Motivo: ${reason}`),
          ...prev.auditLogs
        ]
      };
    });
    showToast(`Venta ${sale.folio} cancelada y stock reintegrado.`);
  };

  // 3. COMPRAS
  const handleCreatePurchase = (supplierId: string, items: OrderLineItem[]) => {
    const sup = state.suppliers.find((s) => s.id === supplierId);
    if (!sup) return;
    const totals = calculateDocumentTotals(items, 0, state.org.ivaRate);
    const folio = `OC-2026-${String(state.purchases.length + 1).padStart(3, '0')}`;

    setState((prev) => ({
      ...prev,
      purchases: [
        {
          id: `oc-${Date.now()}`,
          folio,
          supplierId: sup.id,
          supplierName: sup.name,
          status: 'BORRADOR',
          items,
          subtotal: totals.subtotal,
          iva: totals.iva,
          total: totals.total,
          paidAmount: 0,
          dueDate: todayYmd(sup.paymentDays),
          createdBy: currentUser.name,
          createdAt: nowTimestamp()
        },
        ...prev.purchases
      ],
      auditLogs: [
        makeAudit('INFO', 'COMPRAS', 'CREACION_OC', `Orden de compra ${folio} creada para ${sup.name} (${formatMXN(totals.total)}).`),
        ...prev.auditLogs
      ]
    }));
    showToast(`Orden de compra ${folio} creada.`);
  };

  const handleReceivePurchase = (purchaseId: string) => {
    const oc = state.purchases.find((p) => p.id === purchaseId && p.status === 'BORRADOR');
    if (!oc) return;
    const ts = nowTimestamp();

    setState((prev) => {
      const newKardex = [...prev.kardex];
      const nextProducts = prev.products.map((p) => {
        const line = oc.items.find((i) => i.productId === p.id);
        if (!line) return p;
        const nextAvgCost = calculateWeightedAverageCost(p.stock, p.avgCost, line.quantity, line.unitCost);
        const nextStock = p.stock + line.quantity;
        newKardex.unshift({
          id: `kdx-${Date.now()}-${p.id}`,
          productId: p.id,
          sku: p.sku,
          productName: p.name,
          type: 'ENTRADA_COMPRA',
          quantity: line.quantity,
          previousStock: p.stock,
          newStock: nextStock,
          unitCost: line.unitCost,
          referenceFolio: oc.folio,
          reason: `Recepción de mercancía (${oc.supplierName})`,
          actorName: currentUser.name,
          createdAt: ts
        });
        return { ...p, stock: nextStock, avgCost: nextAvgCost };
      });

      return {
        ...prev,
        products: nextProducts,
        kardex: newKardex,
        purchases: prev.purchases.map((p) => (p.id === purchaseId ? { ...p, status: 'RECIBIDA' } : p)),
        auditLogs: [
          makeAudit('INFO', 'COMPRAS', 'RECEPCION_OC', `OC ${oc.folio} recibida en almacén. Costos promedio e inventario actualizados.`),
          ...prev.auditLogs
        ]
      };
    });
    showToast(`✅ ${oc.folio} recibida: inventario y costos promedio actualizados.`);
  };

  // 4. FINANZAS (CxC / CxP)
  const handleRegisterPayment = (payload: {
    direction: 'COBRO_CXC' | 'PAGO_CXP';
    referenceId: string;
    amount: number;
    method: PaymentMethod;
    notes: string;
  }) => {
    const ts = nowTimestamp();
    if (payload.direction === 'COBRO_CXC') {
      const sale = state.sales.find((s) => s.id === payload.referenceId);
      if (!sale) return;
      setState((prev) => ({
        ...prev,
        sales: prev.sales.map((s) =>
          s.id === sale.id ? { ...s, paidAmount: roundMoney(s.paidAmount + payload.amount) } : s
        ),
        payments: [
          {
            id: `pay-${Date.now()}`,
            direction: 'COBRO_CXC',
            referenceId: sale.id,
            referenceFolio: sale.folio,
            partyName: sale.customerName,
            amount: roundMoney(payload.amount),
            method: payload.method,
            notes: payload.notes,
            actorName: currentUser.name,
            createdAt: ts
          },
          ...prev.payments
        ],
        auditLogs: [
          makeAudit('INFO', 'FINANZAS', 'COBRO_REGISTRADO', `Cobro de ${formatMXN(payload.amount)} (${payload.method}) aplicado a ${sale.folio}.`),
          ...prev.auditLogs
        ]
      }));
      showToast(`Cobro de ${formatMXN(payload.amount)} aplicado a ${sale.folio}.`);
    } else {
      const oc = state.purchases.find((p) => p.id === payload.referenceId);
      if (!oc) return;
      setState((prev) => ({
        ...prev,
        purchases: prev.purchases.map((p) =>
          p.id === oc.id ? { ...p, paidAmount: roundMoney(p.paidAmount + payload.amount) } : p
        ),
        payments: [
          {
            id: `pay-${Date.now()}`,
            direction: 'PAGO_CXP',
            referenceId: oc.id,
            referenceFolio: oc.folio,
            partyName: oc.supplierName,
            amount: roundMoney(payload.amount),
            method: payload.method,
            notes: payload.notes,
            actorName: currentUser.name,
            createdAt: ts
          },
          ...prev.payments
        ],
        auditLogs: [
          makeAudit('INFO', 'FINANZAS', 'PAGO_PROVEEDOR', `Pago de ${formatMXN(payload.amount)} (${payload.method}) aplicado a ${oc.folio}.`),
          ...prev.auditLogs
        ]
      }));
      showToast(`Pago de ${formatMXN(payload.amount)} aplicado a ${oc.folio}.`);
    }
  };

  // 5. SEGURIDAD
  const handleUpdateThresholds = (maxDiscount: number, maxAdjust: number) => {
    setState((prev) => ({
      ...prev,
      org: {
        ...prev.org,
        maxDiscountWithoutAlert: maxDiscount,
        maxManualAdjustWithoutAlert: maxAdjust
      },
      auditLogs: [
        makeAudit('WARN', 'SEGURIDAD', 'CAMBIO_UMBRAL_ANTIFRAUDE', `Umbrales actualizados: descuento máx ${maxDiscount}%, ajuste negativo crítico ${maxAdjust} u.`),
        ...prev.auditLogs
      ]
    }));
    showToast('Políticas anti-fraude actualizadas y auditadas.');
  };

  const criticalAlertsCount = state.auditLogs.filter((l) => l.severity === 'CRITICAL').length;
  const lowStockCount = state.products.filter((p) => p.active && p.stock <= p.minStock).length;

  return (
    <>
      {toast && (
        <div className="no-print fixed right-4 top-4 z-50 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-xl ring-1 ring-slate-700">
          {toast}
        </div>
      )}

      <Layout
        activeSection={section}
        onSelectSection={setSection}
        currentUser={currentUser}
        onChangeUser={handleChangeUser}
        orgName={state.org.name}
        criticalAlertsCount={criticalAlertsCount}
        lowStockCount={lowStockCount}
        supabaseConnected={Boolean(supabaseConfig.url && supabaseConfig.anonKey)}
      >
        {section === 'dashboard' && <DashboardView state={state} onNavigate={setSection} />}
        {section === 'inventory' && (
          <InventoryView
            state={state}
            currentUser={currentUser}
            onAddProduct={handleAddProduct}
            onUpdatePrice={handleUpdatePrice}
            onAdjustStock={handleAdjustStock}
          />
        )}
        {section === 'sales' && (
          <SalesView
            state={state}
            currentUser={currentUser}
            onCreateSale={handleCreateSale}
            onConfirmQuote={handleConfirmQuote}
            onCancelSale={handleCancelSale}
          />
        )}
        {section === 'purchases' && (
          <PurchasesView
            state={state}
            currentUser={currentUser}
            onCreatePurchase={handleCreatePurchase}
            onReceivePurchase={handleReceivePurchase}
          />
        )}
        {section === 'finance' && (
          <FinanceView state={state} currentUser={currentUser} onRegisterPayment={handleRegisterPayment} />
        )}
        {section === 'security' && (
          <SecurityView
            state={state}
            currentUser={currentUser}
            supabaseConfig={supabaseConfig}
            onSaveSupabase={(cfg) => {
              saveSupabaseConfig(cfg);
              setSupabaseConfig(cfg);
            }}
            onUpdateThresholds={handleUpdateThresholds}
            onResetDemo={() => {
              setState(resetErpState());
              showToast('Datos de demostración restablecidos.');
            }}
          />
        )}
      </Layout>
    </>
  );
};
