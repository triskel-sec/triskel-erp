import type {
  AuditSeverity,
  OrderLineItem,
  Permission,
  Product,
  Role,
  SalesOrder,
  PurchaseOrder
} from '../types/erp';

/**
 * Matriz RBAC (Control de Acceso Basado en Roles) — Espejo exacto de las políticas RLS en Supabase
 */
export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  admin: [
    'dashboard:view',
    'inventory:view',
    'inventory:edit',
    'inventory:adjust',
    'sales:view',
    'sales:create',
    'sales:cancel',
    'purchases:view',
    'purchases:create',
    'purchases:receive',
    'finance:view',
    'finance:pay',
    'security:view',
    'security:manage'
  ],
  ventas: [
    'dashboard:view',
    'inventory:view',
    'sales:view',
    'sales:create',
    'finance:view',
    'finance:pay'
  ],
  almacen: [
    'dashboard:view',
    'inventory:view',
    'inventory:edit',
    'inventory:adjust',
    'purchases:view',
    'purchases:create',
    'purchases:receive'
  ],
  finanzas: [
    'dashboard:view',
    'inventory:view',
    'sales:view',
    'purchases:view',
    'finance:view',
    'finance:pay',
    'security:view'
  ]
};

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrador',
  ventas: 'Ventas',
  almacen: 'Almacén',
  finanzas: 'Finanzas'
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function roundMoney(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function formatMXN(value: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2
  }).format(roundMoney(value));
}

/**
 * Calcula subtotal neto (aplicando descuento), IVA (16% por defecto en México) y total.
 */
export function calculateDocumentTotals(
  items: Pick<OrderLineItem, 'quantity' | 'unitPrice'>[],
  discountPct = 0,
  ivaRate = 0.16
): { grossSubtotal: number; discountAmount: number; subtotal: number; iva: number; total: number } {
  const safeDiscount = Math.min(100, Math.max(0, Number(discountPct) || 0));
  const grossSubtotal = roundMoney(
    items.reduce((acc, item) => acc + Math.max(0, item.quantity) * Math.max(0, item.unitPrice), 0)
  );
  const discountAmount = roundMoney(grossSubtotal * (safeDiscount / 100));
  const subtotal = roundMoney(grossSubtotal - discountAmount);
  const iva = roundMoney(subtotal * ivaRate);
  const total = roundMoney(subtotal + iva);
  return { grossSubtotal, discountAmount, subtotal, iva, total };
}

/**
 * Costo promedio ponderado al recibir una compra de proveedor.
 */
export function calculateWeightedAverageCost(
  currentStock: number,
  currentAvgCost: number,
  incomingQty: number,
  incomingUnitCost: number
): number {
  const safeCurrentStock = Math.max(0, currentStock);
  const safeIncomingQty = Math.max(0, incomingQty);
  const totalQty = safeCurrentStock + safeIncomingQty;
  if (totalQty <= 0) return roundMoney(incomingUnitCost);
  const totalValue = safeCurrentStock * currentAvgCost + safeIncomingQty * incomingUnitCost;
  return roundMoney(totalValue / totalQty);
}

/**
 * Margen bruto porcentual sobre precio de venta.
 */
export function calculateMarginPct(avgCost: number, salePrice: number): number {
  if (salePrice <= 0) return 0;
  return roundMoney(((salePrice - avgCost) / salePrice) * 100);
}

/**
 * Motor de Detección Anti-Fraude Triskel:
 * Evalúa la severidad de auditoría para descuentos, ajustes manuales o cambios de precio.
 */
export function evaluateDiscountSeverity(discountPct: number, thresholdPct: number): AuditSeverity {
  if (discountPct >= thresholdPct * 2) return 'CRITICAL';
  if (discountPct > thresholdPct) return 'WARN';
  return 'INFO';
}

export function evaluateStockAdjustSeverity(delta: number, thresholdUnits: number): AuditSeverity {
  const absDelta = Math.abs(delta);
  if (delta < 0 && absDelta >= thresholdUnits) return 'CRITICAL';
  if (absDelta > 0) return 'WARN';
  return 'INFO';
}

export function evaluatePriceChangeSeverity(oldPrice: number, newPrice: number, avgCost: number): AuditSeverity {
  if (newPrice < avgCost) return 'CRITICAL'; // Venta debajo del costo
  if (oldPrice > 0 && ((oldPrice - newPrice) / oldPrice) * 100 >= 15) return 'WARN';
  return 'INFO';
}

/**
 * Calcula días de vencimiento para CxC / CxP (>0 vencido, <=0 vigente).
 */
export function getOverdueDays(dueDateYmd: string, todayYmd: string): number {
  const due = new Date(`${dueDateYmd}T00:00:00Z`).getTime();
  const today = new Date(`${todayYmd}T00:00:00Z`).getTime();
  if (Number.isNaN(due) || Number.isNaN(today)) return 0;
  return Math.floor((today - due) / 86_400_000);
}

export function getPendingBalance(doc: Pick<SalesOrder | PurchaseOrder, 'total' | 'paidAmount'>): number {
  return roundMoney(Math.max(0, doc.total - doc.paidAmount));
}

export function getInventoryValuation(products: Product[]): {
  totalCostValue: number;
  totalRetailValue: number;
  lowStockCount: number;
} {
  let totalCostValue = 0;
  let totalRetailValue = 0;
  let lowStockCount = 0;

  for (const p of products) {
    if (!p.active) continue;
    totalCostValue += Math.max(0, p.stock) * p.avgCost;
    totalRetailValue += Math.max(0, p.stock) * p.salePrice;
    if (p.stock <= p.minStock) lowStockCount += 1;
  }

  return {
    totalCostValue: roundMoney(totalCostValue),
    totalRetailValue: roundMoney(totalRetailValue),
    lowStockCount
  };
}

export function todayYmd(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
