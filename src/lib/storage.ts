import type { ErpState } from '../types/erp';
import { createSeedState } from './seed';

const STATE_KEY = 'triskel_erp_state_v1';

export function loadErpState(): ErpState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ErpState;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.auditLogs)) {
        return parsed;
      }
    }
  } catch {
    // fallback to seed
  }
  const seed = createSeedState();
  saveErpState(seed);
  return seed;
}

export function saveErpState(state: ErpState): void {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

export function resetErpState(): ErpState {
  const seed = createSeedState();
  saveErpState(seed);
  return seed;
}
