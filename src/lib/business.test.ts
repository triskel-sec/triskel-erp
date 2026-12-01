import { describe, expect, it } from 'vitest';
import {
  buildValidClabe,
  calculateDocumentTotals,
  calculateMarginPct,
  calculateWeightedAverageCost,
  evaluateDiscountSeverity,
  evaluatePriceChangeSeverity,
  evaluateSaleCreditGate,
  evaluateStockAdjustSeverity,
  getInventoryValuation,
  getOverdueDays,
  getUnitPriceForTier,
  hasPermission,
  validateMexicanClabe,
  validateMexicanRfc
} from './business';
import type { Customer, SalesOrder } from '../types/erp';

describe('Triskel ERP — Motor Financiero y de Inventarios', () => {
  it('calcula correctamente subtotal, descuento e IVA 16% en México', () => {
    const res = calculateDocumentTotals(
      [
        { quantity: 2, unitPrice: 500 },
        { quantity: 1, unitPrice: 1000 }
      ],
      10,
      0.16
    );
    expect(res.grossSubtotal).toBe(2000);
    expect(res.discountAmount).toBe(200);
    expect(res.subtotal).toBe(1800);
    expect(res.iva).toBe(288);
    expect(res.total).toBe(2088);
  });

  it('recalcula el costo promedio ponderado al recibir una compra', () => {
    const avg = calculateWeightedAverageCost(10, 100, 10, 140);
    expect(avg).toBe(120);
  });

  it('calcula margen bruto y respeta margen mínimo en listas de precios', () => {
    expect(calculateMarginPct(600, 1000)).toBe(40);
    // DISTRIBUIDOR = -10% sobre 1000 = 900; pero si el costo fuera 880, protege mínimo 880 * 1.05 = 924
    expect(getUnitPriceForTier({ salePrice: 1000, avgCost: 600 }, 'DISTRIBUIDOR')).toBe(900);
    expect(getUnitPriceForTier({ salePrice: 1000, avgCost: 880 }, 'DISTRIBUIDOR')).toBe(924);
  });

  it('calcula días de vencimiento y valuación de inventario', () => {
    expect(getOverdueDays('2026-11-25', '2026-12-01')).toBe(6);
    const val = getInventoryValuation([
      { id: '1', sku: 'A', name: 'A', category: 'G', unit: 'PZA', avgCost: 100, salePrice: 150, stock: 4, minStock: 5, warehouse: 'A', active: true },
      { id: '2', sku: 'B', name: 'B', category: 'G', unit: 'PZA', avgCost: 50, salePrice: 80, stock: 10, minStock: 5, warehouse: 'A', active: true }
    ]);
    expect(val.totalCostValue).toBe(900);
    expect(val.lowStockCount).toBe(1);
  });
});

describe('Triskel ERP — Validadores Fiscales y Bancarios de México (SAT / Banxico)', () => {
  it('valida RFC de Persona Moral, Persona Física y genérico del SAT', () => {
    expect(validateMexicanRfc('DIB210415K92')).toEqual({
      valid: true,
      normalized: 'DIB210415K92',
      personType: 'MORAL'
    });
    expect(validateMexicanRfc('GODE561231GR8').personType).toBe('FISICA');
    expect(validateMexicanRfc('XAXX010101000').personType).toBe('GENERICO');
    expect(validateMexicanRfc('ABC991532XXX').valid).toBe(false); // mes 15 inválido
  });

  it('valida dígito verificador módulo 10 y detecta banco ABM en CLABE de 18 dígitos', () => {
    const validBbva = buildValidClabe('01258000198472615');
    const check = validateMexicanClabe(validBbva);
    expect(check.valid).toBe(true);
    expect(check.bankName).toBe('BBVA México');

    // Alterar último dígito debe invalidar la CLABE (protección anti-fraude / error de captura)
    const tampered = validBbva.slice(0, 17) + String((Number(validBbva[17]) + 1) % 10);
    expect(validateMexicanClabe(tampered).valid).toBe(false);
  });
});

describe('Triskel ERP — Control Duro de Crédito, RBAC y Anti-Fraude', () => {
  const baseCustomer: Customer = {
    id: 'cli-test',
    name: 'Cliente Industrial S.A.',
    rfc: 'CIN200101AB1',
    taxRegime: '601 - General de Ley Personas Morales',
    postalCode: '64000',
    cfdiUse: 'G01 - Adquisición de mercancías',
    priceTier: 'MAYOREO',
    contactName: 'Juan',
    email: 'juan@test.mx',
    phone: '8110000000',
    creditLimit: 20000,
    creditDays: 15,
    creditStatus: 'ACTIVO',
    notes: ''
  };

  it('bloquea ventas confirmadas cuando el cliente tiene saldo vencido o excede su límite', () => {
    const overdueSale: SalesOrder = {
      id: 's1',
      folio: 'VTA-001',
      customerId: 'cli-test',
      customerName: baseCustomer.name,
      customerRfc: baseCustomer.rfc,
      status: 'CONFIRMADA',
      items: [],
      discountPct: 0,
      subtotal: 10000,
      iva: 1600,
      total: 11600,
      paidAmount: 0,
      dueDate: '2026-11-15',
      notes: '',
      createdBy: 'Ventas',
      createdAt: '2026-11-01'
    };

    const gate = evaluateSaleCreditGate(baseCustomer, [overdueSale], 12000, '2026-12-01');
    expect(gate.allowed).toBe(false);
    expect(gate.reasons.length).toBe(2); // cartera vencida + excede límite de $20,000
  });

  it('aplica separación de funciones RBAC incluyendo autorizaciones de crédito y CLABE', () => {
    expect(hasPermission('ventas', 'customers:credit_override')).toBe(false);
    expect(hasPermission('finanzas', 'customers:credit_override')).toBe(true);
    expect(hasPermission('almacen', 'suppliers:approve_clabe')).toBe(false);
    expect(hasPermission('admin', 'suppliers:approve_clabe')).toBe(true);
  });

  it('clasifica severidad de alertas anti-fraude correctamente', () => {
    expect(evaluateDiscountSeverity(22, 10)).toBe('CRITICAL');
    expect(evaluateStockAdjustSeverity(-8, 5)).toBe('CRITICAL');
    expect(evaluatePriceChangeSeverity(500, 350, 400)).toBe('CRITICAL');
  });
});
