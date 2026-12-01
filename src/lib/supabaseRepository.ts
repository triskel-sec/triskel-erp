import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AuditLogEntry,
  Customer,
  ErpState,
  FinancialPayment,
  KardexMovement,
  OrganizationSettings,
  Product,
  PurchaseOrder,
  Role,
  SalesOrder,
  Supplier,
  UserSession
} from '../types/erp';

function fmtTs(iso?: string | null): string {
  if (!iso) return '';
  return String(iso).replace('T', ' ').slice(0, 16);
}

/**
 * Carga el perfil del usuario autenticado y todo el estado multi-tenant de su organización desde PostgreSQL (con RLS).
 */
export async function fetchSupabaseWorkspace(
  client: SupabaseClient
): Promise<{ user: UserSession; state: ErpState }> {
  const { data: userData, error: userErr } = await client.auth.getUser();
  if (userErr || !userData.user) {
    throw new Error('No hay sesión activa en Supabase.');
  }

  const uid = userData.user.id;
  const { data: profile, error: profErr } = await client
    .from('profiles')
    .select('*')
    .eq('id', uid)
    .maybeSingle();

  if (profErr) throw new Error(`Error leyendo perfil: ${profErr.message}`);
  if (!profile) {
    throw new Error('Tu usuario aún no tiene una organización asignada. Completa el registro de empresa.');
  }

  const orgId = String(profile.org_id);

  const [
    orgRes,
    prodRes,
    kdxRes,
    custRes,
    supRes,
    salesRes,
    purchRes,
    payRes,
    audRes
  ] = await Promise.all([
    client.from('organizations').select('*').eq('id', orgId).single(),
    client.from('products').select('*').order('sku'),
    client.from('kardex_movements').select('*').order('created_at', { ascending: false }).limit(200),
    client.from('customers').select('*').order('name'),
    client.from('suppliers').select('*').order('name'),
    client.from('sales_orders').select('*').order('created_at', { ascending: false }),
    client.from('purchase_orders').select('*').order('created_at', { ascending: false }),
    client.from('financial_payments').select('*').order('created_at', { ascending: false }),
    client.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200)
  ]);

  if (orgRes.error) throw new Error(`Error leyendo organización: ${orgRes.error.message}`);

  const orgRow = orgRes.data;
  const org: OrganizationSettings = {
    id: String(orgRow.id),
    name: String(orgRow.name || ''),
    rfc: String(orgRow.rfc || ''),
    address: String(orgRow.address || ''),
    ivaRate: Number(orgRow.iva_rate ?? 0.16),
    maxDiscountWithoutAlert: Number(orgRow.max_discount_without_alert ?? 10),
    maxManualAdjustWithoutAlert: Number(orgRow.max_manual_adjust_without_alert ?? 5)
  };

  const products: Product[] = (prodRes.data || []).map((r) => ({
    id: String(r.id),
    sku: String(r.sku),
    name: String(r.name),
    category: String(r.category || 'General'),
    unit: String(r.unit || 'PZA'),
    avgCost: Number(r.avg_cost || 0),
    salePrice: Number(r.sale_price || 0),
    stock: Number(r.stock || 0),
    minStock: Number(r.min_stock || 0),
    warehouse: String(r.warehouse || 'Almacén A'),
    active: r.active !== false
  }));

  const kardex: KardexMovement[] = (kdxRes.data || []).map((r) => ({
    id: String(r.id),
    productId: String(r.product_id),
    sku: String(r.sku || ''),
    productName: String(r.product_name || ''),
    type: r.movement_type,
    quantity: Number(r.quantity || 0),
    previousStock: Number(r.previous_stock || 0),
    newStock: Number(r.new_stock || 0),
    unitCost: Number(r.unit_cost || 0),
    referenceFolio: String(r.reference_folio || ''),
    reason: String(r.reason || ''),
    actorName: String(r.actor_name || ''),
    createdAt: fmtTs(r.created_at)
  }));

  const customers: Customer[] = (custRes.data || []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    rfc: String(r.rfc || 'XAXX010101000'),
    taxRegime: String(r.tax_regime || '601 - General de Ley Personas Morales'),
    postalCode: String(r.postal_code || '64000'),
    cfdiUse: String(r.cfdi_use || 'G01 - Adquisición de mercancías'),
    priceTier: (r.price_tier || 'MENUDEO') as Customer['priceTier'],
    contactName: String(r.contact_name || ''),
    email: String(r.email || ''),
    phone: String(r.phone || ''),
    creditLimit: Number(r.credit_limit ?? 50000),
    creditDays: Number(r.credit_days ?? 15),
    creditStatus: (r.credit_status || 'ACTIVO') as Customer['creditStatus'],
    notes: String(r.notes || '')
  }));

  const suppliers: Supplier[] = (supRes.data || []).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    rfc: String(r.rfc || ''),
    contactName: String(r.contact_name || ''),
    email: String(r.email || ''),
    phone: String(r.phone || ''),
    paymentDays: Number(r.payment_days ?? 30),
    bankName: String(r.bank_name || ''),
    clabe: String(r.clabe || ''),
    clabeVerified: r.clabe_verified !== false,
    pendingBankChange: r.pending_clabe
      ? {
          bankName: String(r.pending_bank_name || ''),
          clabe: String(r.pending_clabe),
          requestedBy: String(r.pending_requested_by || ''),
          reason: String(r.pending_reason || ''),
          phoneVerified: Boolean(r.pending_phone_verified),
          requestedAt: fmtTs(r.pending_requested_at)
        }
      : null
  }));

  const sales: SalesOrder[] = (salesRes.data || []).map((r) => ({
    id: String(r.id),
    folio: String(r.folio),
    customerId: String(r.customer_id),
    customerName: String(r.customer_name),
    customerRfc: String(r.customer_rfc),
    status: r.status,
    items: Array.isArray(r.items) ? r.items : [],
    discountPct: Number(r.discount_pct || 0),
    subtotal: Number(r.subtotal || 0),
    iva: Number(r.iva || 0),
    total: Number(r.total || 0),
    paidAmount: Number(r.paid_amount || 0),
    dueDate: String(r.due_date || ''),
    notes: String(r.notes || ''),
    creditOverrideBy: r.credit_override_by ? String(r.credit_override_by) : undefined,
    createdBy: String(r.created_by || ''),
    createdAt: fmtTs(r.created_at)
  }));

  const purchases: PurchaseOrder[] = (purchRes.data || []).map((r) => ({
    id: String(r.id),
    folio: String(r.folio),
    supplierId: String(r.supplier_id),
    supplierName: String(r.supplier_name),
    status: r.status,
    items: Array.isArray(r.items) ? r.items : [],
    subtotal: Number(r.subtotal || 0),
    iva: Number(r.iva || 0),
    total: Number(r.total || 0),
    paidAmount: Number(r.paid_amount || 0),
    dueDate: String(r.due_date || ''),
    createdBy: String(r.created_by || ''),
    createdAt: fmtTs(r.created_at)
  }));

  const payments: FinancialPayment[] = (payRes.data || []).map((r) => ({
    id: String(r.id),
    direction: r.direction,
    referenceId: String(r.reference_id),
    referenceFolio: String(r.reference_folio),
    partyName: String(r.party_name),
    amount: Number(r.amount || 0),
    method: r.method,
    notes: String(r.notes || ''),
    actorName: String(r.actor_name || ''),
    createdAt: fmtTs(r.created_at)
  }));

  const auditLogs: AuditLogEntry[] = (audRes.data || []).map((r) => ({
    id: String(r.id),
    severity: r.severity,
    module: r.module,
    action: String(r.action),
    summary: String(r.summary),
    actorName: String(r.actor_name),
    actorRole: r.actor_role as Role,
    metadata: (r.metadata as AuditLogEntry['metadata']) || undefined,
    createdAt: fmtTs(r.created_at)
  }));

  const user: UserSession = {
    id: uid,
    name: String(profile.display_name || userData.user.email || 'Usuario'),
    role: (profile.role || 'ventas') as Role,
    email: String(userData.user.email || ''),
    orgId
  };

  return {
    user,
    state: {
      org,
      products,
      kardex,
      customers,
      suppliers,
      sales,
      purchases,
      payments,
      auditLogs
    }
  };
}

/**
 * Persistencia asíncrona en Supabase PostgreSQL para operaciones del ERP cuando hay sesión real activa.
 */
export const cloudSync = {
  async insertAudit(client: SupabaseClient, orgId: string, log: AuditLogEntry): Promise<void> {
    await client.from('audit_logs').insert({
      org_id: orgId,
      severity: log.severity,
      module: log.module,
      action: log.action,
      summary: log.summary,
      actor_name: log.actorName,
      actor_role: log.actorRole,
      metadata: log.metadata || {}
    });
  },

  async upsertCustomer(client: SupabaseClient, orgId: string, c: Customer, isNew: boolean): Promise<string> {
    const payload = {
      org_id: orgId,
      name: c.name,
      rfc: c.rfc,
      tax_regime: c.taxRegime,
      postal_code: c.postalCode,
      cfdi_use: c.cfdiUse,
      price_tier: c.priceTier,
      contact_name: c.contactName,
      email: c.email,
      phone: c.phone,
      credit_limit: c.creditLimit,
      credit_days: c.creditDays,
      credit_status: c.creditStatus,
      notes: c.notes
    };
    if (isNew) {
      const { data, error } = await client.from('customers').insert(payload).select('id').single();
      if (error) throw new Error(error.message);
      return String(data.id);
    }
    const { error } = await client.from('customers').update(payload).eq('id', c.id);
    if (error) throw new Error(error.message);
    return c.id;
  },

  async upsertSupplier(client: SupabaseClient, orgId: string, s: Supplier, isNew: boolean): Promise<string> {
    const payload = {
      org_id: orgId,
      name: s.name,
      rfc: s.rfc,
      contact_name: s.contactName,
      email: s.email,
      phone: s.phone,
      payment_days: s.paymentDays,
      bank_name: s.bankName,
      clabe: s.clabe,
      clabe_verified: s.clabeVerified,
      pending_bank_name: s.pendingBankChange?.bankName ?? null,
      pending_clabe: s.pendingBankChange?.clabe ?? null,
      pending_requested_by: s.pendingBankChange?.requestedBy ?? null,
      pending_reason: s.pendingBankChange?.reason ?? null,
      pending_phone_verified: s.pendingBankChange?.phoneVerified ?? false,
      pending_requested_at: s.pendingBankChange ? new Date().toISOString() : null
    };
    if (isNew) {
      const { data, error } = await client.from('suppliers').insert(payload).select('id').single();
      if (error) throw new Error(error.message);
      return String(data.id);
    }
    const { error } = await client.from('suppliers').update(payload).eq('id', s.id);
    if (error) throw new Error(error.message);
    return s.id;
  },

  async insertProduct(client: SupabaseClient, orgId: string, p: Product): Promise<string> {
    const { data, error } = await client
      .from('products')
      .insert({
        org_id: orgId,
        sku: p.sku,
        name: p.name,
        category: p.category,
        unit: p.unit,
        avg_cost: p.avgCost,
        sale_price: p.salePrice,
        stock: p.stock,
        min_stock: p.minStock,
        warehouse: p.warehouse,
        active: true
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    return String(data.id);
  },

  async updateProductFields(
    client: SupabaseClient,
    productId: string,
    fields: Partial<{ sale_price: number; stock: number; avg_cost: number }>
  ): Promise<void> {
    const { error } = await client.from('products').update(fields).eq('id', productId);
    if (error) throw new Error(error.message);
  },

  async insertKardex(client: SupabaseClient, orgId: string, k: KardexMovement): Promise<void> {
    await client.from('kardex_movements').insert({
      org_id: orgId,
      product_id: k.productId,
      sku: k.sku,
      product_name: k.productName,
      movement_type: k.type,
      quantity: k.quantity,
      previous_stock: k.previousStock,
      new_stock: k.newStock,
      unit_cost: k.unitCost,
      reference_folio: k.referenceFolio,
      reason: k.reason,
      actor_name: k.actorName
    });
  },

  async insertSale(client: SupabaseClient, orgId: string, s: SalesOrder): Promise<string> {
    const { data, error } = await client
      .from('sales_orders')
      .insert({
        org_id: orgId,
        folio: s.folio,
        customer_id: s.customerId,
        customer_name: s.customerName,
        customer_rfc: s.customerRfc,
        status: s.status,
        items: s.items,
        discount_pct: s.discountPct,
        subtotal: s.subtotal,
        iva: s.iva,
        total: s.total,
        paid_amount: s.paidAmount,
        due_date: s.dueDate,
        notes: s.notes,
        credit_override_by: s.creditOverrideBy || null,
        created_by: s.createdBy
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    return String(data.id);
  },

  async updateSale(
    client: SupabaseClient,
    saleId: string,
    fields: Partial<{ folio: string; status: string; paid_amount: number; credit_override_by: string }>
  ): Promise<void> {
    const { error } = await client.from('sales_orders').update(fields).eq('id', saleId);
    if (error) throw new Error(error.message);
  },

  async insertPurchase(client: SupabaseClient, orgId: string, oc: PurchaseOrder): Promise<string> {
    const { data, error } = await client
      .from('purchase_orders')
      .insert({
        org_id: orgId,
        folio: oc.folio,
        supplier_id: oc.supplierId,
        supplier_name: oc.supplierName,
        status: oc.status,
        items: oc.items,
        subtotal: oc.subtotal,
        iva: oc.iva,
        total: oc.total,
        paid_amount: oc.paidAmount,
        due_date: oc.dueDate,
        created_by: oc.createdBy
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    return String(data.id);
  },

  async updatePurchase(
    client: SupabaseClient,
    purchaseId: string,
    fields: Partial<{ status: string; paid_amount: number }>
  ): Promise<void> {
    const { error } = await client.from('purchase_orders').update(fields).eq('id', purchaseId);
    if (error) throw new Error(error.message);
  },

  async insertPayment(client: SupabaseClient, orgId: string, p: FinancialPayment): Promise<void> {
    await client.from('financial_payments').insert({
      org_id: orgId,
      direction: p.direction,
      reference_id: p.referenceId,
      reference_folio: p.referenceFolio,
      party_name: p.partyName,
      amount: p.amount,
      method: p.method,
      notes: p.notes,
      actor_name: p.actorName
    });
  }
};
