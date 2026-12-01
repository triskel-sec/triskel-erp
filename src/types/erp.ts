export type Role = 'admin' | 'ventas' | 'almacen' | 'finanzas';

export type Permission =
  | 'dashboard:view'
  | 'inventory:view'
  | 'inventory:edit'
  | 'inventory:adjust'
  | 'customers:view'
  | 'customers:edit'
  | 'customers:credit_override'
  | 'suppliers:view'
  | 'suppliers:edit'
  | 'suppliers:approve_clabe'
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
export type PriceTier = 'MENUDEO' | 'MAYOREO' | 'DISTRIBUIDOR';
export type CreditStatus = 'ACTIVO' | 'BLOQUEADO';

export interface UserSession {
  id: string;
  name: string;
  role: Role;
  email: string;
  orgId?: string;
}

export interface OrganizationSettings {
  id?: string;
  name: string;
  rfc: string;
  address: string;
  ivaRate: number; // 0.16 en México
  maxDiscountWithoutAlert: number;
  maxManualAdjustWithoutAlert: number;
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
  quantity: number;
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
  taxRegime: string;
  postalCode: string;
  cfdiUse: string;
  priceTier: PriceTier;
  contactName: string;
  email: string;
  phone: string;
  creditLimit: number;
  creditDays: number;
  creditStatus: CreditStatus;
  notes: string;
}

export interface PendingBankChange {
  bankName: string;
  clabe: string;
  requestedBy: string;
  reason: string;
  phoneVerified: boolean;
  requestedAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  rfc: string;
  contactName: string;
  email: string;
  phone: string;
  paymentDays: number;
  bankName: string;
  clabe: string;
  clabeVerified: boolean;
  pendingBankChange: PendingBankChange | null;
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
  creditOverrideBy?: string;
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
  module: 'INVENTARIO' | 'CLIENTES' | 'PROVEEDORES' | 'VENTAS' | 'COMPRAS' | 'FINANZAS' | 'SEGURIDAD';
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
