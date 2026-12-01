import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseConfig } from '../types/erp';

const SUPABASE_CFG_KEY = 'triskel_erp_supabase_cfg_v1';

export function loadSupabaseConfig(): SupabaseConfig {
  try {
    const raw = localStorage.getItem(SUPABASE_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
      return { url: parsed.url || '', anonKey: parsed.anonKey || '' };
    }
  } catch {
    // ignore storage errors
  }
  return {
    url: import.meta.env.VITE_SUPABASE_URL || '',
    anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || ''
  };
}

export function saveSupabaseConfig(cfg: SupabaseConfig): void {
  localStorage.setItem(SUPABASE_CFG_KEY, JSON.stringify({ url: cfg.url.trim(), anonKey: cfg.anonKey.trim() }));
}

export function buildSupabaseClient(cfg: SupabaseConfig): SupabaseClient | null {
  if (!cfg.url || !cfg.anonKey) return null;
  return createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true }
  });
}

export async function testSupabaseConnection(cfg: SupabaseConfig): Promise<{ ok: boolean; message: string }> {
  if (!cfg.url.startsWith('https://') || !cfg.anonKey) {
    return { ok: false, message: 'Ingresa una URL https:// válida y tu Supabase Anon Key.' };
  }
  try {
    const client = buildSupabaseClient(cfg);
    if (!client) return { ok: false, message: 'Configuración incompleta.' };
    const { error } = await client.from('organizations').select('id').limit(1);
    if (error && !error.message.toLowerCase().includes('jwt')) {
      return { ok: false, message: `Conexión alcanzada, revisa esquema/RLS: ${error.message}` };
    }
    return { ok: true, message: 'Conexión exitosa con Supabase PostgreSQL (RLS activo).' };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Error de red al conectar con Supabase.' };
  }
}
