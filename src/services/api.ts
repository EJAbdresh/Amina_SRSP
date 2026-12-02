import type { ConnectionStatus, SqlExecutionResult } from '../types/mysql';

async function requestJson<T>(url: string, options?: RequestInit): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = (await res.json()) as T;
  return { ok: res.ok, status: res.status, data };
}

export const mysqlApi = {
  getConnectionStatus: () => requestJson<ConnectionStatus>('/api/connection/status'),
  testConnection: (payload: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
  }) =>
    requestJson<{ success: boolean; serverVersion?: string; currentUser?: string; message?: string; error?: string; code?: string }>(
      '/api/connection/test',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  configureConnection: (payload: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
  }) =>
    requestJson<ConnectionStatus & { success: boolean; message?: string }>('/api/connection/configure', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  disconnect: () => requestJson<ConnectionStatus & { success: boolean }>('/api/connection/disconnect', { method: 'POST' }),
  getOverview: () => requestJson<Record<string, unknown>>('/api/mysql/overview'),
  getDatabases: (database?: string) =>
    requestJson<{ databases: string[]; tables: string[]; error?: string }>(
      database ? `/api/mysql/databases?database=${encodeURIComponent(database)}` : '/api/mysql/databases'
    ),
  getUsers: () => requestJson<{ users?: unknown[]; error?: string }>('/api/mysql/users'),
  createUser: (payload: Record<string, unknown>) =>
    requestJson<{ success?: boolean; message?: string; error?: string }>('/api/mysql/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateUser: (payload: Record<string, unknown>) =>
    requestJson<{ success?: boolean; message?: string; error?: string }>('/api/mysql/users', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteUser: (payload: { username: string; host: string }) =>
    requestJson<{ success?: boolean; message?: string; error?: string }>('/api/mysql/users', {
      method: 'DELETE',
      body: JSON.stringify(payload),
    }),
  getGrants: (username: string, host: string) =>
    requestJson<{ grants?: string[]; error?: string }>(
      `/api/mysql/grants?username=${encodeURIComponent(username)}&host=${encodeURIComponent(host)}`
    ),
  applyGrant: (payload: Record<string, unknown>) =>
    requestJson<{ success?: boolean; sql?: string; message?: string; error?: string }>('/api/mysql/grants', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRoles: () => requestJson<{ roles?: unknown[]; error?: string }>('/api/mysql/roles'),
  manageRole: (payload: Record<string, unknown>) =>
    requestJson<{ success?: boolean; message?: string; error?: string }>('/api/mysql/roles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateLimits: (payload: Record<string, unknown>) =>
    requestJson<{ success?: boolean; message?: string; error?: string }>('/api/mysql/limits', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getVariables: (scope: 'GLOBAL' | 'SESSION') =>
    requestJson<{ variables?: Array<{ name: string; value: string; scope: 'GLOBAL' | 'SESSION' }>; error?: string }>(
      `/api/mysql/variables?scope=${scope}`
    ),
  executeQuery: (sql: string) =>
    requestJson<SqlExecutionResult>('/api/mysql/query', {
      method: 'POST',
      body: JSON.stringify({ sql }),
    }),
};
