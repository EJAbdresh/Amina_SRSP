import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, KeyRound, Layers, RefreshCw, Shield } from 'lucide-react';
import type { ConnectionStatus, MysqlUser, PrivilegeLevel } from '../types/mysql';
import {
  REFERENCE_DATABASES,
  REFERENCE_GRANTS_BY_USER,
  REFERENCE_TABLES_BY_DB,
} from '../data/mysqlReference';
import { mysqlApi } from '../services/api';
import { SqlPreviewBox } from '../components/SqlPreviewBox';
import { ConnectionNotice } from '../components/ConnectionNotice';

interface PrivilegesPageProps {
  connection: ConnectionStatus;
  users: MysqlUser[];
  onLogActivity: (type: 'privilege', title: string, detail: string) => void;
  onNotify: (title: string, message: string, severity: 'success' | 'error' | 'info' | 'warning') => void;
  onOpenConnectionSettings: () => void;
}

const PRIVILEGE_ITEMS = [
  { name: 'SELECT', desc: 'Кесте мен көріністерден дерек оқу' },
  { name: 'INSERT', desc: 'Кестелерге жаңа жолдар қосу' },
  { name: 'UPDATE', desc: 'Бар жазбаларды жаңарту' },
  { name: 'DELETE', desc: 'Жолдарды кестеден өшіру' },
  { name: 'CREATE', desc: 'Жаңа дерекқор мен кесте құру' },
  { name: 'DROP', desc: 'Дерекқор немесе кестені жою' },
  { name: 'ALTER', desc: 'Кесте құрылымын өзгерту' },
  { name: 'INDEX', desc: 'Индекстер құру және жою' },
  { name: 'EXECUTE', desc: 'Сақталған процедураларды орындау' },
  { name: 'CREATE USER', desc: 'Пайдаланушыларды құру/өзгерту' },
  { name: 'GRANT OPTION', desc: 'Өз құқықтарын өзгеге беру' },
];

const HIERARCHY_LEVELS: Array<{
  id: PrivilegeLevel;
  title: string;
  target: string;
  scopeNote: string;
}> = [
  { id: 'GLOBAL', title: 'Жаһандық (Global)', target: '*.*', scopeNote: 'Барлық дерекқорлар мен жүйелік кестелер' },
  { id: 'DATABASE', title: 'Дерекқор (Database)', target: 'db_name.*', scopeNote: 'Нақты дерекқор ішіндегі барлық нысандар' },
  { id: 'TABLE', title: 'Кесте (Table)', target: 'db_name.table_name', scopeNote: 'Тек таңдалған кесте деңгейінде' },
  { id: 'COLUMN', title: 'Баған (Column)', target: 'SELECT (col) ON db.tbl', scopeNote: 'Кестенің жеке бағандарына қол жеткізу' },
  { id: 'ROUTINE', title: 'Процедура (Routine)', target: 'PROCEDURE db.proc', scopeNote: 'Сақталған процедура мен функциялар' },
];

export function PrivilegesPage({
  connection,
  users,
  onLogActivity,
  onNotify,
  onOpenConnectionSettings,
}: PrivilegesPageProps) {
  const [selectedUserKey, setSelectedUserKey] = useState<string>(
    users[0] ? `${users[0].username}@${users[0].host}` : 'root@localhost'
  );
  const [level, setLevel] = useState<PrivilegeLevel>('DATABASE');
  const [databases, setDatabases] = useState<string[]>(REFERENCE_DATABASES.map((d) => d.name));
  const [selectedDb, setSelectedDb] = useState<string>('university_erp');
  const [tables, setTables] = useState<string[]>(REFERENCE_TABLES_BY_DB.university_erp);
  const [selectedTable, setSelectedTable] = useState<string>('students');
  const [columnName, setColumnName] = useState<string>('full_name');
  const [routineName, setRoutineName] = useState<string>('sp_calculate_gpa');

  const [selectedPrivs, setSelectedPrivs] = useState<string[]>(['SELECT', 'INSERT']);
  const [actionMode, setActionMode] = useState<'GRANT' | 'REVOKE'>('GRANT');
  const [currentGrants, setCurrentGrants] = useState<string[]>(
    REFERENCE_GRANTS_BY_USER['root@localhost'] ?? []
  );
  const [loadingGrants, setLoadingGrants] = useState(false);
  const [applying, setApplying] = useState(false);
  const [opMessage, setOpMessage] = useState<{ type: 'error' | 'info'; text: string } | null>(null);

  const selectedUser = useMemo(() => {
    const [username, ...hostParts] = selectedUserKey.split('@');
    return { username: username || 'root', host: hostParts.join('@') || 'localhost' };
  }, [selectedUserKey]);

  useEffect(() => {
    if (!connection.connected) {
      setDatabases(REFERENCE_DATABASES.map((d) => d.name));
      return;
    }
    void (async () => {
      const res = await mysqlApi.getDatabases(selectedDb);
      if (res.ok && res.data.databases.length > 0) {
        setDatabases(res.data.databases);
        if (res.data.tables.length > 0) {
          setTables(res.data.tables);
          setSelectedTable(res.data.tables[0]);
        }
      }
    })();
  }, [connection.connected, selectedDb]);

  useEffect(() => {
    if (!connection.connected) {
      setTables(REFERENCE_TABLES_BY_DB[selectedDb] ?? ['records', 'items']);
      setSelectedTable((REFERENCE_TABLES_BY_DB[selectedDb] ?? ['records'])[0]);
    }
  }, [selectedDb, connection.connected]);

  const loadGrants = async () => {
    if (!connection.connected) {
      setCurrentGrants(
        REFERENCE_GRANTS_BY_USER[selectedUserKey] ?? [
          `GRANT USAGE ON *.* TO '${selectedUser.username}'@'${selectedUser.host}'`,
        ]
      );
      return;
    }
    setLoadingGrants(true);
    const res = await mysqlApi.getGrants(selectedUser.username, selectedUser.host);
    setLoadingGrants(false);
    if (res.ok && res.data.grants) {
      setCurrentGrants(res.data.grants);
    }
  };

  useEffect(() => {
    void loadGrants();
  }, [selectedUserKey, connection.connected]);

  const togglePriv = (priv: string) => {
    setSelectedPrivs((prev) =>
      prev.includes(priv) ? prev.filter((p) => p !== priv) : [...prev, priv]
    );
  };

  const generatedSql = useMemo(() => {
    const withGrant = selectedPrivs.includes('GRANT OPTION');
    const corePrivs = selectedPrivs.filter((p) => p !== 'GRANT OPTION');
    const privStr = corePrivs.length > 0 ? corePrivs.join(', ') : 'USAGE';

    let target = '*.*';
    let finalPrivStr = privStr;

    if (level === 'DATABASE') {
      target = `\`${selectedDb}\`.*`;
    } else if (level === 'TABLE') {
      target = `\`${selectedDb}\`.\`${selectedTable}\``;
    } else if (level === 'COLUMN') {
      const col = columnName.trim() || 'id';
      const colPrivs = corePrivs.length > 0 ? corePrivs : ['SELECT'];
      finalPrivStr = colPrivs.map((p) => `${p} (\`${col}\`)`).join(', ');
      target = `\`${selectedDb}\`.\`${selectedTable}\``;
    } else if (level === 'ROUTINE') {
      const proc = routineName.trim() || 'sp_proc';
      finalPrivStr = 'EXECUTE';
      target = `PROCEDURE \`${selectedDb}\`.\`${proc}\``;
    }

    const account = `'${selectedUser.username}'@'${selectedUser.host}'`;
    const mainStmt =
      actionMode === 'GRANT'
        ? `GRANT ${finalPrivStr} ON ${target} TO ${account}${withGrant ? ' WITH GRANT OPTION' : ''};`
        : `REVOKE ${finalPrivStr} ON ${target} FROM ${account};`;

    return `${mainStmt}\nSHOW GRANTS FOR ${account};`;
  }, [selectedPrivs, level, selectedDb, selectedTable, columnName, routineName, selectedUser, actionMode]);

  const handleApply = async () => {
    setOpMessage(null);
    if (selectedPrivs.length === 0) {
      setOpMessage({ type: 'error', text: 'Кем дегенде бір қол жеткізу құқығын таңдаңыз.' });
      return;
    }
    if (!connection.connected) {
      setOpMessage({
        type: 'error',
        text: 'MySQL серверіне қосылмаған. Пәрменді орындау үшін сервер қосылымын орнатыңыз немесе төмендегі SQL үлгісін көшіріп алыңыз.',
      });
      return;
    }

    setApplying(true);
    const res = await mysqlApi.applyGrant({
      action: actionMode,
      username: selectedUser.username,
      host: selectedUser.host,
      level,
      database: selectedDb,
      table: selectedTable,
      column: columnName,
      routine: routineName,
      privileges: selectedPrivs,
      withGrantOption: selectedPrivs.includes('GRANT OPTION'),
    });
    setApplying(false);

    if (res.ok && res.data.success) {
      onNotify(
        actionMode === 'GRANT' ? 'Құқықтар берілді' : 'Құқықтар қайтарылды',
        res.data.message || 'Операция сәтті аяқталды.',
        'success'
      );
      onLogActivity(
        'privilege',
        actionMode === 'GRANT' ? 'Қол жеткізу құқығы өзгертілді' : 'Құқық қайтарып алынды',
        res.data.sql || generatedSql.split('\n')[0]
      );
      await loadGrants();
    } else {
      setOpMessage({ type: 'error', text: res.data.error || 'Құқықтарды өзгерту кезінде қате орын алды.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Қол жеткізу құқықтары (Privileges)
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            GRANT, REVOKE және SHOW GRANTS механизмдері арқылы 5 деңгейлі қауіпсіздік саясатын басқару
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#171B22] border border-slate-200 dark:border-[#242A35]">
          <button
            type="button"
            onClick={() => setActionMode('GRANT')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              actionMode === 'GRANT'
                ? 'bg-sky-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Құқық беру (GRANT)
          </button>
          <button
            type="button"
            onClick={() => setActionMode('REVOKE')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              actionMode === 'REVOKE'
                ? 'bg-rose-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Қайтарып алу (REVOKE)
          </button>
        </div>
      </div>

      <ConnectionNotice connection={connection} onOpenSettings={onOpenConnectionSettings} compact />

      {/* Permission Hierarchy Visualization */}
      <div className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-5">
        <div className="flex items-center gap-2 mb-3.5">
          <Layers className="w-4 h-4 text-sky-500" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            MySQL құқықтар иерархиясы
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {HIERARCHY_LEVELS.map((lvl, idx) => {
            const active = level === lvl.id;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setLevel(lvl.id)}
                className={`text-left p-3 rounded-lg border transition-colors relative ${
                  active
                    ? 'border-sky-500 bg-sky-500/10'
                    : 'border-slate-200 dark:border-[#242A35] hover:border-slate-300 dark:hover:border-[#343C4C]'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <span>{lvl.title}</span>
                  {idx < HIERARCHY_LEVELS.length - 1 && (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 hidden lg:block" />
                  )}
                </div>
                <div className="mt-1 font-mono text-[11px] text-sky-600 dark:text-sky-400 truncate">
                  {lvl.target}
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {lvl.scopeNote}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Left/Center Configurator */}
        <div className="xl:col-span-2 space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Пайдаланушы
                </label>
                <select
                  value={selectedUserKey}
                  onChange={(e) => setSelectedUserKey(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
                >
                  {users.map((u) => (
                    <option key={`${u.username}@${u.host}`} value={`${u.username}@${u.host}`}>
                      {u.username}@{u.host}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Дерекқор
                </label>
                <select
                  disabled={level === 'GLOBAL'}
                  value={selectedDb}
                  onChange={(e) => setSelectedDb(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100 disabled:opacity-45"
                >
                  {databases.map((db) => (
                    <option key={db} value={db}>
                      {db}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Кесте
                </label>
                <select
                  disabled={level !== 'TABLE' && level !== 'COLUMN'}
                  value={selectedTable}
                  onChange={(e) => setSelectedTable(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100 disabled:opacity-45"
                >
                  {tables.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {level === 'COLUMN' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Баған атауы (Column)
                </label>
                <input
                  type="text"
                  value={columnName}
                  onChange={(e) => setColumnName(e.target.value)}
                  placeholder="full_name"
                  className="w-full sm:w-64 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            {level === 'ROUTINE' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Сақталған процедура атауы (Routine)
                </label>
                <input
                  type="text"
                  value={routineName}
                  onChange={(e) => setRoutineName(e.target.value)}
                  placeholder="sp_calculate_gpa"
                  className="w-full sm:w-64 px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Құқықтар жиынтығы
                </span>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedPrivs(PRIVILEGE_ITEMS.map((p) => p.name))}
                    className="text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    Барлығын таңдау
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPrivs([])}
                    className="text-slate-500 dark:text-slate-400 hover:underline"
                  >
                    Тазарту
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {PRIVILEGE_ITEMS.map((p) => {
                  const checked = selectedPrivs.includes(p.name);
                  return (
                    <label
                      key={p.name}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'border-sky-500/60 bg-sky-500/10'
                          : 'border-slate-200 dark:border-[#242A35] hover:bg-slate-50 dark:hover:bg-[#1B2029]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePriv(p.name)}
                        className="mt-0.5 accent-sky-600"
                      />
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {p.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {p.desc}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <SqlPreviewBox sql={generatedSql} />

            {opMessage && (
              <div className="px-3.5 py-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
                {opMessage.text}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleApply}
                disabled={applying}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white text-xs font-medium transition-colors disabled:opacity-60 ${
                  actionMode === 'GRANT' ? 'bg-sky-600 hover:bg-sky-500' : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>
                  {applying
                    ? 'Орындалуда...'
                    : actionMode === 'GRANT'
                      ? 'Құқықтарды тағайындау (GRANT)'
                      : 'Құқықтарды қайтару (REVOKE)'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Current Grants */}
        <div className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-sky-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ағымдағы құқықтар
              </h2>
            </div>
            <button
              type="button"
              onClick={loadGrants}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#222834]"
              title="Жаңарту"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingGrants ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 font-mono">
            SHOW GRANTS FOR '{selectedUser.username}'@'{selectedUser.host}';
          </p>

          <div className="space-y-2.5 flex-1">
            {currentGrants.map((grant, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg border border-slate-200 dark:border-[#242A35] bg-slate-50 dark:bg-[#101318] font-mono text-[11px] leading-relaxed text-slate-700 dark:text-sky-300 break-all"
              >
                {grant}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
