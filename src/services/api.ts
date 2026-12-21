/**
 * Conversa com o servidor do Insight Agent (login + dados da empresa).
 *
 * Dois modos, sempre claros na interface:
 * - "servidor": o servidor respondeu em /api/saude → exige login e os
 *   dados ficam guardados nele, separados por empresa.
 * - "demo": sem servidor (ex.: demonstração pública no GitHub Pages) →
 *   dados fictícios guardados só neste navegador (localStorage).
 */
import type { AppData } from '../types';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
  isDemo: boolean;
}

export interface AuthCompany {
  id: number;
  name: string;
}

export interface AuthSession {
  user: AuthUser;
  company: AuthCompany;
}

export const DEMO_CREDENTIALS = { email: 'demo@insightagent.local', password: 'Demo@2026' };

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      'content-type': 'application/json',
      'x-insight-client': '1',
      ...(init.headers ?? {}),
    },
  });
  const body = (await res.json().catch(() => ({}))) as { erro?: string } & T;
  if (!res.ok) throw new Error(body.erro || `Erro ${res.status}. Tente de novo.`);
  return body;
}

/** O servidor está no ar neste mesmo endereço? (rápido, com prazo curto) */
export async function detectServer(): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch('/api/saude', { signal: ctrl.signal, credentials: 'same-origin' });
    clearTimeout(timer);
    if (!res.ok) return false;
    const body = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    return body?.ok === true;
  } catch {
    return false;
  }
}

export const api = {
  async me(): Promise<AuthSession | null> {
    try {
      return await request<AuthSession>('/api/auth/eu');
    } catch {
      return null;
    }
  },
  login(email: string, password: string) {
    return request<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  register(companyName: string, name: string, email: string, password: string) {
    return request<AuthSession>('/api/auth/cadastro', {
      method: 'POST',
      body: JSON.stringify({ companyName, name, email, password }),
    });
  },
  logout() {
    return request<{ ok: boolean }>('/api/auth/sair', { method: 'POST', body: '{}' });
  },
  async loadState(): Promise<AppData | null> {
    const { estado } = await request<{ estado: AppData | null }>('/api/estado');
    return estado;
  },
  saveState(estado: AppData) {
    return request<{ ok: boolean }>('/api/estado', {
      method: 'PUT',
      body: JSON.stringify({ estado }),
    });
  },
  async downloadExport(formato: 'json' | 'csv') {
    const res = await fetch(`/api/exportar?formato=${formato}`, { credentials: 'same-origin' });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { erro?: string };
      throw new Error(body.erro || 'Não consegui exportar agora.');
    }
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = formato === 'json' ? 'insight-agent-exportacao.json' : 'insight-agent-manifestacoes.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  },
  applyRetention(dias: number) {
    return request<{ ok: boolean; dias: number; apagadas: number }>('/api/privacidade/retencao', {
      method: 'POST',
      body: JSON.stringify({ dias }),
    });
  },
  deleteAccount(password: string) {
    return request<{ ok: boolean }>('/api/conta', {
      method: 'DELETE',
      body: JSON.stringify({ confirmacao: 'APAGAR', password }),
    });
  },
  audit() {
    return request<{ registros: Array<{ id: number; action: string; detail: string; created_at: string; user_email: string | null }> }>(
      '/api/auditoria',
    );
  },
};
