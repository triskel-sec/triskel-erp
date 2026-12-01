# 🛡️ Triskel ERP — ERP Comercial Seguro por Diseño para PyMEs

[![CI & Deploy](https://github.com/triskel-sec/triskel-erp/actions/workflows/ci-deploy.yml/badge.svg)](https://github.com/triskel-sec/triskel-erp/actions/workflows/ci-deploy.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue)
![React](https://img.shields.io/badge/React-18-61DAFB)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20RLS-3ECF8E)

**Triskel ERP** es un sistema de gestión comercial e inventarios pensado para **comercializadoras, distribuidoras y PyMEs industriales en México**, construido con arquitectura moderna (**React + TypeScript + Tailwind + Supabase PostgreSQL**) e integrando **controles de ciberseguridad y anti-fraude desde el diseño**.

🔗 **Demo Interactivo en Vivo (con simulador de roles RBAC):** https://triskel-sec.github.io/triskel-erp/

---

## 🎯 Módulos incluidos (V1)

1. **📊 Dashboard Ejecutivo:** KPIs financieros en tiempo real, valuación de inventario por categoría, alertas de reposición urgente y feed de control interno.
2. **📦 Inventario & Kardex:** Control de SKUs, costo promedio ponderado, margen bruto %, historial de entradas/salidas/ajustes y alertas de stock mínimo.
3. **🧾 Ventas & Cotizaciones (PDF):** Flujo completo *Cotización → Venta Confirmada* (descuenta stock en Kardex), cálculo de IVA 16% México y vista previa imprimible/PDF.
4. **🛒 Compras a Proveedores:** Órdenes de compra y recepción en almacén con recálculo automático del **costo promedio ponderado**.
5. **💰 Finanzas (CxC / CxP):** Cartera de cuentas por cobrar con semáforo de vencimiento, cuentas por pagar y registro de cobros/abonos.
6. **🛡️ Centro de Seguridad Triskel (Diferenciador):**
   - **RBAC por Roles (`Admin`, `Ventas`, `Almacén`, `Finanzas`)** reflejado en UI y en políticas **Row-Level Security (RLS)** de PostgreSQL.
   - **Bitácora de Auditoría Inmutable:** en PostgreSQL, un trigger (`trg_audit_logs_immutable`) bloquea cualquier `UPDATE` o `DELETE` sobre los logs.
   - **Motor de Alertas Anti-Fraude:** detecta automáticamente ventas debajo del costo (`CRITICAL`), descuentos sobre el umbral autorizado (`WARN`/`CRITICAL`), cancelaciones y ajustes manuales negativos altos (robo hormiga).

---

## 🏗️ Arquitectura

```mermaid
flowchart LR
  UI["React + TypeScript + Tailwind (PWA/SPA)"] --> Domain["Motor de Dominio (IVA, Kardex, RBAC, Anti-Fraude)"]
  Domain --> Local["LocalDemoStore (Demo instantáneo)"]
  Domain --> Supa["Supabase Client (HTTPS / JWT)"]
  Supa --> PG["PostgreSQL + Row-Level Security (RLS)"]
  PG --> Audit["audit_logs (Trigger Inmutable)"]
```

---

## 🚀 Instalación y desarrollo local

```bash
npm install
npm run dev
```

### Pruebas automatizadas y verificación de tipos
```bash
npm run typecheck
npm test
npm run build
```

### Despliegue de Base de Datos en Producción (Supabase)
1. Crea un proyecto gratuito en [Supabase](https://supabase.com).
2. Abre el **SQL Editor** y ejecuta completo el archivo [`supabase/schema.sql`](./supabase/schema.sql) (crea todas las tablas, índices, políticas **RLS** y el trigger inmutable de auditoría).
3. Entra en **Seguridad Triskel → Conexión Supabase** dentro del ERP (o configura `.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`).

---

## 📄 Licencia
MIT — Desarrollado por **Triskel**.
