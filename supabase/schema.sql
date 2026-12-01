-- ============================================================================
-- TRISKEL ERP v2.0 — ESQUEMA POSTGRESQL / SUPABASE (PRODUCCIÓN MULTI-EMPRESA)
-- ============================================================================
-- Incluye:
--  1. Onboarding atómico de nueva PyME (RPC bootstrap_new_organization)
--  2. Aislamiento Multi-Empresa (Multi-tenant) mediante Row-Level Security (RLS)
--  3. Control de Acceso Basado en Roles (RBAC): admin, ventas, almacen, finanzas
--  4. CRM Clientes (RFC, Régimen SAT, CFDI, Límite y Estatus de Crédito)
--  5. SRM Proveedores con Flujo Maker-Checker Anti-Fraude para cambios de CLABE
--  6. Kardex, Ventas/Cotizaciones, Compras, Pagos CxC/CxP y Bitácora Inmutable
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. ORGANIZACIONES Y PERFILES (RBAC)
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  rfc text not null default '',
  address text not null default '',
  iva_rate numeric(5,4) not null default 0.1600,
  max_discount_without_alert numeric(5,2) not null default 10.00,
  max_manual_adjust_without_alert numeric(10,2) not null default 5.00,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  display_name text not null,
  email text not null default '',
  role text not null check (role in ('admin', 'ventas', 'almacen', 'finanzas')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.auth_org_id() returns uuid
language sql stable security definer as $$
  select org_id from public.profiles where id = auth.uid() and active = true limit 1;
$$;

create or replace function public.auth_role() returns text
language sql stable security definer as $$
  select role from public.profiles where id = auth.uid() and active = true limit 1;
$$;

-- RPC de Onboarding: crea la Organización y el Perfil Admin del usuario recién registrado
create or replace function public.bootstrap_new_organization(
  p_org_name text,
  p_org_rfc text,
  p_org_address text,
  p_display_name text
) returns uuid
language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
  v_existing_org uuid;
  v_new_org uuid;
  v_email text;
begin
  if v_uid is null then
    raise exception 'Debes iniciar sesión para registrar una organización.';
  end if;

  select org_id into v_existing_org from public.profiles where id = v_uid;
  if v_existing_org is not null then
    return v_existing_org;
  end if;

  select coalesce(email, '') into v_email from auth.users where id = v_uid;

  insert into public.organizations (name, rfc, address)
  values (trim(p_org_name), upper(trim(p_org_rfc)), trim(p_org_address))
  returning id into v_new_org;

  insert into public.profiles (id, org_id, display_name, email, role)
  values (v_uid, v_new_org, trim(p_display_name), v_email, 'admin');

  insert into public.audit_logs (org_id, severity, module, action, summary, actor_name, actor_role)
  values (
    v_new_org,
    'INFO',
    'SEGURIDAD',
    'ONBOARDING_EMPRESA',
    'Organización inicializada con políticas RLS y bitácora inmutable.',
    trim(p_display_name),
    'admin'
  );

  return v_new_org;
end;
$$;

-- 2. INVENTARIO Y KARDEX
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  sku text not null,
  name text not null,
  category text not null default 'General',
  unit text not null default 'PZA',
  avg_cost numeric(14,2) not null default 0 check (avg_cost >= 0),
  sale_price numeric(14,2) not null default 0 check (sale_price >= 0),
  stock numeric(14,2) not null default 0,
  min_stock numeric(14,2) not null default 5 check (min_stock >= 0),
  warehouse text not null default 'Almacén A',
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (org_id, sku)
);

create table if not exists public.kardex_movements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  sku text not null,
  product_name text not null,
  movement_type text not null check (movement_type in ('ENTRADA_COMPRA', 'SALIDA_VENTA', 'AJUSTE_MANUAL', 'DEVOLUCION')),
  quantity numeric(14,2) not null,
  previous_stock numeric(14,2) not null,
  new_stock numeric(14,2) not null,
  unit_cost numeric(14,2) not null default 0,
  reference_folio text not null default '',
  reason text not null default '',
  actor_name text not null default '',
  created_at timestamptz not null default now()
);

-- 3. CLIENTES (CRM COMERCIAL + CONTROL DE CRÉDITO)
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  rfc text not null default 'XAXX010101000',
  tax_regime text not null default '601 - General de Ley Personas Morales',
  postal_code text not null default '64000',
  cfdi_use text not null default 'G01 - Adquisición de mercancías',
  price_tier text not null default 'MENUDEO' check (price_tier in ('MENUDEO', 'MAYOREO', 'DISTRIBUIDOR')),
  contact_name text not null default '',
  email text not null default '',
  phone text not null default '',
  credit_limit numeric(14,2) not null default 50000 check (credit_limit >= 0),
  credit_days integer not null default 15 check (credit_days >= 0),
  credit_status text not null default 'ACTIVO' check (credit_status in ('ACTIVO', 'BLOQUEADO')),
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- 4. PROVEEDORES (SRM + CONTROL ANTI-FRAUDE DE CLABE BANCARIA)
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  rfc text not null default '',
  contact_name text not null default '',
  email text not null default '',
  phone text not null default '',
  payment_days integer not null default 30 check (payment_days >= 0),
  bank_name text not null default '',
  clabe text not null default '',
  clabe_verified boolean not null default true,
  pending_bank_name text,
  pending_clabe text,
  pending_requested_by text,
  pending_reason text,
  pending_phone_verified boolean not null default false,
  pending_requested_at timestamptz,
  created_at timestamptz not null default now()
);

-- 5. VENTAS Y COTIZACIONES
create table if not exists public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  folio text not null,
  customer_id uuid not null references public.customers(id) on delete restrict,
  customer_name text not null,
  customer_rfc text not null,
  status text not null check (status in ('COTIZACION', 'CONFIRMADA', 'CANCELADA')),
  items jsonb not null default '[]'::jsonb,
  discount_pct numeric(5,2) not null default 0 check (discount_pct >= 0 and discount_pct <= 100),
  subtotal numeric(14,2) not null default 0,
  iva numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  due_date date not null,
  notes text not null default '',
  credit_override_by text,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  unique (org_id, folio)
);

-- 6. COMPRAS A PROVEEDORES
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  folio text not null,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  supplier_name text not null,
  status text not null check (status in ('BORRADOR', 'RECIBIDA', 'CANCELADA')),
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(14,2) not null default 0,
  iva numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  due_date date not null,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  unique (org_id, folio)
);

-- 7. PAGOS (CxC Y CxP)
create table if not exists public.financial_payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  direction text not null check (direction in ('COBRO_CXC', 'PAGO_CXP')),
  reference_id uuid not null,
  reference_folio text not null,
  party_name text not null,
  amount numeric(14,2) not null check (amount > 0),
  method text not null check (method in ('TRANSFERENCIA', 'EFECTIVO', 'TARJETA', 'CHEQUE')),
  notes text not null default '',
  actor_name text not null default '',
  created_at timestamptz not null default now()
);

-- 8. BITÁCORA DE AUDITORÍA INMUTABLE
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  severity text not null check (severity in ('INFO', 'WARN', 'CRITICAL')),
  module text not null,
  action text not null,
  summary text not null,
  actor_name text not null,
  actor_role text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.prevent_audit_tampering() returns trigger
language plpgsql as $$
begin
  raise exception 'SECURITY VIOLATION: audit_logs es inmutable (no se permite UPDATE ni DELETE).';
end;
$$;

drop trigger if exists trg_audit_logs_immutable on public.audit_logs;
create trigger trg_audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function public.prevent_audit_tampering();

-- 9. ROW-LEVEL SECURITY (RLS)
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.kardex_movements enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.sales_orders enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.financial_payments enable row level security;
alter table public.audit_logs enable row level security;

create policy "org_select" on public.organizations for select using (id = public.auth_org_id());
create policy "org_update_admin" on public.organizations for update
  using (id = public.auth_org_id() and public.auth_role() = 'admin');

create policy "profiles_select" on public.profiles for select using (org_id = public.auth_org_id());

create policy "products_select" on public.products for select using (org_id = public.auth_org_id());
create policy "products_write" on public.products for all
  using (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'almacen', 'ventas'))
  with check (org_id = public.auth_org_id());

create policy "kardex_select" on public.kardex_movements for select using (org_id = public.auth_org_id());
create policy "kardex_insert" on public.kardex_movements for insert with check (org_id = public.auth_org_id());

create policy "customers_select" on public.customers for select using (org_id = public.auth_org_id());
create policy "customers_write" on public.customers for all
  using (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'ventas', 'finanzas'))
  with check (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'ventas', 'finanzas'));

create policy "suppliers_select" on public.suppliers for select using (org_id = public.auth_org_id());
create policy "suppliers_write" on public.suppliers for all
  using (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'almacen', 'finanzas'))
  with check (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'almacen', 'finanzas'));

create policy "sales_select" on public.sales_orders for select using (org_id = public.auth_org_id());
create policy "sales_write" on public.sales_orders for all
  using (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'ventas', 'finanzas'))
  with check (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'ventas', 'finanzas'));

create policy "purchases_select" on public.purchase_orders for select using (org_id = public.auth_org_id());
create policy "purchases_write" on public.purchase_orders for all
  using (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'almacen', 'finanzas'))
  with check (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'almacen', 'finanzas'));

create policy "payments_select" on public.financial_payments for select using (org_id = public.auth_org_id());
create policy "payments_insert" on public.financial_payments for insert
  with check (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'finanzas', 'ventas'));

create policy "audit_select" on public.audit_logs for select
  using (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'finanzas'));
create policy "audit_insert" on public.audit_logs for insert
  with check (org_id = public.auth_org_id());

create index if not exists idx_products_org_sku on public.products(org_id, sku);
create index if not exists idx_customers_org_rfc on public.customers(org_id, rfc);
create index if not exists idx_suppliers_org_rfc on public.suppliers(org_id, rfc);
create index if not exists idx_sales_org_cust on public.sales_orders(org_id, customer_id, status);
create index if not exists idx_audit_org_created on public.audit_logs(org_id, created_at desc);
