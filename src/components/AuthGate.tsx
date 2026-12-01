import React, { useState } from 'react';
import { ShieldCheck, Lock, Building2, Play, Database, CheckCircle2 } from 'lucide-react';
import type { SupabaseConfig } from '../types/erp';
import { buildSupabaseClient, saveSupabaseConfig } from '../lib/supabaseClient';
import { validateMexicanRfc } from '../lib/business';

interface AuthGateProps {
  supabaseConfig: SupabaseConfig;
  onUpdateSupabaseConfig: (cfg: SupabaseConfig) => void;
  onAuthenticated: () => void;
  onEnterDemo: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  supabaseConfig,
  onUpdateSupabaseConfig,
  onAuthenticated,
  onEnterDemo
}) => {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [showDbSetup, setShowDbSetup] = useState(!supabaseConfig.url);

  const [sbUrl, setSbUrl] = useState(supabaseConfig.url);
  const [sbKey, setSbKey] = useState(supabaseConfig.anonKey);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [orgRfc, setOrgRfc] = useState('');
  const [orgAddress, setOrgAddress] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const ensureClient = () => {
    const cfg = { url: sbUrl.trim(), anonKey: sbKey.trim() };
    if (!cfg.url || !cfg.anonKey) {
      setShowDbSetup(true);
      throw new Error('Configura primero la URL y Anon Key de tu proyecto Supabase.');
    }
    saveSupabaseConfig(cfg);
    onUpdateSupabaseConfig(cfg);
    const client = buildSupabaseClient(cfg);
    if (!client) throw new Error('Configuración Supabase inválida.');
    return client;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const client = ensureClient();
      const { error: signErr } = await client.auth.signInWithPassword({
        email: email.trim(),
        password
      });
      if (signErr) throw new Error(signErr.message);
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const rfcCheck = validateMexicanRfc(orgRfc);
    if (!rfcCheck.valid) {
      setError(rfcCheck.error || 'RFC inválido.');
      return;
    }

    setLoading(true);
    try {
      const client = ensureClient();
      const { data, error: signErr } = await client.auth.signUp({
        email: email.trim(),
        password
      });
      if (signErr) throw new Error(signErr.message);

      if (!data.session) {
        setInfo(
          'Cuenta creada. Revisa tu correo para confirmar la dirección (o desactiva Confirm Email en Supabase Auth para pruebas inmediatas) y luego inicia sesión.'
        );
        setTab('login');
        return;
      }

      const { error: rpcErr } = await client.rpc('bootstrap_new_organization', {
        p_org_name: orgName.trim(),
        p_org_rfc: rfcCheck.normalized,
        p_org_address: orgAddress.trim(),
        p_display_name: displayName.trim()
      });
      if (rpcErr) throw new Error(`Error creando organización (¿ejecutaste supabase/schema.sql?): ${rpcErr.message}`);

      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error durante el registro.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100 lg:flex-row">
      {/* Columna izquierda: Propuesta de valor + Acceso Demo */}
      <div className="flex flex-1 flex-col justify-between border-b border-slate-800 p-8 lg:border-b-0 lg:border-r lg:p-14">
        <div>
          <div className="inline-flex items-center gap-2.5 rounded-xl bg-sky-500/10 px-3.5 py-2 ring-1 ring-sky-400/30">
            <ShieldCheck className="h-5 w-5 text-sky-400" />
            <span className="text-xs font-extrabold tracking-wider text-sky-300">TRISKEL ERP • v2.0</span>
          </div>
          <h1 className="mt-6 text-3xl font-black tracking-tight text-white sm:text-4xl">
            Gestión Comercial e Inventarios con Ciberseguridad Integrada.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-400">
            Diseñado para comercializadoras, distribuidoras y almacenes PyME en México. Controla inventarios, crédito de clientes y pagos a proveedores bajo aislamiento PostgreSQL Row-Level Security.
          </p>

          <div className="mt-8 space-y-3 text-sm text-slate-300">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span><b>Validación fiscal y bancaria MX:</b> RFC SAT y dígito verificador módulo 10 en CLABE de 18 dígitos (ABM/Banxico).</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span><b>Anti-fraude en pagos SPEI:</b> flujo <i>Maker-Checker</i> que retiene cambios de CLABE de proveedores hasta aprobación.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span><b>Control duro de crédito:</b> bloqueo automático de ventas ante cartera vencida o exceso de línea de crédito.</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span><b>Bitácora inmutable:</b> trigger en PostgreSQL que impide alterar o eliminar eventos de auditoría.</span>
            </div>
          </div>
        </div>

        <div className="mt-10 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-5">
          <div className="text-xs font-bold uppercase tracking-wider text-sky-300">¿Evaluando la plataforma?</div>
          <p className="mt-1 text-xs text-slate-300">
            Explora todos los módulos al instante con datos precargados de una distribuidora industrial (incluye simulador en vivo de 4 roles RBAC).
          </p>
          <button
            type="button"
            onClick={onEnterDemo}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-extrabold text-slate-950 transition hover:bg-sky-400 sm:w-auto"
          >
            <Play className="h-4 w-4 fill-current" /> Entrar al Demo Interactivo (Sin Registro)
          </button>
        </div>
      </div>

      {/* Columna derecha: Login / Onboarding Supabase */}
      <div className="flex flex-1 items-center justify-center p-6 lg:p-14">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-7 shadow-2xl">
          <div className="mb-6 flex rounded-xl bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => { setTab('login'); setError(null); }}
              className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                tab === 'login' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Lock className="mr-1.5 inline h-3.5 w-3.5" />
              Iniciar Sesión
            </button>
            <button
              type="button"
              onClick={() => { setTab('register'); setError(null); }}
              className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
                tab === 'register' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Building2 className="mr-1.5 inline h-3.5 w-3.5" />
              Registrar PyME
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
              {info}
            </div>
          )}

          {tab === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">Correo corporativo</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="direccion@tuempresa.mx"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">Contraseña</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-white py-2.5 text-sm font-extrabold text-slate-950 hover:bg-slate-100 disabled:opacity-50"
              >
                {loading ? 'Autenticando...' : 'Acceder a mi Empresa'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterOrg} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">Razón Social / Empresa *</label>
                <input
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="Comercializadora del Norte S.A. de C.V."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-300">RFC Empresa *</label>
                  <input
                    required
                    value={orgRfc}
                    onChange={(e) => setOrgRfc(e.target.value.toUpperCase())}
                    placeholder="CNO210510AB1"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs uppercase text-white outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-300">Tu Nombre *</label>
                  <input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Admin Principal"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-sky-500"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">Dirección Fiscal</label>
                <input
                  value={orgAddress}
                  onChange={(e) => setOrgAddress(e.target.value)}
                  placeholder="Parque Industrial, Ciudad, Estado"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">Correo Administrador *</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-300">Contraseña (mín. 6 caracteres) *</label>
                <input
                  type="password"
                  minLength={6}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white outline-none focus:border-sky-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {loading ? 'Inicializando Organización...' : 'Crear Organización con RLS'}
              </button>
            </form>
          )}

          {/* Configuración de instancia Supabase */}
          <div className="mt-5 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => setShowDbSetup((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-semibold text-slate-400 hover:text-slate-200"
            >
              <span className="flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-sky-400" />
                Conexión a instancia Supabase PostgreSQL
              </span>
              <span>{showDbSetup ? 'Ocultar' : 'Configurar'}</span>
            </button>
            {showDbSetup && (
              <div className="mt-3 space-y-2">
                <input
                  type="url"
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="https://tu-proyecto.supabase.co"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
                />
                <input
                  type="password"
                  value={sbKey}
                  onChange={(e) => setSbKey(e.target.value)}
                  placeholder="Supabase Anon Key (eyJhbGci...)"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
                />
                <p className="text-[11px] text-slate-500">
                  Ejecuta primero <code>supabase/schema.sql</code> en el SQL Editor de tu proyecto Supabase.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
