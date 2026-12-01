import type { ErpState, UserSession } from '../types/erp';
import { buildValidClabe, todayYmd } from './business';

export const DEMO_USERS: UserSession[] = [
  { id: 'usr-admin', name: 'Dirección General (Admin)', role: 'admin', email: 'admin@triskel-demo.mx' },
  { id: 'usr-ventas', name: 'Andrea López (Ventas)', role: 'ventas', email: 'ventas@triskel-demo.mx' },
  { id: 'usr-almacen', name: 'Carlos Ruiz (Almacén)', role: 'almacen', email: 'almacen@triskel-demo.mx' },
  { id: 'usr-finanzas', name: 'Sofía Castro (Finanzas)', role: 'finanzas', email: 'finanzas@triskel-demo.mx' }
];

export function createSeedState(): ErpState {
  const d0 = todayYmd(0);
  const dMinus2 = todayYmd(-2);
  const dMinus8 = todayYmd(-8);
  const dMinus18 = todayYmd(-18);
  const dPlus10 = todayYmd(10);
  const dPlus20 = todayYmd(20);

  const clabeBbva = buildValidClabe('01258000198472615');
  const clabeBanorte = buildValidClabe('07258000991827364');
  const clabeStpNueva = buildValidClabe('64618015704289123');

  return {
    org: {
      name: 'Distribuidora Industrial del Bajío S.A. de C.V.',
      rfc: 'DIB210415K92',
      address: 'Parque Industrial Norte, Nave 14, Monterrey, N.L.',
      ivaRate: 0.16,
      maxDiscountWithoutAlert: 10,
      maxManualAdjustWithoutAlert: 5
    },
    products: [
      { id: 'prd-1', sku: 'VAL-BR-050', name: 'Válvula de Esfera Bronce 2"', category: 'Hidráulica', unit: 'PZA', avgCost: 420, salePrice: 690, stock: 34, minStock: 10, warehouse: 'Almacén A', active: true },
      { id: 'prd-2', sku: 'ROD-SKF-6205', name: 'Rodamiento Rígido SKF 6205-2RS', category: 'Transmisión', unit: 'PZA', avgCost: 145, salePrice: 265, stock: 6, minStock: 15, warehouse: 'Almacén A', active: true },
      { id: 'prd-3', sku: 'EPP-GUA-L5', name: 'Guante Anticorte Nivel 5 (Caja 12 pares)', category: 'Seguridad EPP', unit: 'CAJA', avgCost: 780, salePrice: 1290, stock: 4, minStock: 8, warehouse: 'Almacén B', active: true },
      { id: 'prd-4', sku: 'CAB-THW-12', name: 'Cable Eléctrico THW Cal. 12 (Rollo 100m)', category: 'Eléctrico', unit: 'ROLLO', avgCost: 1120, salePrice: 1750, stock: 19, minStock: 6, warehouse: 'Almacén A', active: true },
      { id: 'prd-5', sku: 'ACE-HID-68', name: 'Aceite Hidráulico ISO 68 (Cubeta 19L)', category: 'Lubricantes', unit: 'CUBETA', avgCost: 1350, salePrice: 2150, stock: 12, minStock: 5, warehouse: 'Almacén B', active: true },
      { id: 'prd-6', sku: 'DIS-COR-45', name: 'Disco de Corte Inox 4.5" (Paq. 25 pzas)', category: 'Abrasivos', unit: 'PAQ', avgCost: 310, salePrice: 540, stock: 2, minStock: 10, warehouse: 'Almacén A', active: true }
    ],
    kardex: [
      { id: 'kdx-1', productId: 'prd-1', sku: 'VAL-BR-050', productName: 'Válvula de Esfera Bronce 2"', type: 'ENTRADA_COMPRA', quantity: 40, previousStock: 0, newStock: 40, unitCost: 420, referenceFolio: 'OC-2026-001', reason: 'Recepción inicial proveedor', actorName: 'Carlos Ruiz (Almacén)', createdAt: `${dMinus18} 09:15` },
      { id: 'kdx-2', productId: 'prd-1', sku: 'VAL-BR-050', productName: 'Válvula de Esfera Bronce 2"', type: 'SALIDA_VENTA', quantity: -6, previousStock: 40, newStock: 34, unitCost: 420, referenceFolio: 'VTA-2026-001', reason: 'Venta confirmada', actorName: 'Andrea López (Ventas)', createdAt: `${dMinus8} 11:30` },
      { id: 'kdx-3', productId: 'prd-6', sku: 'DIS-COR-45', productName: 'Disco de Corte Inox 4.5" (Paq. 25 pzas)', type: 'AJUSTE_MANUAL', quantity: -8, previousStock: 10, newStock: 2, unitCost: 310, referenceFolio: 'AJU-001', reason: 'Merma reportada en conteo cíclico', actorName: 'Carlos Ruiz (Almacén)', createdAt: `${dMinus2} 17:40` }
    ],
    customers: [
      {
        id: 'cli-1',
        name: 'Maquinados y Troqueles del Norte S.A. de C.V.',
        rfc: 'MTN180901A41',
        taxRegime: '601 - General de Ley Personas Morales',
        postalCode: '66600',
        cfdiUse: 'G01 - Adquisición de mercancías',
        priceTier: 'MAYOREO',
        contactName: 'Ing. Roberto Garza',
        email: 'compras@maquinadosnorte.mx',
        phone: '8112345678',
        creditLimit: 50000,
        creditDays: 15,
        creditStatus: 'ACTIVO',
        notes: 'Entrega en Nave 3 con copia de OC impresa.'
      },
      {
        id: 'cli-2',
        name: 'Aceros y Perfiles Regios S. de R.L.',
        rfc: 'APR150320B12',
        taxRegime: '601 - General de Ley Personas Morales',
        postalCode: '64590',
        cfdiUse: 'G01 - Adquisición de mercancías',
        priceTier: 'DISTRIBUIDOR',
        contactName: 'Lic. Mariana Treviño',
        email: 'pagos@acerosregios.mx',
        phone: '8187654321',
        creditLimit: 120000,
        creditDays: 30,
        creditStatus: 'ACTIVO',
        notes: 'Cliente AAA puntual.'
      },
      {
        id: 'cli-3',
        name: 'Logística Industrial Apodaca S.A.',
        rfc: 'LIA200112C88',
        taxRegime: '626 - Régimen Simplificado de Confianza (RESICO)',
        postalCode: '66628',
        cfdiUse: 'G03 - Gastos en general',
        priceTier: 'MENUDEO',
        contactName: 'Fernando Villarreal',
        email: 'mantenimiento@logisticaapodaca.mx',
        phone: '8119988776',
        creditLimit: 25000,
        creditDays: 15,
        creditStatus: 'ACTIVO',
        notes: ''
      }
    ],
    suppliers: [
      {
        id: 'sup-1',
        name: 'Importadora Ferretera Nacional S.A. de C.V.',
        rfc: 'IFN090811D55',
        contactName: 'Ricardo Morales',
        email: 'cuentas@ifnacional.mx',
        phone: '5511223344',
        paymentDays: 30,
        bankName: 'BBVA México',
        clabe: clabeBbva,
        clabeVerified: true,
        pendingBankChange: {
          bankName: 'STP (Sistema de Transferencias y Pagos)',
          clabe: clabeStpNueva,
          requestedBy: 'Carlos Ruiz (Almacén)',
          reason: 'Correo recibido solicitando cambio de cuenta concentradora',
          phoneVerified: false,
          requestedAt: `${d0} 09:45`
        }
      },
      {
        id: 'sup-2',
        name: 'Lubricantes y Químicos Industriales MX',
        rfc: 'LQI140502E19',
        contactName: 'Ing. Patricia Solís',
        email: 'cobranza@lqimx.com',
        phone: '8183344556',
        paymentDays: 15,
        bankName: 'Banorte',
        clabe: clabeBanorte,
        clabeVerified: true,
        pendingBankChange: null
      }
    ],
    sales: [
      {
        id: 'vta-1',
        folio: 'VTA-2026-001',
        customerId: 'cli-1',
        customerName: 'Maquinados y Troqueles del Norte S.A. de C.V.',
        customerRfc: 'MTN180901A41',
        status: 'CONFIRMADA',
        items: [
          { productId: 'prd-1', sku: 'VAL-BR-050', productName: 'Válvula de Esfera Bronce 2"', quantity: 6, unitPrice: 690, unitCost: 420, lineTotal: 4140 },
          { productId: 'prd-4', sku: 'CAB-THW-12', productName: 'Cable Eléctrico THW Cal. 12 (Rollo 100m)', quantity: 4, unitPrice: 1750, unitCost: 1120, lineTotal: 7000 }
        ],
        discountPct: 0,
        subtotal: 11140,
        iva: 1782.4,
        total: 12922.4,
        paidAmount: 6000,
        dueDate: dMinus2,
        notes: 'Entregar en Nave 3 con orden de compra #4481',
        createdBy: 'Andrea López (Ventas)',
        createdAt: `${dMinus18} 11:30`
      },
      {
        id: 'vta-2',
        folio: 'VTA-2026-002',
        customerId: 'cli-2',
        customerName: 'Aceros y Perfiles Regios S. de R.L.',
        customerRfc: 'APR150320B12',
        status: 'CONFIRMADA',
        items: [
          { productId: 'prd-5', sku: 'ACE-HID-68', productName: 'Aceite Hidráulico ISO 68 (Cubeta 19L)', quantity: 5, unitPrice: 2150, unitCost: 1350, lineTotal: 10750 },
          { productId: 'prd-3', sku: 'EPP-GUA-L5', productName: 'Guante Anticorte Nivel 5 (Caja 12 pares)', quantity: 6, unitPrice: 1290, unitCost: 780, lineTotal: 7740 }
        ],
        discountPct: 12,
        subtotal: 16271.2,
        iva: 2603.39,
        total: 18874.59,
        paidAmount: 18874.59,
        dueDate: dPlus10,
        notes: 'Descuento especial por volumen',
        createdBy: 'Andrea López (Ventas)',
        createdAt: `${dMinus8} 15:10`
      },
      {
        id: 'vta-3',
        folio: 'COT-2026-003',
        customerId: 'cli-3',
        customerName: 'Logística Industrial Apodaca S.A.',
        customerRfc: 'LIA200112C88',
        status: 'COTIZACION',
        items: [
          { productId: 'prd-2', sku: 'ROD-SKF-6205', productName: 'Rodamiento Rígido SKF 6205-2RS', quantity: 4, unitPrice: 265, unitCost: 145, lineTotal: 1060 },
          { productId: 'prd-5', sku: 'ACE-HID-68', productName: 'Aceite Hidráulico ISO 68 (Cubeta 19L)', quantity: 3, unitPrice: 2150, unitCost: 1350, lineTotal: 6450 }
        ],
        discountPct: 5,
        subtotal: 7134.5,
        iva: 1141.52,
        total: 8276.02,
        paidAmount: 0,
        dueDate: dPlus20,
        notes: 'Vigencia de cotización: 10 días hábiles',
        createdBy: 'Andrea López (Ventas)',
        createdAt: `${d0} 10:05`
      }
    ],
    purchases: [
      {
        id: 'oc-1',
        folio: 'OC-2026-001',
        supplierId: 'sup-1',
        supplierName: 'Importadora Ferretera Nacional S.A. de C.V.',
        status: 'RECIBIDA',
        items: [
          { productId: 'prd-1', sku: 'VAL-BR-050', productName: 'Válvula de Esfera Bronce 2"', quantity: 40, unitPrice: 420, unitCost: 420, lineTotal: 16800 }
        ],
        subtotal: 16800,
        iva: 2688,
        total: 19488,
        paidAmount: 10000,
        dueDate: dPlus10,
        createdBy: 'Carlos Ruiz (Almacén)',
        createdAt: `${dMinus18} 08:45`
      },
      {
        id: 'oc-2',
        folio: 'OC-2026-002',
        supplierId: 'sup-2',
        supplierName: 'Lubricantes y Químicos Industriales MX',
        status: 'BORRADOR',
        items: [
          { productId: 'prd-5', sku: 'ACE-HID-68', productName: 'Aceite Hidráulico ISO 68 (Cubeta 19L)', quantity: 10, unitPrice: 1320, unitCost: 1320, lineTotal: 13200 },
          { productId: 'prd-6', sku: 'DIS-COR-45', productName: 'Disco de Corte Inox 4.5" (Paq. 25 pzas)', quantity: 15, unitPrice: 305, unitCost: 305, lineTotal: 4575 }
        ],
        subtotal: 17775,
        iva: 2844,
        total: 20619,
        paidAmount: 0,
        dueDate: dPlus20,
        createdBy: 'Carlos Ruiz (Almacén)',
        createdAt: `${d0} 09:20`
      }
    ],
    payments: [
      { id: 'pay-1', direction: 'COBRO_CXC', referenceId: 'vta-1', referenceFolio: 'VTA-2026-001', partyName: 'Maquinados y Troqueles del Norte S.A. de C.V.', amount: 6000, method: 'TRANSFERENCIA', notes: 'Anticipo SPEI #88412', actorName: 'Sofía Castro (Finanzas)', createdAt: `${dMinus8} 13:00` },
      { id: 'pay-2', direction: 'COBRO_CXC', referenceId: 'vta-2', referenceFolio: 'VTA-2026-002', partyName: 'Aceros y Perfiles Regios S. de R.L.', amount: 18874.59, method: 'TRANSFERENCIA', notes: 'Pago liquidado SPEI #90112', actorName: 'Sofía Castro (Finanzas)', createdAt: `${dMinus2} 10:20` },
      { id: 'pay-3', direction: 'PAGO_CXP', referenceId: 'oc-1', referenceFolio: 'OC-2026-001', partyName: 'Importadora Ferretera Nacional S.A. de C.V.', amount: 10000, method: 'TRANSFERENCIA', notes: 'Abono parcial a proveedor', actorName: 'Sofía Castro (Finanzas)', createdAt: `${dMinus8} 16:40` }
    ],
    auditLogs: [
      {
        id: 'aud-4',
        severity: 'CRITICAL',
        module: 'PROVEEDORES',
        action: 'SOLICITUD_CAMBIO_CLABE',
        summary: 'Solicitud de cambio de CLABE en Importadora Ferretera Nacional S.A. de C.V. (BBVA → STP) sin confirmación telefónica. Pagos SPEI retenidos hasta aprobación.',
        actorName: 'Carlos Ruiz (Almacén)',
        actorRole: 'almacen',
        createdAt: `${d0} 09:45`
      },
      {
        id: 'aud-3',
        severity: 'CRITICAL',
        module: 'INVENTARIO',
        action: 'AJUSTE_NEGATIVO_ALTO',
        summary: 'Ajuste manual negativo de -8 unidades en DIS-COR-45 (umbral de alerta: 5). Motivo: Merma reportada en conteo cíclico.',
        actorName: 'Carlos Ruiz (Almacén)',
        actorRole: 'almacen',
        metadata: { sku: 'DIS-COR-45', delta: -8 },
        createdAt: `${dMinus2} 17:40`
      },
      {
        id: 'aud-2',
        severity: 'WARN',
        module: 'VENTAS',
        action: 'DESCUENTO_SOBRE_UMBRAL',
        summary: 'Venta VTA-2026-002 emitida con 12% de descuento (supera el límite autorizado del 10%).',
        actorName: 'Andrea López (Ventas)',
        actorRole: 'ventas',
        metadata: { folio: 'VTA-2026-002', discountPct: 12 },
        createdAt: `${dMinus8} 15:10`
      },
      {
        id: 'aud-1',
        severity: 'INFO',
        module: 'SEGURIDAD',
        action: 'RLS_VERIFICADO',
        summary: 'Políticas RBAC, control crediticio y bitácora inmutable inicializadas en Triskel ERP.',
        actorName: 'Sistema Triskel',
        actorRole: 'admin',
        createdAt: `${dMinus18} 08:00`
      }
    ]
  };
}
