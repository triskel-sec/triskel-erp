import React, { useEffect, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { Layout, type NavSection } from './components/Layout';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { CustomersView } from './components/CustomersView';
import { SuppliersView } from './components/SuppliersView';
import { SalesView } from './components/SalesView';
import { PurchasesView } from './components/PurchasesView';
import { FinanceView } from './components/FinanceView';
import { SecurityView } from './components/SecurityView';
import type {
  AuditLogEntry,
  Customer,
  ErpState,
  FinancialPayment,
  KardexMovement,
  OrderLineItem,
  PaymentMethod,
  Product,
  PurchaseOrder,
  SalesOrder,
  SupabaseConfig,
  Supplier,
  UserSession
} from './types/erp';
import { DEMO_USERS } from './lib/seed';
import { loadErpState, resetErpState, saveErpState } from './lib/storage';
import { buildSupabaseClient, loadSupabaseConfig, saveSupabaseConfig } from './lib/supabaseClient';
import { cloudSync, fetchSupabaseWorkspace } from './lib/supabaseRepository';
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
  const [sessionMode, setSessionMode] = useState<'gate' | 'demo' | 'supabase'>('gate');
  const [state, setState] = useState<ErpState>(() => loadErpState());
  const [currentUser, setCurrentUser] = useState<UserSession>(DEMO_USERS[0]);
  const [section, setSection] = useState<NavSection>('dashboard');
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() => loadSupabaseConfig());
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3400);
  };

  // Verificar si ya existe sesión activa en Supabase al cargar
  useEffect(() => {
    const client = buildSupabaseClient(supabaseConfig);
    if (!client) return;
    client.auth.getSession().then(({ data }) => {
      if (data.session) {
        loadCloudWorkspace();
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (sessionMode === 'demo') {
      saveErpState(state);
    }
  }, [state, sessionMode]);

  const loadCloudWorkspace = async () => {
    const client = buildSupabaseClient(supabaseConfig);
    if (!client) return;
    try {
      const ws = await fetchSupabaseWorkspace(client);
      setCurrentUser(ws.user);
      setState(ws.state);
      setSessionMode('supabase');
      setSection('dashboard');
      showToast(`Conectado a ${ws.state.org.name} (PostgreSQL RLS)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error cargando organización desde Supabase.');
    }
  };

  const handleLogout = async () => {
    if (sessionMode === 'supabase') {
      const client = buildSupabaseClient(supabaseConfig);
      if (client) await client.auth.signOut();
    }
    setSessionMode('gate');
  };

  const getCloudCtx = () => {
    if (sessionMode !== 'supabase' || !currentUser.orgId) return null;
    const client = buildSupabaseClient(supabaseConfig);
    if (!client) return null;
    return { client, orgId: currentUser.orgId };
  };

  const handleChangeUser = (nextUser: UserSession) => {
    setCurrentUser(nextUser);
    const permMap: Record<NavSection, Parameters<typeof hasPermission>[1]> = {
      dashboard: 'dashboard:view',
      inventory: 'inventory:view',
      customers: 'customers:view',
      suppliers: 'suppliers:view',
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
  ): AuditLogEntry => {
    const log: AuditLogEntry = {
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      severity,
      module,
      action,
      summary,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      metadata,
      createdAt: nowTimestamp()
    };
    const ctx = getCloudCtx();
    if (ctx) {
      cloudSync.insertAudit(ctx.client, ctx.orgId, log).catch(console.error);
    }
    return log;
  };

  // ==========================================================================
  // CLIENTES (CRM)
  // ==========================================================================
  const handleSaveCustomer = (data: Omit<Customer, 'id'> & { id?: string }) => {
    const isNew = !data.id;
    const customer: Customer = {
      ...data,
      id: data.id || `cli-${Date.now()}`
    };

    const existing = state.customers.find((c) => c.id === customer.id);
    const statusChangedToBlocked = existing && existing.creditStatus !== 'BLOQUEADO' && customer.creditStatus === 'BLOQUEADO';

    setState((prev) => ({
      ...prev,
      customers: isNew
        ? [customer, ...prev.customers]
        : prev.customers.map((c) => (c.id === customer.id ? customer : c)),
      auditLogs: [
        makeAudit(
          statusChangedToBlocked ? 'WARN' : 'INFO',
          'CLIENTES',
          isNew ? 'ALTA_CLIENTE' : 'ACTUALIZACION_CLIENTE',
          `${isNew ? 'Alta' : 'Edición'} de cliente ${customer.name} (${customer.rfc}) • Límite: ${formatMXN(customer.creditLimit)} • Estatus: ${customer.creditStatus}.`
        ),
        ...prev.auditLogs
      ]
    }));

    const ctx = getCloudCtx();
    if (ctx) {
      cloudSync.upsertCustomer(ctx.client, ctx.orgId, customer, isNew).catch((e) => showToast(`Error BD: ${e.message}`));
    }
    showToast(`Expediente de ${customer.name} guardado.`);
  };

  // ==========================================================================
  // PROVEEDORES (SRM + MAKER-CHECKER CLABE)
  // ==========================================================================
  const handleCreateSupplier = (payload: {
    name: string;
    rfc: string;
    contactName: string;
    email: string;
    phone: string;
    paymentDays: number;
    bankName: string;
    clabe: string;
  }) => {
    const sup: Supplier = {
      id: `sup-${Date.now()}`,
      ...payload,
      clabeVerified: true,
      pendingBankChange: null
    };
    setState((prev) => ({
      ...prev,
      suppliers: [sup, ...prev.suppliers],
      auditLogs: [
        makeAudit(
          'INFO',
          'PROVEEDORES',
          'ALTA_PROVEEDOR',
          `Alta de proveedor ${sup.name} (${sup.rfc}) con cuenta ${sup.bankName} verificada.`
        ),
        ...prev.auditLogs
      ]
    }));
    const ctx = getCloudCtx();
    if (ctx) {
      cloudSync.upsertSupplier(ctx.client, ctx.orgId, sup, true).catch((e) => showToast(`Error BD: ${e.message}`));
    }
    showToast(`Proveedor ${sup.name} dado de alta con CLABE verificada.`);
  };

  const handleUpdateSupplierInfo = (
    supplierId: string,
    payload: { name: string; rfc: string; contactName: string; email: string; phone: string; paymentDays: number }
  ) => {
    const existing = state.suppliers.find((s) => s.id === supplierId);
    if (!existing) return;
    const updated: Supplier = { ...existing, ...payload };
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) => (s.id === supplierId ? updated : s)),
      auditLogs: [
        makeAudit('INFO', 'PROVEEDORES', 'EDICION_PROVEEDOR', `Datos comerciales actualizados para ${updated.name}.`),
        ...prev.auditLogs
      ]
    }));
    const ctx = getCloudCtx();
    if (ctx) {
      cloudSync.upsertSupplier(ctx.client, ctx.orgId, updated, false).catch(console.error);
    }
    showToast('Datos del proveedor actualizados.');
  };

  const handleRequestClabeChange = (
    supplierId: string,
    newClabe: string,
    newBankName: string,
    reason: string,
    phoneVerified: boolean
  ) => {
    const existing = state.suppliers.find((s) => s.id === supplierId);
    if (!existing) return;
    const updated: Supplier = {
      ...existing,
      pendingBankChange: {
        bankName: newBankName,
        clabe: newClabe,
        requestedBy: currentUser.name,
        reason,
        phoneVerified,
        requestedAt: nowTimestamp()
      }
    };
    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) => (s.id === supplierId ? updated : s)),
      auditLogs: [
        makeAudit(
          phoneVerified ? 'WARN' : 'CRITICAL',
          'PROVEEDORES',
          'SOLICITUD_CAMBIO_CLABE',
          `Solicitud de cambio de CLABE en ${existing.name} (${existing.bankName} → ${newBankName}). Verificación telefónica: ${phoneVerified ? 'SÍ' : 'NO'}. Motivo: ${reason}`
        ),
        ...prev.auditLogs
      ]
    }));
    const ctx = getCloudCtx();
    if (ctx) {
      cloudSync.upsertSupplier(ctx.client, ctx.orgId, updated, false).catch(console.error);
    }
    showToast('🔒 Cambio de CLABE retenido en bandeja Maker-Checker hasta autorización.');
  };

  const handleResolveClabeChange = (supplierId: string, approve: boolean) => {
    const existing = state.suppliers.find((s) => s.id === supplierId && s.pendingBankChange);
    if (!existing || !existing.pendingBankChange) return;
    const req = existing.pendingBankChange;

    const updated: Supplier = approve
      ? {
          ...existing,
          bankName: req.bankName,
          clabe: req.clabe,
          clabeVerified: true,
          pendingBankChange: null
        }
      : {
          ...existing,
          pendingBankChange: null
        };

    setState((prev) => ({
      ...prev,
      suppliers: prev.suppliers.map((s) => (s.id === supplierId ? updated : s)),
      auditLogs: [
        makeAudit(
          approve ? 'WARN' : 'CRITICAL',
          'PROVEEDORES',
          approve ? 'CLABE_AUTORIZADA' : 'CLABE_RECHAZADA_SOSPECHOSA',
          approve
            ? `Nueva CLABE autorizada para ${existing.name} (${req.bankName} • ${req.clabe}) por ${currentUser.name}.`
            : `Solicitud de cambio de CLABE RECHAZADA en ${existing.name} (${req.bankName} • ${req.clabe}). Se conserva cuenta original ${existing.bankName}.`
        ),
        ...prev.auditLogs
      ]
    }));
    const ctx = getCloudCtx();
    if (ctx) {
      cloudSync.upsertSupplier(ctx.client, ctx.orgId, updated, false).catch(console.error);
    }
    showToast(approve ? '✅ Nueva CLABE autorizada y activa.' : '🛑 Solicitud de cambio de CLABE rechazada.');
  };

  // ==========================================================================
  // INVENTARIO
  // ==========================================================================
  const handleAddProduct = async (p: Omit<Product, 'id' | 'active'>) => {
    let newId = `prd-${Date.now()}`;
    const ctx = getCloudCtx();
    const tempProd: Product = { ...p, id: newId, active: true };

    if (ctx) {
      try {
        newId = await cloudSync.insertProduct(ctx.client, ctx.orgId, tempProd);
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Error guardando producto en Supabase.');
        return;
      }
    }

    const newProd: Product = { ...tempProd, id: newId };
    const ts = nowTimestamp();
    const kdx: KardexMovement | null =
      newProd.stock > 0
        ? {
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
          }
        : null;

    if (ctx && kdx) {
      cloudSync.insertKardex(ctx.client, ctx.orgId, kdx).catch(console.error);
    }

    setState((prev) => ({
      ...prev,
      products: [newProd, ...prev.products],
      kardex: kdx ? [kdx, ...prev.kardex] : prev.kardex,
      auditLogs: [
        makeAudit('INFO', 'INVENTARIO', 'ALTA_PRODUCTO', `Nuevo SKU ${newProd.sku} (${newProd.name}) con stock ${newProd.stock}.`),
        ...prev.auditLogs
      ]
    }));
    showToast(`Producto ${newProd.sku} agregado.`);
  };

  const handleUpdatePrice = (productId: string, newPrice: number, reason: string) => {
    const prod = state.products.find((p) => p.id === productId);
    if (!prod) return;
    const cleanPrice = roundMoney(newPrice);
    const sev = evaluatePriceChangeSeverity(prod.salePrice, cleanPrice, prod.avgCost);
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === productId ? { ...p, salePrice: cleanPrice } : p)),
      auditLogs: [
        makeAudit(
          sev,
          'INVENTARIO',
          sev === 'CRITICAL' ? 'PRECIO_BAJO_COSTO' : 'CAMBIO_PRECIO',
          `Precio de ${prod.sku} cambiado de ${formatMXN(prod.salePrice)} a ${formatMXN(cleanPrice)} (costo: ${formatMXN(prod.avgCost)}). Motivo: ${reason}`
        ),
        ...prev.auditLogs
      ]
    }));
    const ctx = getCloudCtx();
    if (ctx) cloudSync.updateProductFields(ctx.client, productId, { sale_price: cleanPrice }).catch(console.error);
    showToast(sev === 'CRITICAL' ? '⚠️ Alerta CRÍTICA: precio debajo del costo.' : 'Precio actualizado.');
  };

  const handleAdjustStock = (productId: string, delta: number, reason: string) => {
    const prod = state.products.find((p) => p.id === productId);
    if (!prod) return;
    const nextStock = Math.max(0, prod.stock + delta);
    const sev = evaluateStockAdjustSeverity(delta, state.org.maxManualAdjustWithoutAlert);
    const folio = `AJU-${String(state.kardex.length + 1).padStart(3, '0')}`;
    const kdx: KardexMovement = {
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
    };

    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === productId ? { ...p, stock: nextStock } : p)),
      kardex: [kdx, ...prev.kardex],
      auditLogs: [
        makeAudit(
          sev,
          'INVENTARIO',
          sev === 'CRITICAL' ? 'AJUSTE_NEGATIVO_ALTO' : 'AJUSTE_MANUAL_STOCK',
          `Ajuste (${delta >= 0 ? `+${delta}` : delta}) en ${prod.sku} (${prod.stock} → ${nextStock}). Motivo: ${reason}`
        ),
        ...prev.auditLogs
      ]
    }));
    const ctx = getCloudCtx();
    if (ctx) {
      cloudSync.updateProductFields(ctx.client, productId, { stock: nextStock }).catch(console.error);
      cloudSync.insertKardex(ctx.client, ctx.orgId, kdx).catch(console.error);
    }
    showToast(`Ajuste ${folio} aplicado.`);
  };

  // ==========================================================================
  // VENTAS Y COTIZACIONES (CON BLOQUEO DE CRÉDITO)
  // ==========================================================================
  const handleCreateSale = async (payload: {
    customerId: string;
    asConfirmed: boolean;
    discountPct: number;
    notes: string;
    creditOverrideApproved: boolean;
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

    const newSale: SalesOrder = {
      id: `vta-${Date.now()}`,
      folio,
      customerId: customer.id,
      customerName: customer.name,
      customerRfc: customer.rfc,
      status: payload.asConfirmed ? 'CONFIRMADA' : 'COTIZACION',
      items: payload.items,
      discountPct: payload.discountPct,
      subtotal: totals.subtotal,
      iva: totals.iva,
      total: totals.total,
      paidAmount: 0,
      dueDate: todayYmd(customer.creditDays),
      notes: payload.notes,
      creditOverrideBy: payload.creditOverrideApproved ? currentUser.name : undefined,
      createdBy: currentUser.name,
      createdAt: ts
    };

    const ctx = getCloudCtx();
    if (ctx) {
      try {
        newSale.id = await cloudSync.insertSale(ctx.client, ctx.orgId, newSale);
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Error guardando venta.');
        return;
      }
    }

    const discSev = payload.creditOverrideApproved
      ? 'CRITICAL'
      : evaluateDiscountSeverity(payload.discountPct, state.org.maxDiscountWithoutAlert);

    setState((prev) => {
      let nextProducts = prev.products;
      const newKardex = [...prev.kardex];

      if (payload.asConfirmed) {
        nextProducts = prev.products.map((p) => {
          const line = payload.items.find((i) => i.productId === p.id);
          if (!line) return p;
          const newStock = p.stock - line.quantity;
          const kdx: KardexMovement = {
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
          };
          newKardex.unshift(kdx);
          if (ctx) {
            cloudSync.updateProductFields(ctx.client, p.id, { stock: newStock }).catch(console.error);
            cloudSync.insertKardex(ctx.client, ctx.orgId, kdx).catch(console.error);
          }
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
            payload.creditOverrideApproved
              ? 'EXCEPCION_CREDITO_AUTORIZADA'
              : discSev === 'INFO'
                ? 'EMISION_DOCUMENTO'
                : 'DESCUENTO_SOBRE_UMBRAL',
            `${folio} para ${customer.name} por ${formatMXN(totals.total)} (desc: ${payload.discountPct}%)${payload.creditOverrideApproved ? ` [Excepción de crédito firmada por ${currentUser.name}]` : ''}.`
          ),
          ...prev.auditLogs
        ]
      };
    });

    showToast(`✅ ${folio} emitida (${formatMXN(totals.total)}).`);
  };

  const handleConfirmQuote = (saleId: string, creditOverrideApproved: boolean) => {
    const quote = state.sales.find((s) => s.id === saleId && s.status === 'COTIZACION');
    if (!quote) return;

    for (const it of quote.items) {
      const prod = state.products.find((p) => p.id === it.productId);
      if (!prod || prod.stock < it.quantity) {
        showToast(`❌ Stock insuficiente en ${it.sku} para confirmar.`);
        return;
      }
    }

    const newFolio = quote.folio.replace(/^COT-/, 'VTA-');
    const ts = nowTimestamp();
    const ctx = getCloudCtx();

    setState((prev) => {
      const newKardex = [...prev.kardex];
      const nextProducts = prev.products.map((p) => {
        const line = quote.items.find((i) => i.productId === p.id);
        if (!line) return p;
        const newStock = p.stock - line.quantity;
        const kdx: KardexMovement = {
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
        };
        newKardex.unshift(kdx);
        if (ctx) {
          cloudSync.updateProductFields(ctx.client, p.id, { stock: newStock }).catch(console.error);
          cloudSync.insertKardex(ctx.client, ctx.orgId, kdx).catch(console.error);
        }
        return { ...p, stock: newStock };
      });

      if (ctx) {
        cloudSync
          .updateSale(ctx.client, saleId, {
            folio: newFolio,
            status: 'CONFIRMADA',
            credit_override_by: creditOverrideApproved ? currentUser.name : undefined
          })
          .catch(console.error);
      }

      return {
        ...prev,
        products: nextProducts,
        kardex: newKardex,
        sales: prev.sales.map((s) =>
          s.id === saleId
            ? { ...s, folio: newFolio, status: 'CONFIRMADA', creditOverrideBy: creditOverrideApproved ? currentUser.name : undefined }
            : s
        ),
        auditLogs: [
          makeAudit(
            creditOverrideApproved ? 'CRITICAL' : 'INFO',
            'VENTAS',
            creditOverrideApproved ? 'EXCEPCION_CREDITO_COTIZACION' : 'CONVERSION_COTIZACION',
            `Cotización ${quote.folio} convertida a venta ${newFolio}${creditOverrideApproved ? ` con excepción de crédito por ${currentUser.name}` : ''}.`
          ),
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
    const ctx = getCloudCtx();

    setState((prev) => {
      const newKardex = [...prev.kardex];
      const nextProducts = prev.products.map((p) => {
        const line = sale.items.find((i) => i.productId === p.id);
        if (!line) return p;
        const newStock = p.stock + line.quantity;
        const kdx: KardexMovement = {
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
        };
        newKardex.unshift(kdx);
        if (ctx) {
          cloudSync.updateProductFields(ctx.client, p.id, { stock: newStock }).catch(console.error);
          cloudSync.insertKardex(ctx.client, ctx.orgId, kdx).catch(console.error);
        }
        return { ...p, stock: newStock };
      });

      if (ctx) cloudSync.updateSale(ctx.client, saleId, { status: 'CANCELADA' }).catch(console.error);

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

  // ==========================================================================
  // COMPRAS Y FINANZAS
  // ==========================================================================
  const handleCreatePurchase = async (supplierId: string, items: OrderLineItem[]) => {
    const sup = state.suppliers.find((s) => s.id === supplierId);
    if (!sup) return;
    const totals = calculateDocumentTotals(items, 0, state.org.ivaRate);
    const folio = `OC-2026-${String(state.purchases.length + 1).padStart(3, '0')}`;
    const newOc: PurchaseOrder = {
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
    };

    const ctx = getCloudCtx();
    if (ctx) {
      try {
        newOc.id = await cloudSync.insertPurchase(ctx.client, ctx.orgId, newOc);
      } catch (e) {
        showToast(e instanceof Error ? e.message : 'Error guardando OC.');
        return;
      }
    }

    setState((prev) => ({
      ...prev,
      purchases: [newOc, ...prev.purchases],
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
    const ctx = getCloudCtx();

    setState((prev) => {
      const newKardex = [...prev.kardex];
      const nextProducts = prev.products.map((p) => {
        const line = oc.items.find((i) => i.productId === p.id);
        if (!line) return p;
        const nextAvgCost = calculateWeightedAverageCost(p.stock, p.avgCost, line.quantity, line.unitCost);
        const nextStock = p.stock + line.quantity;
        const kdx: KardexMovement = {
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
        };
        newKardex.unshift(kdx);
        if (ctx) {
          cloudSync.updateProductFields(ctx.client, p.id, { stock: nextStock, avg_cost: nextAvgCost }).catch(console.error);
          cloudSync.insertKardex(ctx.client, ctx.orgId, kdx).catch(console.error);
        }
        return { ...p, stock: nextStock, avgCost: nextAvgCost };
      });

      if (ctx) cloudSync.updatePurchase(ctx.client, purchaseId, { status: 'RECIBIDA' }).catch(console.error);

      return {
        ...prev,
        products: nextProducts,
        kardex: newKardex,
        purchases: prev.purchases.map((p) => (p.id === purchaseId ? { ...p, status: 'RECIBIDA' } : p)),
        auditLogs: [
          makeAudit('INFO', 'COMPRAS', 'RECEPCION_OC', `OC ${oc.folio} recibida en almacén. Costos promedio actualizados.`),
          ...prev.auditLogs
        ]
      };
    });
    showToast(`✅ ${oc.folio} recibida en almacén.`);
  };

  const handleRegisterPayment = (payload: {
    direction: 'COBRO_CXC' | 'PAGO_CXP';
    referenceId: string;
    amount: number;
    method: PaymentMethod;
    notes: string;
  }) => {
    const ts = nowTimestamp();
    const ctx = getCloudCtx();

    if (payload.direction === 'COBRO_CXC') {
      const sale = state.sales.find((s) => s.id === payload.referenceId);
      if (!sale) return;
      const newPaid = roundMoney(sale.paidAmount + payload.amount);
      const pay: FinancialPayment = {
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
      };
      if (ctx) {
        cloudSync.updateSale(ctx.client, sale.id, { paid_amount: newPaid }).catch(console.error);
        cloudSync.insertPayment(ctx.client, ctx.orgId, pay).catch(console.error);
      }
      setState((prev) => ({
        ...prev,
        sales: prev.sales.map((s) => (s.id === sale.id ? { ...s, paidAmount: newPaid } : s)),
        payments: [pay, ...prev.payments],
        auditLogs: [
          makeAudit('INFO', 'FINANZAS', 'COBRO_REGISTRADO', `Cobro de ${formatMXN(payload.amount)} (${payload.method}) aplicado a ${sale.folio}.`),
          ...prev.auditLogs
        ]
      }));
      showToast(`Cobro de ${formatMXN(payload.amount)} aplicado.`);
    } else {
      const oc = state.purchases.find((p) => p.id === payload.referenceId);
      if (!oc) return;
      const newPaid = roundMoney(oc.paidAmount + payload.amount);
      const pay: FinancialPayment = {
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
      };
      if (ctx) {
        cloudSync.updatePurchase(ctx.client, oc.id, { paid_amount: newPaid }).catch(console.error);
        cloudSync.insertPayment(ctx.client, ctx.orgId, pay).catch(console.error);
      }
      setState((prev) => ({
        ...prev,
        purchases: prev.purchases.map((p) => (p.id === oc.id ? { ...p, paidAmount: newPaid } : p)),
        payments: [pay, ...prev.payments],
        auditLogs: [
          makeAudit('INFO', 'FINANZAS', 'PAGO_PROVEEDOR', `Pago de ${formatMXN(payload.amount)} (${payload.method}) aplicado a ${oc.folio}.`),
          ...prev.auditLogs
        ]
      }));
      showToast(`Pago de ${formatMXN(payload.amount)} registrado.`);
    }
  };

  const handleUpdateThresholds = (maxDiscount: number, maxAdjust: number) => {
    setState((prev) => ({
      ...prev,
      org: {
        ...prev.org,
        maxDiscountWithoutAlert: maxDiscount,
        maxManualAdjustWithoutAlert: maxAdjust
      },
      auditLogs: [
        makeAudit('WARN', 'SEGURIDAD', 'CAMBIO_UMBRAL_ANTIFRAUDE', `Umbrales actualizados: desc máx ${maxDiscount}%, ajuste crítico ${maxAdjust} u.`),
        ...prev.auditLogs
      ]
    }));
    showToast('Políticas anti-fraude actualizadas.');
  };

  if (sessionMode === 'gate') {
    return (
      <AuthGate
        supabaseConfig={supabaseConfig}
        onUpdateSupabaseConfig={setSupabaseConfig}
        onAuthenticated={loadCloudWorkspace}
        onEnterDemo={() => {
          setState(loadErpState());
          setCurrentUser(DEMO_USERS[0]);
          setSessionMode('demo');
        }}
      />
    );
  }

  const criticalAlertsCount = state.auditLogs.filter((l) => l.severity === 'CRITICAL').length;
  const lowStockCount = state.products.filter((p) => p.active && p.stock <= p.minStock).length;
  const pendingClabeCount = state.suppliers.filter((s) => s.pendingBankChange !== null).length;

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
        pendingClabeCount={pendingClabeCount}
        isCloudSession={sessionMode === 'supabase'}
        onLogout={handleLogout}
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
        {section === 'customers' && (
          <CustomersView state={state} currentUser={currentUser} onSaveCustomer={handleSaveCustomer} />
        )}
        {section === 'suppliers' && (
          <SuppliersView
            state={state}
            currentUser={currentUser}
            onCreateSupplier={handleCreateSupplier}
            onUpdateSupplierInfo={handleUpdateSupplierInfo}
            onRequestClabeChange={handleRequestClabeChange}
            onResolveClabeChange={handleResolveClabeChange}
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
