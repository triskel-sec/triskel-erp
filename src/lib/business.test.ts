import { describe, expect, it } from 'vitest';
import {
  calculateDocumentTotals,
  calculateMarginPct,
  calculateWeightedAverageCost,
  evaluateDiscountSeverity,
  evaluatePriceChangeSeverity,
  evaluateStockAdjustSeverity,
  getInventoryValuation,
  getOverdueDays,
  hasPermission
} from './business';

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
    // 10 pzas a $100 + 10 pzas nuevas a $140 => 20 pzas a $120 promedio
    const avg = calculateWeightedAverageCost(10, 100, 10, 140);
    expect(avg).toBe(120);
  });

  it('calcula el margen bruto porcentual correctamente', () => {
    expect(calculateMarginPct(600, 1000)).toBe(40);
    expect(calculateMarginPct(500, 0)).toBe(0);
  });

  it('calcula días de vencimiento en cuentas por cobrar', () => {
    expect(getOverdueDays('2026-11-25', '2026-12-01')).toBe(6);
    expect(getOverdueDays('2026-12-10', '2026-12-01')).toBe(-9);
  });

  it('valúa inventario activo y detecta productos bajo mínimo', () => {
    const val = getInventoryValuation([
      { id: '1', sku: 'A', name: 'A', category: 'G', unit: 'PZA', avgCost: 100, salePrice: 150, stock: 4, minStock: 5, warehouse: 'A', active: true },
      { id: '2', sku: 'B', name: 'B', category: 'G', unit: 'PZA', avgCost: 50, salePrice: 80, stock: 10, minStock: 5, warehouse: 'A', active: true }
    ]);
    expect(val.totalCostValue).toBe(900);
    expect(val.totalRetailValue).toBe(1400);
    expect(val.lowStockCount).toBe(1);
  });
});

describe('Triskel ERP — Motor de Seguridad RBAC y Anti-Fraude', () => {
  it('aplica separación de funciones por rol (RBAC)', () => {
    expect(hasPermission('admin', 'sales:cancel')).toBe(true);
    expect(hasPermission('ventas', 'sales:cancel')).toBe(false);
    expect(hasPermission('ventas', 'security:view')).toBe(false);
    expect(hasPermission('almacen', 'purchases:receive')).toBe(true);
    expect(hasPermission('almacen', 'finance:pay')).toBe(false);
    expect(hasPermission('finanzas', 'security:view')).toBe(true);
    expect(hasPermission('finanzas', 'security:manage')).toBe(false);
  });

  it('dispara alertas WARN y CRITICAL ante descuentos fuera de política', () => {
    expect(evaluateDiscountSeverity(8, 10)).toBe('INFO');
    expect(evaluateDiscountSeverity(12, 10)).toBe('WARN');
    expect(evaluateDiscountSeverity(22, 10)).toBe('CRITICAL');
  });

  it('dispara alerta CRITICAL en mermas o ajustes negativos grandes', () => {
    expect(evaluateStockAdjustSeverity(-8, 5)).toBe('CRITICAL');
    expect(evaluateStockAdjustSeverity(-2, 5)).toBe('WARN');
    expect(evaluateStockAdjustSeverity(5, 5)).toBe('WARN');
  });

  it('dispara alerta CRITICAL si se intenta vender por debajo del costo', () => {
    expect(evaluatePriceChangeSeverity(500, 350, 400)).toBe('CRITICAL');
    expect(evaluatePriceChangeSeverity(500, 410, 300)).toBe('WARN');
    expect(evaluatePriceChangeSeverity(500, 490, 300)).toBe('INFO');
  });
});
