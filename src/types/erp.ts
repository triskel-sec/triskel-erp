export type Role = 'admin' | 'ventas' | 'almacen' | 'finanzas';

export type Permission =
  | 'dashboard:view'
  | 'inventory:view'
  | 'inventory:edit'
  | 'inventory:adjust'
  | 'sales:view'
  | 'sales:create'
  | 'sales:cancel'
  | 'purchases:view'
  | 'purchases:create'
  | 'purchases:receive'
  | 'finance:view'
  | 'finance:pay'
  | 'security:view'
  | 'security:manage';

export type AuditSeverity = 'INFO' | 'WARN' | 'CRITICAL';

export interface UserSession {
  id: string;
  name: string;
  role: Role;
  email: string;
}

export interface OrganizationSettings {
  name: string;
  rfc: string;
  address: string;
  ivaRate: number; // 0.16 en México
  maxDiscountWithoutAlert: number; // e.g., 10 (%)
  maxManualAdjustWithoutAlert: number; // e.g., 5 unidades
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  avgCost: number;
  salePrice: number;
  stock: number;
  minStock: number;
  warehouse: string;
  active: boolean;
}

export type KardexType = 'ENTRADA_COMPRA' | 'SALIDA_VENTA' | 'AJUSTE_MANUAL' | 'DEVOLUCION';

export interface KardexMovement {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  type: KardexType;
  quantity: number; // positivo o negativo en ajuste
  previousStock: number;
  newStock: number;
  unitCost: number;
  referenceFolio: string;
  reason: string;
  actorName: string;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  rfc: string;
  email: string;
  phone: string;
  creditLimit: number;
  creditDays: number;
}

export interface Supplier {
  id: string;
  name: string;
  rfc: string;
  email: string;
  phone: string;
  paymentDays: number;
}

export interface OrderLineItem {
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
}

export type SaleStatus = 'COTIZACION' | 'CONFIRMADA' | 'CANCELADA';

export interface SalesOrder {
  id: string;
  folio: string;
  customerId: string;
  customerName: string;
  customerRfc: string;
  status: SaleStatus;
  items: OrderLineItem[];
  discountPct: number;
  subtotal: number;
  iva: number;
  total: number;
  paidAmount: number;
  dueDate: string;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export type PurchaseStatus = 'BORRADOR' | 'RECIBIDA' | 'CANCELADA';

export interface PurchaseOrder {
  id: string;
  folio: string;
  supplierId: string;
  supplierName: string;
  status: PurchaseStatus;
  items: OrderLineItem[];
  subtotal: number;
  iva: number;
  total: number;
  paidAmount: number;
  dueDate: string;
  createdBy: string;
  createdAt: string;
}

export type PaymentMethod = 'TRANSFERENCIA' | 'EFECTIVO' | 'TARJETA' | 'CHEQUE';

export interface FinancialPayment {
  id: string;
  direction: 'COBRO_CXC' | 'PAGO_CXP';
  referenceId: string;
  referenceFolio: string;
  partyName: string;
  amount: number;
  method: PaymentMethod;
  notes: string;
  actorName: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  severity: AuditSeverity;
  module: 'INVENTARIO' | 'VENTAS' | 'COMPRAS' | 'FINANZAS' | 'SEGURIDAD';
  action: string;
  summary: string;
  actorName: string;
  actorRole: Role;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface ErpState {
  org: OrganizationSettings;
  products: Product[];
  kardex: KardexMovement[];
  customers: Customer[];
  suppliers: Supplier[];
  sales: SalesOrder[];
  purchases: PurchaseOrder[];
  payments: FinancialPayment[];
  auditLogs: AuditLogEntry[];
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}
