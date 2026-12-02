export type NavSection =
  | 'dashboard'
  | 'users'
  | 'privileges'
  | 'roles'
  | 'resources'
  | 'variables'
  | 'sql-editor'
  | 'utilities'
  | 'about';

export interface ConnectionStatus {
  connected: boolean;
  configured: boolean;
  host: string;
  port: number;
  user: string;
  database: string;
  serverVersion: string | null;
  error: string | null;
  errorCode: string | null;
}

export interface DatabaseSizeInfo {
  name: string;
  sizeMb: number;
  tableCount: number;
}

export interface OverviewMetrics {
  version: string;
  versionComment: string;
  uptimeSeconds: number;
  threadsConnected: number;
  threadsRunning: number;
  maxConnections: number;
  questions: number;
  queries: number;
  bufferPoolSizeBytes: number;
  bufferPagesData: number;
  bufferPagesTotal: number;
  userCount: number;
  databaseCount: number;
  charset: string;
}

export type AuthPlugin =
  | 'caching_sha2_password'
  | 'mysql_native_password'
  | 'sha256_password';

export type AccountStatus = 'active' | 'locked';

export type PasswordExpiry = 'default' | 'never' | 'immediate' | '90days';

export interface ResourceLimits {
  maxQueriesPerHour: number;
  maxUpdatesPerHour: number;
  maxConnectionsPerHour: number;
  maxUserConnections: number;
}

export interface MysqlUser {
  username: string;
  host: string;
  plugin: AuthPlugin | string;
  status: AccountStatus;
  passwordExpired: boolean;
  passwordExpiryPolicy?: PasswordExpiry;
  roles: string[];
  limits: ResourceLimits;
}

export interface MysqlRole {
  name: string;
  host: string;
  description: string;
  privileges: string[];
  members: string[];
}

export type PrivilegeLevel = 'GLOBAL' | 'DATABASE' | 'TABLE' | 'COLUMN' | 'ROUTINE';

export interface SystemVariable {
  name: string;
  value: string;
  scope: 'GLOBAL' | 'SESSION' | 'BOTH';
  category: string;
  description: string;
  unit?: string;
}

export interface ActivityEvent {
  id: string;
  type: 'user' | 'privilege' | 'role' | 'variable' | 'connection' | 'sql';
  title: string;
  detail: string;
  actor: string;
  timestamp: string;
  source: 'live' | 'session';
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  severity: 'info' | 'warning' | 'error' | 'success';
}

export interface QueryHistoryItem {
  id: string;
  sql: string;
  executedAt: string;
  durationMs: number | null;
  status: 'success' | 'error';
  message: string;
}

export interface SqlExecutionResult {
  success: boolean;
  type?: 'resultset' | 'mutation';
  columns?: string[];
  rows?: Record<string, unknown>[];
  rowCount?: number;
  affectedRows?: number;
  insertId?: number;
  info?: string;
  durationMs?: number;
  error?: string;
  code?: string;
  errno?: number;
}

export interface CliUtility {
  id: string;
  command: string;
  subtitle: string;
  purpose: string;
  description: string;
  examples: Array<{
    cmd: string;
    label: string;
  }>;
  parameters: Array<{
    flag: string;
    meaning: string;
  }>;
  practicalCase: string;
}
