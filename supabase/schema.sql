-- ============================================================================
-- TRISKEL ERP — ESQUEMA POSTGRESQL / SUPABASE (SECURITY-BY-DESIGN)
-- ============================================================================
-- Incluye:
--  1. Aislamiento Multi-Empresa (Multi-tenant) mediante Row-Level Security (RLS)
--  2. Control de Acceso Basado en Roles (RBAC): admin, ventas, almacen, finanzas
--  3. Kardex de inventario, Ventas/Cotizaciones (IVA 16%), Compras y CxC/CxP
--  4. Bitácora de Auditoría INMUTABLE protegida por Trigger anti-manipulación
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. ORGANIZACIONES Y PERFILES (RBAC)
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  rfc text not null default '',
  iva_rate numeric(5,4) not null default 0.1600,
  max_discount_without_alert numeric(5,2) not null default 10.00,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  display_name text not null,
  role text not null check (role in ('admin', 'ventas', 'almacen', 'finanzas')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Funciones auxiliares para RLS
create or replace function public.auth_org_id() returns uuid
language sql stable security definer as $$
  select org_id from public.profiles where id = auth.uid() and active = true limit 1;
$$;

create or replace function public.auth_role() returns text
language sql stable security definer as $$
  select role from public.profiles where id = auth.uid() and active = true limit 1;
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
  warehouse text not null default 'Almacén Principal',
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (org_id, sku)
);

create table if not exists public.kardex_movements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  movement_type text not null check (movement_type in ('ENTRADA_COMPRA', 'SALIDA_VENTA', 'AJUSTE_MANUAL', 'DEVOLUCION')),
  quantity numeric(14,2) not null,
  previous_stock numeric(14,2) not null,
  new_stock numeric(14,2) not null,
  unit_cost numeric(14,2) not null default 0,
  reference_folio text not null default '',
  reason text not null default '',
  actor_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- 3. CLIENTES Y PROVEEDORES
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  rfc text not null default '',
  email text not null default '',
  phone text not null default '',
  credit_limit numeric(14,2) not null default 50000,
  credit_days integer not null default 15,
  created_at timestamptz not null default now()
);

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  rfc text not null default '',
  email text not null default '',
  phone text not null default '',
  payment_days integer not null default 30,
  created_at timestamptz not null default now()
);

-- 4. VENTAS Y COTIZACIONES
create table if not exists public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  folio text not null,
  customer_id uuid not null references public.customers(id) on delete restrict,
  status text not null check (status in ('COTIZACION', 'CONFIRMADA', 'CANCELADA')),
  discount_pct numeric(5,2) not null default 0 check (discount_pct >= 0 and discount_pct <= 100),
  subtotal numeric(14,2) not null default 0,
  iva numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  due_date date not null,
  notes text not null default '',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (org_id, folio)
);

create table if not exists public.sales_order_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  order_id uuid not null references public.sales_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity numeric(14,2) not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  unit_cost numeric(14,2) not null default 0,
  line_total numeric(14,2) not null
);

-- 5. COMPRAS A PROVEEDORES
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  folio text not null,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  status text not null check (status in ('BORRADOR', 'RECIBIDA', 'CANCELADA')),
  subtotal numeric(14,2) not null default 0,
  iva numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  due_date date not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (org_id, folio)
);

-- 6. PAGOS (CxC Y CxP)
create table if not exists public.financial_payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  direction text not null check (direction in ('COBRO_CXC', 'PAGO_CXP')),
  reference_id uuid not null,
  reference_folio text not null,
  amount numeric(14,2) not null check (amount > 0),
  method text not null check (method in ('TRANSFERENCIA', 'EFECTIVO', 'TARJETA', 'CHEQUE')),
  notes text not null default '',
  actor_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- 7. BITÁCORA DE AUDITORÍA INMUTABLE (SELLO DE SEGURIDAD TRISKEL)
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

-- 8. ACTIVACIÓN DE ROW-LEVEL SECURITY (RLS) EN TODAS LAS TABLAS
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.kardex_movements enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.sales_orders enable row level security;
alter table public.sales_order_items enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.financial_payments enable row level security;
alter table public.audit_logs enable row level security;

-- Políticas de aislamiento por organización + RBAC
create policy "org_read_own" on public.organizations for select using (id = public.auth_org_id());
create policy "profiles_read_org" on public.profiles for select using (org_id = public.auth_org_id());

create policy "products_select_org" on public.products for select using (org_id = public.auth_org_id());
create policy "products_write_rbac" on public.products for all
  using (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'almacen'))
  with check (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'almacen'));

create policy "kardex_select_org" on public.kardex_movements for select using (org_id = public.auth_org_id());
create policy "kardex_insert_org" on public.kardex_movements for insert with check (org_id = public.auth_org_id());

create policy "customers_select_org" on public.customers for select using (org_id = public.auth_org_id());
create policy "customers_write_rbac" on public.customers for all
  using (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'ventas', 'finanzas'))
  with check (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'ventas', 'finanzas'));

create policy "suppliers_select_org" on public.suppliers for select using (org_id = public.auth_org_id());
create policy "suppliers_write_rbac" on public.suppliers for all
  using (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'almacen', 'finanzas'))
  with check (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'almacen', 'finanzas'));

create policy "sales_select_org" on public.sales_orders for select using (org_id = public.auth_org_id());
create policy "sales_write_rbac" on public.sales_orders for all
  using (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'ventas', 'finanzas'))
  with check (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'ventas', 'finanzas'));

create policy "sales_items_org" on public.sales_order_items for all
  using (org_id = public.auth_org_id())
  with check (org_id = public.auth_org_id());

create policy "purchases_select_org" on public.purchase_orders for select using (org_id = public.auth_org_id());
create policy "purchases_write_rbac" on public.purchase_orders for all
  using (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'almacen', 'finanzas'))
  with check (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'almacen', 'finanzas'));

create policy "payments_select_org" on public.financial_payments for select using (org_id = public.auth_org_id());
create policy "payments_insert_rbac" on public.financial_payments for insert
  with check (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'finanzas', 'ventas'));

create policy "audit_select_rbac" on public.audit_logs for select
  using (org_id = public.auth_org_id() and public.auth_role() in ('admin', 'finanzas'));
create policy "audit_insert_org" on public.audit_logs for insert
  with check (org_id = public.auth_org_id());

-- Índices para rendimiento operativo
create index if not exists idx_products_org_sku on public.products(org_id, sku);
create index if not exists idx_kardex_org_prod on public.kardex_movements(org_id, product_id, created_at desc);
create index if not exists idx_sales_org_status on public.sales_orders(org_id, status, due_date);
create index if not exists idx_audit_org_sev on public.audit_logs(org_id, severity, created_at desc);
