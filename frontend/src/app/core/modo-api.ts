import { InjectionToken } from '@angular/core';
export const MODO_API = new InjectionToken<boolean>('Modo API', { providedIn: 'root', factory: () => false });
export function modoApiInicial(): boolean {
  try { return sessionStorage.getItem('pqn-modo-demo') !== '1'; } catch { return true; }
}
