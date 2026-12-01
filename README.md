# 🛡️ Triskel ERP v2.0 — ERP Comercial Multi-Empresa Seguro por Diseño

[![CI & Deploy](https://github.com/triskel-sec/triskel-erp/actions/workflows/ci-deploy.yml/badge.svg)](https://github.com/triskel-sec/triskel-erp/actions/workflows/ci-deploy.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue)
![React](https://img.shields.io/badge/React-18-61DAFB)
![Supabase](https://img.shields.io/badge/Supabase-Auth%20%2B%20PostgreSQL%20RLS-3ECF8E)

**Triskel ERP** es una plataforma de gestión comercial, inventarios, crédito y tesorería diseñada para **comercializadoras, distribuidoras y almacenes PyME en México**, combinando un repositorio real **Supabase Auth + PostgreSQL Row-Level Security** con controles nativos de **prevención de fraude financiero e interno**.

🔗 **Aplicación en Vivo (Login / Onboarding Supabase + Modo Demo Interactivo):** https://triskel-sec.github.io/triskel-erp/

---

## 🚀 Capacidades de Producción (v2.0)

### 1. Autenticación Multi-Empresa & Persistencia PostgreSQL Real
- **Login y Onboarding de PyME (`bootstrap_new_organization` RPC):** crea atómicamente la organización y el perfil `admin` bajo políticas **Row-Level Security (RLS)** en Supabase.
- **Modo Híbrido:** incluye acceso en 1 clic a un **Demo Interactivo** completo con simulador en vivo de 4 roles (`Admin`, `Ventas`, `Almacén`, `Finanzas`).

### 2. CRM de Clientes + Motor de Control Duro de Crédito
- Validación estructural oficial de **RFC del SAT** (Persona Moral, Física y Genéricos) + Régimen Fiscal y Uso CFDI 4.0.
- **Listas de precios diferenciadas** (`MENUDEO`, `MAYOREO`, `DISTRIBUIDOR`) con piso automático de protección sobre el costo promedio.
- **Bloqueo automático en Ventas** si el cliente presenta **saldo vencido**, estatus bloqueado o **excede su línea de crédito** (solo `Admin` o `Finanzas` pueden firmar una excepción, generando evento `CRITICAL` en auditoría).
- **Estado de Cuenta Ejecutivo en PDF** con antigüedad de saldos (*Al corriente, 1–15, 16–30 y +30 días*).

### 3. SRM de Proveedores + Protección Anti-Fraude SPEI (CLABE Maker-Checker)
- **Validador matemático oficial de CLABE (18 dígitos, módulo 10 de Banxico/ABM)** con detección automática de banco (`BBVA`, `Banorte`, `Santander`, `Banregio`, `STP`, etc.).
- **Doble llave contra fraude BEC (cambio apócrifo de cuentas bancarias):** ningún cambio de CLABE se activa directo; entra en cuarentena exigiendo confirmación telefónica y firma de `Admin` o `Finanzas`, alertando en Cuentas por Pagar antes de dispersar SPEI.

### 4. Operación Comercial, Inventario Kardex y Seguridad Triskel
- **Inventario & Kardex:** costo promedio ponderado automático al recibir compras, márgenes en vivo y alertas por ajustes negativos o precios bajo costo.
- **Ventas, Cotizaciones y Compras:** IVA 16%, conversión de cotización a venta con descuento atómico de stock y PDF imprimible.
- **Bitácora Inmutable:** protegida en PostgreSQL mediante el trigger `trg_audit_logs_immutable` que rechaza cualquier `UPDATE` o `DELETE`.

---

## 🛠️ Desarrollo Local y Pruebas

```bash
npm install
npm run typecheck
npm test
npm run build
```

### Conectar tu propia instancia Supabase
1. Crea un proyecto en [Supabase](https://supabase.com) y ejecuta [`supabase/schema.sql`](./supabase/schema.sql) en el **SQL Editor**.
2. En la pantalla inicial de Triskel ERP abre **Conexión a instancia Supabase PostgreSQL**, pega tu `Project URL` y `Anon Key`, y registra tu primera organización desde la pestaña **Registrar PyME**.

---

## 📄 Licencia
MIT — Desarrollado por **Triskel**.
