import type {
  AuditSeverity,
  Customer,
  OrderLineItem,
  Permission,
  PriceTier,
  Product,
  PurchaseOrder,
  Role,
  SalesOrder
} from '../types/erp';

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  admin: [
    'dashboard:view',
    'inventory:view',
    'inventory:edit',
    'inventory:adjust',
    'customers:view',
    'customers:edit',
    'customers:credit_override',
    'suppliers:view',
    'suppliers:edit',
    'suppliers:approve_clabe',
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
    'customers:view',
    'customers:edit',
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
    'suppliers:view',
    'suppliers:edit',
    'purchases:view',
    'purchases:create',
    'purchases:receive'
  ],
  finanzas: [
    'dashboard:view',
    'inventory:view',
    'customers:view',
    'customers:edit',
    'customers:credit_override',
    'suppliers:view',
    'suppliers:edit',
    'suppliers:approve_clabe',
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

export const SAT_TAX_REGIMES: string[] = [
  '601 - General de Ley Personas Morales',
  '626 - Régimen Simplificado de Confianza (RESICO)',
  '612 - Personas Físicas con Actividades Empresariales',
  '603 - Personas Morales con Fines no Lucrativos',
  '616 - Sin obligaciones fiscales'
];

export const SAT_CFDI_USES: string[] = [
  'G01 - Adquisición de mercancías',
  'G03 - Gastos en general',
  'I04 - Equipo de cómputo y accesorios',
  'I08 - Otra maquinaria y equipo',
  'S01 - Sin efectos fiscales'
];

/**
 * Catálogo ABM de códigos bancarios mexicanos (primeros 3 dígitos de CLABE)
 */
export const ABM_BANKS: Record<string, string> = {
  '002': 'Citibanamex',
  '012': 'BBVA México',
  '014': 'Santander',
  '019': 'Banjercito',
  '021': 'HSBC',
  '030': 'Banco del Bajío',
  '036': 'Inbursa',
  '042': 'Mifel',
  '044': 'Scotiabank',
  '058': 'Banregio',
  '059': 'Invex',
  '060': 'Bansi',
  '062': 'Afirme',
  '072': 'Banorte',
  '127': 'Banco Azteca',
  '130': 'Compartamos',
  '137': 'BanCoppel',
  '138': 'ABC Capital',
  '646': 'STP (Sistema de Transferencias y Pagos)',
  '722': 'Mercado Pago W'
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
 * Valida un RFC mexicano conforme al formato oficial del SAT:
 *  - Genéricos: XAXX010101000 (nacional), XEXX010101000 (extranjero)
 *  - Persona Moral: 3 letras + YYMMDD válida + 3 alfanuméricos (12 chars)
 *  - Persona Física: 4 letras + YYMMDD válida + 3 alfanuméricos (13 chars)
 */
export function validateMexicanRfc(rawRfc: string): {
  valid: boolean;
  normalized: string;
  personType?: 'MORAL' | 'FISICA' | 'GENERICO';
  error?: string;
} {
  const normalized = String(rawRfc || '').trim().toUpperCase().replace(/[\s-]/g, '');
  if (normalized === 'XAXX010101000' || normalized === 'XEXX010101000') {
    return { valid: true, normalized, personType: 'GENERICO' };
  }

  const match = normalized.match(/^([A-ZÑ&]{3,4})(\d{2})(\d{2})(\d{2})([A-Z0-9]{3})$/);
  if (!match) {
    return {
      valid: false,
      normalized,
      error: 'Formato RFC inválido. Debe tener 12 caracteres (Persona Moral) o 13 (Persona Física).'
    };
  }

  const [, prefix, , mmStr, ddStr] = match;
  const month = Number(mmStr);
  const day = Number(ddStr);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return { valid: false, normalized, error: 'La fecha (AAMMDD) contenida en el RFC no es válida.' };
  }

  return {
    valid: true,
    normalized,
    personType: prefix.length === 3 ? 'MORAL' : 'FISICA'
  };
}

/**
 * Calcula el dígito verificador oficial (posición 18) para los primeros 17 dígitos de una CLABE.
 * Algoritmo ABM / Banxico: ponderadores [3, 7, 1] módulo 10.
 */
export function computeClabeCheckDigit(first17Digits: string): number {
  const weights = [3, 7, 1];
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const digit = Number(first17Digits[i]);
    const prod = (digit * weights[i % 3]) % 10;
    sum += prod;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Construye una CLABE de 18 dígitos matemáticamente válida a partir de 17 dígitos (útil para tests y seeds).
 */
export function buildValidClabe(first17Digits: string): string {
  const clean = first17Digits.replace(/\D/g, '').slice(0, 17).padEnd(17, '0');
  return `${clean}${computeClabeCheckDigit(clean)}`;
}

/**
 * Valida una CLABE interbancaria mexicana de 18 dígitos (longitud, banco ABM y dígito verificador módulo 10).
 */
export function validateMexicanClabe(rawClabe: string): {
  valid: boolean;
  normalized: string;
  bankCode: string;
  bankName: string;
  error?: string;
} {
  const normalized = String(rawClabe || '').replace(/\s+/g, '');
  if (!/^\d{18}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      bankCode: '',
      bankName: '',
      error: 'La CLABE debe contener exactamente 18 dígitos numéricos.'
    };
  }

  const bankCode = normalized.slice(0, 3);
  const bankName = ABM_BANKS[bankCode] || `Institución ABM (${bankCode})`;
  const expectedDigit = computeClabeCheckDigit(normalized.slice(0, 17));
  const actualDigit = Number(normalized[17]);

  if (expectedDigit !== actualDigit) {
    return {
      valid: false,
      normalized,
      bankCode,
      bankName,
      error: `Dígito verificador inválido (se esperaba ${expectedDigit}, termina en ${actualDigit}). Posible error de captura o CLABE apócrifa.`
    };
  }

  return { valid: true, normalized, bankCode, bankName };
}

/**
 * Precio unitario sugerido según la lista asignada al cliente, protegiendo margen mínimo sobre costo.
 */
export function getUnitPriceForTier(product: Pick<Product, 'salePrice' | 'avgCost'>, tier: PriceTier): number {
  const factor = tier === 'DISTRIBUIDOR' ? 0.9 : tier === 'MAYOREO' ? 0.95 : 1;
  const minSafePrice = roundMoney(product.avgCost * 1.05);
  return roundMoney(Math.max(minSafePrice, product.salePrice * factor));
}

export interface CustomerCreditSummary {
  usedCredit: number;
  availableCredit: number;
  utilizationPct: number;
  overdueBalance: number;
  overdueCount: number;
  aging: {
    current: number;
    d1_15: number;
    d16_30: number;
    d31_plus: number;
  };
}

export function getCustomerCreditSummary(
  customer: Pick<Customer, 'id' | 'creditLimit'>,
  sales: SalesOrder[],
  today: string
): CustomerCreditSummary {
  let usedCredit = 0;
  let overdueBalance = 0;
  let overdueCount = 0;
  const aging = { current: 0, d1_15: 0, d16_30: 0, d31_plus: 0 };

  for (const s of sales) {
    if (s.customerId !== customer.id || s.status !== 'CONFIRMADA') continue;
    const pending = getPendingBalance(s);
    if (pending <= 0) continue;

    usedCredit += pending;
    const days = getOverdueDays(s.dueDate, today);
    if (days <= 0) {
      aging.current += pending;
    } else {
      overdueBalance += pending;
      overdueCount += 1;
      if (days <= 15) aging.d1_15 += pending;
      else if (days <= 30) aging.d16_30 += pending;
      else aging.d31_plus += pending;
    }
  }

  usedCredit = roundMoney(usedCredit);
  overdueBalance = roundMoney(overdueBalance);
  const availableCredit = roundMoney(Math.max(0, customer.creditLimit - usedCredit));
  const utilizationPct =
    customer.creditLimit > 0 ? roundMoney((usedCredit / customer.creditLimit) * 100) : usedCredit > 0 ? 100 : 0;

  return {
    usedCredit,
    availableCredit,
    utilizationPct,
    overdueBalance,
    overdueCount,
    aging: {
      current: roundMoney(aging.current),
      d1_15: roundMoney(aging.d1_15),
      d16_30: roundMoney(aging.d16_30),
      d31_plus: roundMoney(aging.d31_plus)
    }
  };
}

/**
 * Evalúa si una nueva venta confirmada puede autorizarse automáticamente según la política de crédito.
 */
export function evaluateSaleCreditGate(
  customer: Customer,
  sales: SalesOrder[],
  newOrderTotal: number,
  today: string
): { allowed: boolean; reasons: string[]; summary: CustomerCreditSummary } {
  const summary = getCustomerCreditSummary(customer, sales, today);
  const reasons: string[] = [];

  if (customer.creditStatus === 'BLOQUEADO') {
    reasons.push('El cliente tiene bloqueo administrativo manual de crédito.');
  }
  if (summary.overdueBalance > 0) {
    reasons.push(
      `Presenta cartera vencida por ${formatMXN(summary.overdueBalance)} (${summary.overdueCount} documento(s)).`
    );
  }
  if (roundMoney(summary.usedCredit + newOrderTotal) > customer.creditLimit) {
    reasons.push(
      `Excede límite de crédito (${formatMXN(customer.creditLimit)}). Saldo actual ${formatMXN(summary.usedCredit)} + pedido ${formatMXN(newOrderTotal)}.`
    );
  }

  return {
    allowed: reasons.length === 0,
    reasons,
    summary
  };
}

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

export function calculateMarginPct(avgCost: number, salePrice: number): number {
  if (salePrice <= 0) return 0;
  return roundMoney(((salePrice - avgCost) / salePrice) * 100);
}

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
  if (newPrice < avgCost) return 'CRITICAL';
  if (oldPrice > 0 && ((oldPrice - newPrice) / oldPrice) * 100 >= 15) return 'WARN';
  return 'INFO';
}

export function getOverdueDays(dueDateYmd: string, todayYmdStr: string): number {
  const due = new Date(`${dueDateYmd}T00:00:00Z`).getTime();
  const today = new Date(`${todayYmdStr}T00:00:00Z`).getTime();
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
