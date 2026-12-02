import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import type { Pool, RowDataPacket, ResultSetHeader, FieldPacket } from 'mysql2/promise';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ConnectionSettings {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

interface ActiveConnectionState {
  config: ConnectionSettings | null;
  pool: Pool | null;
  lastError: string | null;
  lastErrorCode: string | null;
  serverVersion: string | null;
}

const state: ActiveConnectionState = {
  config: null,
  pool: null,
  lastError: null,
  lastErrorCode: null,
  serverVersion: null,
};

const ALLOWED_PLUGINS = new Set([
  'caching_sha2_password',
  'mysql_native_password',
  'sha256_password',
]);

const ALLOWED_PRIVILEGES = new Set([
  'ALL PRIVILEGES',
  'SELECT',
  'INSERT',
  'UPDATE',
  'DELETE',
  'CREATE',
  'DROP',
  'ALTER',
  'INDEX',
  'EXECUTE',
  'CREATE USER',
  'GRANT OPTION',
  'REFERENCES',
  'SHOW DATABASES',
  'CREATE VIEW',
  'SHOW VIEW',
  'CREATE ROUTINE',
  'ALTER ROUTINE',
  'TRIGGER',
  'EVENT',
  'LOCK TABLES',
  'RELOAD',
  'PROCESS',
]);

const IDENTIFIER_REGEX = /^[a-zA-Z0-9_.$*-]{1,64}$/;
const ACCOUNT_PART_REGEX = /^[a-zA-Z0-9_.%*-]{1,255}$/;

function validateIdentifier(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || !IDENTIFIER_REGEX.test(trimmed)) return null;
  return trimmed;
}

function validateAccountPart(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || !ACCOUNT_PART_REGEX.test(trimmed)) return null;
  return trimmed;
}

function translateMysqlError(err: unknown): { message: string; code: string; errno?: number } {
  const error = err as { code?: string; errno?: number; sqlMessage?: string; message?: string };
  const code = error?.code ?? 'MYSQL_ERROR';
  const errno = error?.errno;
  const raw = error?.sqlMessage || error?.message || 'Белгісіз MySQL қатесі';

  if (code === 'ECONNREFUSED') {
    return {
      code,
      errno,
      message: 'MySQL серверіне қосылу мүмкін болмады (ECONNREFUSED). Сервер іске қосылмаған немесе порт жабық.',
    };
  }
  if (code === 'ETIMEDOUT' || code === 'ENOTFOUND') {
    return {
      code,
      errno,
      message: `Хост табылмады немесе қосылу уақыты асып кетті (${code}). Желі мен хост атауын тексеріңіз.`,
    };
  }
  if (code === 'ER_ACCESS_DENIED_ERROR' || errno === 1045) {
    return {
      code: 'ER_ACCESS_DENIED_ERROR',
      errno: 1045,
      message: 'Қол жеткізуге тыйым салынды (1045): Пайдаланушы аты немесе құпиясөз қате.',
    };
  }
  if (code === 'ER_BAD_DB_ERROR' || errno === 1049) {
    return {
      code: 'ER_BAD_DB_ERROR',
      errno: 1049,
      message: 'Көрсетілген дерекқор серверде табылмады (1049).',
    };
  }
  return { code, errno, message: raw };
}

async function closeActivePool(): Promise<void> {
  if (state.pool) {
    try {
      await state.pool.end();
    } catch {
      // Ignore cleanup errors
    }
    state.pool = null;
  }
  state.serverVersion = null;
}

async function initPoolFromConfig(cfg: ConnectionSettings): Promise<{ connected: boolean; version?: string; error?: string; code?: string }> {
  await closeActivePool();
  state.config = cfg;

  const pool = mysql.createPool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database || undefined,
    waitForConnections: true,
    connectionLimit: 5,
    connectTimeout: 4000,
    multipleStatements: false,
  });

  try {
    const conn = await pool.getConnection();
    const [rows] = await conn.query<RowDataPacket[]>('SELECT VERSION() AS version');
    conn.release();
    const version = String(rows?.[0]?.version ?? 'MySQL');
    state.pool = pool;
    state.serverVersion = version;
    state.lastError = null;
    state.lastErrorCode = null;
    return { connected: true, version };
  } catch (err) {
    try {
      await pool.end();
    } catch {
      // Ignore
    }
    const translated = translateMysqlError(err);
    state.pool = null;
    state.serverVersion = null;
    state.lastError = translated.message;
    state.lastErrorCode = translated.code;
    return { connected: false, error: translated.message, code: translated.code };
  }
}

function initFromEnv(): void {
  const host = process.env.MYSQL_HOST?.trim();
  const user = process.env.MYSQL_USER?.trim();
  if (!host || !user) {
    state.lastError = 'Сервер ортасының айнымалыларында MySQL қосылым параметрлері орнатылмаған.';
    state.lastErrorCode = 'NOT_CONFIGURED';
    return;
  }
  const port = Number(process.env.MYSQL_PORT || 3306);
  const password = process.env.MYSQL_PASSWORD ?? '';
  const database = process.env.MYSQL_DATABASE?.trim() ?? '';
  void initPoolFromConfig({
    host,
    port: Number.isFinite(port) && port > 0 ? port : 3306,
    user,
    password,
    database,
  });
}

function parseConnectionBody(body: unknown): { valid: true; data: ConnectionSettings } | { valid: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Сұрау денесі жарамсыз.' };
  }
  const record = body as Record<string, unknown>;
  const host = typeof record.host === 'string' ? record.host.trim() : '';
  const user = typeof record.user === 'string' ? record.user.trim() : '';
  const password = typeof record.password === 'string' ? record.password : '';
  const database = typeof record.database === 'string' ? record.database.trim() : '';
  const rawPort = Number(record.port ?? 3306);

  if (!host || host.length > 255) {
    return { valid: false, error: 'Хост мекенжайы дұрыс көрсетілмеген.' };
  }
  if (!Number.isInteger(rawPort) || rawPort < 1 || rawPort > 65535) {
    return { valid: false, error: 'Порт нөмірі 1 мен 65535 аралығында болуы тиіс.' };
  }
  if (!user || user.length > 64) {
    return { valid: false, error: 'Пайдаланушы аты міндетті.' };
  }
  if (database && !IDENTIFIER_REGEX.test(database)) {
    return { valid: false, error: 'Дерекқор атауында рұқсат етілмеген таңбалар бар.' };
  }

  return {
    valid: true,
    data: {
      host,
      port: rawPort,
      user,
      password,
      database,
    },
  };
}

function getSafeConnectionResponse(connected: boolean) {
  return {
    connected,
    configured: Boolean(state.config),
    host: state.config?.host ?? '',
    port: state.config?.port ?? 3306,
    user: state.config?.user ?? '',
    database: state.config?.database ?? '',
    serverVersion: state.serverVersion,
    error: connected ? null : state.lastError,
    errorCode: connected ? null : state.lastErrorCode,
  };
}

function requirePool(res: Response): Pool | null {
  if (!state.pool) {
    res.status(503).json({
      connected: false,
      code: state.lastErrorCode ?? 'NOT_CONNECTED',
      error: state.lastError ?? 'MySQL серверіне белсенді қосылым жоқ. Алдымен қосылым параметрлерін баптаңыз.',
    });
    return null;
  }
  return state.pool;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

// Connection management routes
app.get('/api/connection/status', async (_req: Request, res: Response) => {
  if (!state.pool) {
    res.json(getSafeConnectionResponse(false));
    return;
  }
  try {
    const conn = await state.pool.getConnection();
    const [rows] = await conn.query<RowDataPacket[]>('SELECT VERSION() AS version');
    conn.release();
    state.serverVersion = String(rows?.[0]?.version ?? state.serverVersion ?? 'MySQL');
    state.lastError = null;
    state.lastErrorCode = null;
    res.json(getSafeConnectionResponse(true));
  } catch (err) {
    const translated = translateMysqlError(err);
    state.lastError = translated.message;
    state.lastErrorCode = translated.code;
    res.json(getSafeConnectionResponse(false));
  }
});

app.post('/api/connection/test', async (req: Request, res: Response) => {
  const parsed = parseConnectionBody(req.body);
  if (!parsed.valid) {
    res.status(400).json({ success: false, error: parsed.error, code: 'INVALID_INPUT' });
    return;
  }
  const cfg = parsed.data;
  let conn: mysql.Connection | null = null;
  try {
    conn = await mysql.createConnection({
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      password: cfg.password,
      database: cfg.database || undefined,
      connectTimeout: 4000,
    });
    const [rows] = await conn.query<RowDataPacket[]>('SELECT VERSION() AS version, CURRENT_USER() AS currentUser');
    res.json({
      success: true,
      serverVersion: String(rows?.[0]?.version ?? 'MySQL'),
      currentUser: String(rows?.[0]?.currentUser ?? cfg.user),
      message: 'MySQL серверіне қосылу сәтті тексерілді.',
    });
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(400).json({
      success: false,
      error: translated.message,
      code: translated.code,
      errno: translated.errno,
    });
  } finally {
    if (conn) {
      try {
        await conn.end();
      } catch {
        // Ignore
      }
    }
  }
});

app.post('/api/connection/configure', async (req: Request, res: Response) => {
  const parsed = parseConnectionBody(req.body);
  if (!parsed.valid) {
    res.status(400).json({ success: false, error: parsed.error, code: 'INVALID_INPUT' });
    return;
  }
  const result = await initPoolFromConfig(parsed.data);
  if (result.connected) {
    res.json({
      success: true,
      ...getSafeConnectionResponse(true),
      message: 'Қосылым сәтті орнатылды және сақталды.',
    });
  } else {
    res.status(400).json({
      success: false,
      ...getSafeConnectionResponse(false),
    });
  }
});

app.post('/api/connection/disconnect', async (_req: Request, res: Response) => {
  await closeActivePool();
  state.lastError = 'Әкімші қосылымды үзді.';
  state.lastErrorCode = 'DISCONNECTED';
  res.json({ success: true, ...getSafeConnectionResponse(false) });
});

// Overview & Telemetry
app.get('/api/mysql/overview', async (_req: Request, res: Response) => {
  const pool = state.pool;
  if (!pool) {
    res.json(getSafeConnectionResponse(false));
    return;
  }

  try {
    const [statusRows] = await pool.query<RowDataPacket[]>(
      "SHOW GLOBAL STATUS WHERE Variable_name IN ('Uptime','Threads_connected','Threads_running','Questions','Queries','Bytes_received','Bytes_sent','Innodb_buffer_pool_pages_data','Innodb_buffer_pool_pages_total')"
    );
    const [varRows] = await pool.query<RowDataPacket[]>(
      "SHOW GLOBAL VARIABLES WHERE Variable_name IN ('version','version_comment','max_connections','innodb_buffer_pool_size','port','character_set_server')"
    );
    const [dbRows] = await pool.query<RowDataPacket[]>('SHOW DATABASES');
    const [sizeRows] = await pool.query<RowDataPacket[]>(
      'SELECT table_schema AS dbName, ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS sizeMb, COUNT(*) AS tableCount FROM information_schema.TABLES GROUP BY table_schema ORDER BY sizeMb DESC'
    );

    let userCount = 0;
    try {
      const [uRows] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM mysql.user');
      userCount = Number(uRows?.[0]?.cnt ?? 0);
    } catch {
      userCount = 0;
    }

    const statusMap: Record<string, string> = {};
    for (const r of statusRows) {
      statusMap[String(r.Variable_name)] = String(r.Value);
    }
    const varMap: Record<string, string> = {};
    for (const r of varRows) {
      varMap[String(r.Variable_name)] = String(r.Value);
    }

    res.json({
      ...getSafeConnectionResponse(true),
      metrics: {
        version: varMap.version ?? state.serverVersion ?? 'MySQL',
        versionComment: varMap.version_comment ?? '',
        uptimeSeconds: Number(statusMap.Uptime ?? 0),
        threadsConnected: Number(statusMap.Threads_connected ?? 0),
        threadsRunning: Number(statusMap.Threads_running ?? 0),
        maxConnections: Number(varMap.max_connections ?? 151),
        questions: Number(statusMap.Questions ?? 0),
        queries: Number(statusMap.Queries ?? 0),
        bufferPoolSizeBytes: Number(varMap.innodb_buffer_pool_size ?? 0),
        bufferPagesData: Number(statusMap.Innodb_buffer_pool_pages_data ?? 0),
        bufferPagesTotal: Number(statusMap.Innodb_buffer_pool_pages_total ?? 1),
        userCount,
        databaseCount: dbRows.length,
        charset: varMap.character_set_server ?? 'utf8mb4',
      },
      databases: sizeRows.map((row) => ({
        name: String(row.dbName),
        sizeMb: Number(row.sizeMb ?? 0),
        tableCount: Number(row.tableCount ?? 0),
      })),
    });
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(500).json({ connected: false, error: translated.message, code: translated.code });
  }
});

// Databases & Tables list
app.get('/api/mysql/databases', async (req: Request, res: Response) => {
  const pool = requirePool(res);
  if (!pool) return;

  const dbFilter = req.query.database ? validateIdentifier(req.query.database) : null;
  try {
    const [dbRows] = await pool.query<RowDataPacket[]>('SHOW DATABASES');
    const databases = dbRows.map((r) => String(Object.values(r)[0]));
    let tables: string[] = [];
    if (dbFilter) {
      const [tblRows] = await pool.query<RowDataPacket[]>(`SHOW TABLES FROM ${mysql.escapeId(dbFilter)}`);
      tables = tblRows.map((r) => String(Object.values(r)[0]));
    }
    res.json({ databases, tables });
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(400).json({ error: translated.message, code: translated.code });
  }
});

// Users CRUD
app.get('/api/mysql/users', async (_req: Request, res: Response) => {
  const pool = requirePool(res);
  if (!pool) return;

  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT User AS username, Host AS host, plugin, account_locked AS accountLocked, password_expired AS passwordExpired,
       max_questions AS maxQueriesPerHour, max_updates AS maxUpdatesPerHour, max_connections AS maxConnectionsPerHour, max_user_connections AS maxUserConnections
       FROM mysql.user WHERE User != '' ORDER BY User ASC`
    );

    let roleEdges: Array<{ fromUser: string; toUser: string; toHost: string }> = [];
    try {
      const [edgeRows] = await pool.query<RowDataPacket[]>(
        'SELECT FROM_USER AS fromUser, TO_USER AS toUser, TO_HOST AS toHost FROM mysql.role_edges'
      );
      roleEdges = edgeRows.map((e) => ({
        fromUser: String(e.fromUser),
        toUser: String(e.toUser),
        toHost: String(e.toHost),
      }));
    } catch {
      roleEdges = [];
    }

    const users = rows.map((row) => {
      const username = String(row.username);
      const host = String(row.host);
      const assignedRoles = roleEdges
        .filter((e) => e.toUser === username && e.toHost === host)
        .map((e) => e.fromUser);
      return {
        username,
        host,
        plugin: String(row.plugin ?? 'caching_sha2_password'),
        status: row.accountLocked === 'Y' ? 'locked' : 'active',
        passwordExpired: row.passwordExpired === 'Y',
        roles: assignedRoles,
        limits: {
          maxQueriesPerHour: Number(row.maxQueriesPerHour ?? 0),
          maxUpdatesPerHour: Number(row.maxUpdatesPerHour ?? 0),
          maxConnectionsPerHour: Number(row.maxConnectionsPerHour ?? 0),
          maxUserConnections: Number(row.maxUserConnections ?? 0),
        },
      };
    });

    res.json({ users });
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(400).json({ error: translated.message, code: translated.code });
  }
});

app.post('/api/mysql/users', async (req: Request, res: Response) => {
  const pool = requirePool(res);
  if (!pool) return;

  const body = req.body as Record<string, unknown>;
  const username = validateAccountPart(body.username);
  const host = validateAccountPart(body.host || 'localhost');
  const password = typeof body.password === 'string' ? body.password : '';
  const plugin = typeof body.plugin === 'string' && ALLOWED_PLUGINS.has(body.plugin) ? body.plugin : 'caching_sha2_password';
  const locked = body.status === 'locked';
  const passwordExpire = body.passwordExpire === 'immediate' ? 'PASSWORD EXPIRE' : body.passwordExpire === '90days' ? 'PASSWORD EXPIRE INTERVAL 90 DAY' : 'PASSWORD EXPIRE DEFAULT';

  if (!username || !host) {
    res.status(400).json({ error: 'Пайдаланушы аты немесе хост форматы жарамсыз.', code: 'INVALID_INPUT' });
    return;
  }

  try {
    const sql = `CREATE USER ${mysql.escape(username)}@${mysql.escape(host)} IDENTIFIED WITH ${plugin} BY ${mysql.escape(password)} ${passwordExpire} ${locked ? 'ACCOUNT LOCK' : 'ACCOUNT UNLOCK'}`;
    await pool.query(sql);
    res.json({ success: true, message: `'${username}'@'${host}' пайдаланушысы сәтті құрылды.` });
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(400).json({ error: translated.message, code: translated.code });
  }
});

app.put('/api/mysql/users', async (req: Request, res: Response) => {
  const pool = requirePool(res);
  if (!pool) return;

  const body = req.body as Record<string, unknown>;
  const originalUsername = validateAccountPart(body.originalUsername ?? body.username);
  const originalHost = validateAccountPart(body.originalHost ?? body.host);
  const username = validateAccountPart(body.username);
  const host = validateAccountPart(body.host);
  const password = typeof body.password === 'string' ? body.password : '';
  const plugin = typeof body.plugin === 'string' && ALLOWED_PLUGINS.has(body.plugin) ? body.plugin : null;
  const locked = body.status === 'locked';

  if (!originalUsername || !originalHost || !username || !host) {
    res.status(400).json({ error: 'Пайдаланушы деректері жарамсыз.', code: 'INVALID_INPUT' });
    return;
  }

  try {
    if (originalUsername !== username || originalHost !== host) {
      await pool.query(
        `RENAME USER ${mysql.escape(originalUsername)}@${mysql.escape(originalHost)} TO ${mysql.escape(username)}@${mysql.escape(host)}`
      );
    }

    const alterParts: string[] = [];
    if (password.length > 0 && plugin) {
      alterParts.push(`IDENTIFIED WITH ${plugin} BY ${mysql.escape(password)}`);
    } else if (password.length > 0) {
      alterParts.push(`IDENTIFIED BY ${mysql.escape(password)}`);
    }
    if (body.passwordExpire === 'immediate') alterParts.push('PASSWORD EXPIRE');
    else if (body.passwordExpire === 'never') alterParts.push('PASSWORD EXPIRE NEVER');
    else if (body.passwordExpire === '90days') alterParts.push('PASSWORD EXPIRE INTERVAL 90 DAY');
    alterParts.push(locked ? 'ACCOUNT LOCK' : 'ACCOUNT UNLOCK');

    await pool.query(`ALTER USER ${mysql.escape(username)}@${mysql.escape(host)} ${alterParts.join(' ')}`);
    res.json({ success: true, message: `'${username}'@'${host}' пайдаланушысы жаңартылды.` });
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(400).json({ error: translated.message, code: translated.code });
  }
});

app.delete('/api/mysql/users', async (req: Request, res: Response) => {
  const pool = requirePool(res);
  if (!pool) return;

  const body = req.body as Record<string, unknown>;
  const username = validateAccountPart(body.username);
  const host = validateAccountPart(body.host);
  if (!username || !host) {
    res.status(400).json({ error: 'Пайдаланушы аты немесе хост жарамсыз.', code: 'INVALID_INPUT' });
    return;
  }

  try {
    await pool.query(`DROP USER ${mysql.escape(username)}@${mysql.escape(host)}`);
    res.json({ success: true, message: `'${username}'@'${host}' пайдаланушысы жойылды.` });
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(400).json({ error: translated.message, code: translated.code });
  }
});

// Privileges
app.get('/api/mysql/grants', async (req: Request, res: Response) => {
  const pool = requirePool(res);
  if (!pool) return;

  const username = validateAccountPart(req.query.username);
  const host = validateAccountPart(req.query.host || '%');
  if (!username || !host) {
    res.status(400).json({ error: 'Пайдаланушы аты көрсетілмеген.', code: 'INVALID_INPUT' });
    return;
  }

  try {
    const [rows] = await pool.query<RowDataPacket[]>(`SHOW GRANTS FOR ${mysql.escape(username)}@${mysql.escape(host)}`);
    const grants = rows.map((r) => String(Object.values(r)[0]));
    res.json({ grants });
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(400).json({ error: translated.message, code: translated.code });
  }
});

app.post('/api/mysql/grants', async (req: Request, res: Response) => {
  const pool = requirePool(res);
  if (!pool) return;

  const body = req.body as Record<string, unknown>;
  const action = body.action === 'REVOKE' ? 'REVOKE' : 'GRANT';
  const username = validateAccountPart(body.username);
  const host = validateAccountPart(body.host);
  const level = typeof body.level === 'string' ? body.level : 'DATABASE';
  const db = validateIdentifier(body.database);
  const table = validateIdentifier(body.table);
  const column = validateIdentifier(body.column);
  const routine = validateIdentifier(body.routine);
  const rawPrivs = Array.isArray(body.privileges) ? body.privileges : [];
  const withGrantOption = Boolean(body.withGrantOption);

  const validPrivs = rawPrivs.filter((p): p is string => typeof p === 'string' && ALLOWED_PRIVILEGES.has(p));
  if (!username || !host || validPrivs.length === 0) {
    res.status(400).json({ error: 'Құқықтар немесе пайдаланушы параметрлері толық емес.', code: 'INVALID_INPUT' });
    return;
  }

  let privList = validPrivs.filter((p) => p !== 'GRANT OPTION');
  if (privList.length === 0 && validPrivs.includes('GRANT OPTION')) {
    privList = ['GRANT OPTION'];
  }

  let targetClause = '*.*';
  let privClause = privList.join(', ');

  if (level === 'DATABASE') {
    if (!db) {
      res.status(400).json({ error: 'Дерекқор атауы көрсетілмеген.', code: 'INVALID_INPUT' });
      return;
    }
    targetClause = `${mysql.escapeId(db)}.*`;
  } else if (level === 'TABLE') {
    if (!db || !table) {
      res.status(400).json({ error: 'Дерекқор және кесте атауы көрсетілмеген.', code: 'INVALID_INPUT' });
      return;
    }
    targetClause = `${mysql.escapeId(db)}.${mysql.escapeId(table)}`;
  } else if (level === 'COLUMN') {
    if (!db || !table || !column) {
      res.status(400).json({ error: 'Баған деңгейі үшін дерекқор, кесте және баған атауы қажет.', code: 'INVALID_INPUT' });
      return;
    }
    privClause = privList.map((p) => `${p} (${mysql.escapeId(column)})`).join(', ');
    targetClause = `${mysql.escapeId(db)}.${mysql.escapeId(table)}`;
  } else if (level === 'ROUTINE') {
    if (!db || !routine) {
      res.status(400).json({ error: 'Процедура деңгейі үшін дерекқор және процедура атауы қажет.', code: 'INVALID_INPUT' });
      return;
    }
    targetClause = `PROCEDURE ${mysql.escapeId(db)}.${mysql.escapeId(routine)}`;
  }

  try {
    const account = `${mysql.escape(username)}@${mysql.escape(host)}`;
    const sql =
      action === 'GRANT'
        ? `GRANT ${privClause} ON ${targetClause} TO ${account}${withGrantOption ? ' WITH GRANT OPTION' : ''}`
        : `REVOKE ${privClause} ON ${targetClause} FROM ${account}`;
    await pool.query(sql);
    res.json({ success: true, sql, message: action === 'GRANT' ? 'Қол жеткізу құқықтары тағайындалды.' : 'Қол жеткізу құқықтары қайтарып алынды.' });
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(400).json({ error: translated.message, code: translated.code });
  }
});

// Roles
app.get('/api/mysql/roles', async (_req: Request, res: Response) => {
  const pool = requirePool(res);
  if (!pool) return;

  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT User AS name, Host AS host FROM mysql.user WHERE account_locked = 'Y' AND authentication_string = '' ORDER BY User ASC"
    );
    let edges: Array<{ fromUser: string; toUser: string; toHost: string }> = [];
    try {
      const [edgeRows] = await pool.query<RowDataPacket[]>(
        'SELECT FROM_USER AS fromUser, TO_USER AS toUser, TO_HOST AS toHost FROM mysql.role_edges'
      );
      edges = edgeRows.map((e) => ({
        fromUser: String(e.fromUser),
        toUser: String(e.toUser),
        toHost: String(e.toHost),
      }));
    } catch {
      edges = [];
    }

    const roles = rows.map((r) => ({
      name: String(r.name),
      host: String(r.host),
      members: edges.filter((e) => e.fromUser === String(r.name)).map((e) => `${e.toUser}@${e.toHost}`),
    }));

    res.json({ roles });
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(400).json({ error: translated.message, code: translated.code });
  }
});

app.post('/api/mysql/roles', async (req: Request, res: Response) => {
  const pool = requirePool(res);
  if (!pool) return;

  const body = req.body as Record<string, unknown>;
  const operation = typeof body.operation === 'string' ? body.operation : '';
  const roleName = validateAccountPart(body.roleName);
  const username = body.username ? validateAccountPart(body.username) : null;
  const host = body.host ? validateAccountPart(body.host) : 'localhost';

  if (!roleName) {
    res.status(400).json({ error: 'Рөл атауы жарамсыз.', code: 'INVALID_INPUT' });
    return;
  }

  try {
    if (operation === 'CREATE') {
      await pool.query(`CREATE ROLE ${mysql.escape(roleName)}`);
      res.json({ success: true, message: `'${roleName}' рөлі құрылды.` });
    } else if (operation === 'DROP') {
      await pool.query(`DROP ROLE ${mysql.escape(roleName)}`);
      res.json({ success: true, message: `'${roleName}' рөлі жойылды.` });
    } else if (operation === 'ASSIGN' && username && host) {
      await pool.query(`GRANT ${mysql.escape(roleName)} TO ${mysql.escape(username)}@${mysql.escape(host)}`);
      await pool.query(`SET DEFAULT ROLE ${mysql.escape(roleName)} TO ${mysql.escape(username)}@${mysql.escape(host)}`);
      res.json({ success: true, message: `'${roleName}' рөлі '${username}'@'${host}' пайдаланушысына тағайындалды.` });
    } else if (operation === 'REVOKE' && username && host) {
      await pool.query(`REVOKE ${mysql.escape(roleName)} FROM ${mysql.escape(username)}@${mysql.escape(host)}`);
      res.json({ success: true, message: `'${roleName}' рөлі қайтарып алынды.` });
    } else {
      res.status(400).json({ error: 'Рөл операциясы немесе параметрлер жарамсыз.', code: 'INVALID_INPUT' });
    }
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(400).json({ error: translated.message, code: translated.code });
  }
});

// Resource Limits
app.put('/api/mysql/limits', async (req: Request, res: Response) => {
  const pool = requirePool(res);
  if (!pool) return;

  const body = req.body as Record<string, unknown>;
  const username = validateAccountPart(body.username);
  const host = validateAccountPart(body.host);
  const maxQueries = Number(body.maxQueriesPerHour ?? 0);
  const maxUpdates = Number(body.maxUpdatesPerHour ?? 0);
  const maxConnections = Number(body.maxConnectionsPerHour ?? 0);
  const maxUserConnections = Number(body.maxUserConnections ?? 0);

  const intsValid = [maxQueries, maxUpdates, maxConnections, maxUserConnections].every(
    (n) => Number.isInteger(n) && n >= 0 && n <= 10000000
  );

  if (!username || !host || !intsValid) {
    res.status(400).json({ error: 'Ресурс шектеу мәндері теріс емес бүтін сан болуы тиіс.', code: 'INVALID_INPUT' });
    return;
  }

  try {
    const sql = `ALTER USER ${mysql.escape(username)}@${mysql.escape(host)} WITH MAX_QUERIES_PER_HOUR ${maxQueries} MAX_UPDATES_PER_HOUR ${maxUpdates} MAX_CONNECTIONS_PER_HOUR ${maxConnections} MAX_USER_CONNECTIONS ${maxUserConnections}`;
    await pool.query(sql);
    res.json({ success: true, message: `'${username}'@'${host}' ресурс шектеулері жаңартылды.` });
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(400).json({ error: translated.message, code: translated.code });
  }
});

// System Variables
app.get('/api/mysql/variables', async (req: Request, res: Response) => {
  const pool = requirePool(res);
  if (!pool) return;

  const scope = req.query.scope === 'SESSION' ? 'SESSION' : 'GLOBAL';
  try {
    const [rows] = await pool.query<RowDataPacket[]>(`SHOW ${scope} VARIABLES`);
    const variables = rows.map((r) => ({
      name: String(r.Variable_name),
      value: String(r.Value ?? ''),
      scope,
    }));
    res.json({ variables });
  } catch (err) {
    const translated = translateMysqlError(err);
    res.status(400).json({ error: translated.message, code: translated.code });
  }
});

// SQL Editor Query Execution
app.post('/api/mysql/query', async (req: Request, res: Response) => {
  const pool = requirePool(res);
  if (!pool) return;

  const body = req.body as Record<string, unknown>;
  const sql = typeof body.sql === 'string' ? body.sql.trim() : '';
  if (!sql) {
    res.status(400).json({ error: 'SQL сұрауы бос болмауы тиіс.', code: 'EMPTY_QUERY' });
    return;
  }
  if (sql.length > 50000) {
    res.status(400).json({ error: 'SQL сұрауы тым ұзын.', code: 'QUERY_TOO_LARGE' });
    return;
  }

  const start = performance.now();
  try {
    const [rows, fields] = await pool.query<RowDataPacket[] | ResultSetHeader>(sql);
    const durationMs = Math.round((performance.now() - start) * 100) / 100;

    if (Array.isArray(rows)) {
      const columns = Array.isArray(fields)
        ? (fields as FieldPacket[]).map((f) => f.name)
        : rows.length > 0
          ? Object.keys(rows[0])
          : [];
      res.json({
        success: true,
        type: 'resultset',
        columns,
        rows: rows.slice(0, 500),
        rowCount: rows.length,
        durationMs,
      });
    } else {
      res.json({
        success: true,
        type: 'mutation',
        affectedRows: rows.affectedRows ?? 0,
        insertId: rows.insertId ?? 0,
        info: rows.info ?? '',
        durationMs,
      });
    }
  } catch (err) {
    const durationMs = Math.round((performance.now() - start) * 100) / 100;
    const translated = translateMysqlError(err);
    res.status(400).json({
      success: false,
      error: translated.message,
      code: translated.code,
      errno: translated.errno,
      durationMs,
    });
  }
});

async function startServer(): Promise<void> {
  initFromEnv();

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Құрастырылған файл табылмады.');
      }
    });
  }

  const port = process.env.PORT ? Number(process.env.PORT) : 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`MySQL AdminPro сервері http://0.0.0.0:${port} портында іске қосылды`);
  });
}

void startServer();
