import { useEffect, useRef, useState } from 'react';
import * as monaco from 'monaco-editor';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eraser,
  History,
  Play,
  Sparkles,
} from 'lucide-react';
import type { ConnectionStatus, QueryHistoryItem, SqlExecutionResult } from '../types/mysql';
import { SQL_PRESETS } from '../data/mysqlReference';
import { mysqlApi } from '../services/api';
import { ConnectionNotice } from '../components/ConnectionNotice';

interface SqlEditorPageProps {
  connection: ConnectionStatus;
  theme: 'dark' | 'light';
  history: QueryHistoryItem[];
  onAddHistory: (item: QueryHistoryItem) => void;
  onLogActivity: (type: 'sql', title: string, detail: string) => void;
  onOpenConnectionSettings: () => void;
}

function formatSqlQuery(raw: string): string {
  const keywords = [
    'SELECT',
    'FROM',
    'WHERE',
    'GROUP BY',
    'ORDER BY',
    'HAVING',
    'LIMIT',
    'INNER JOIN',
    'LEFT JOIN',
    'RIGHT JOIN',
    'INSERT INTO',
    'VALUES',
    'UPDATE',
    'SET',
    'DELETE FROM',
    'CREATE USER',
    'ALTER USER',
    'DROP USER',
    'SHOW DATABASES',
    'SHOW TABLES',
    'SHOW VARIABLES',
    'SHOW GLOBAL VARIABLES',
    'SHOW PROCESSLIST',
    'GRANT',
    'REVOKE',
    'ON',
    'TO',
    'AND',
    'OR',
  ];
  let formatted = raw.trim().replace(/\s+/g, ' ');
  for (const kw of keywords) {
    const regex = new RegExp(`\\b${kw}\\b`, 'gi');
    formatted = formatted.replace(regex, kw);
  }
  const newlineKeywords = ['FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'SET', 'VALUES'];
  for (const kw of newlineKeywords) {
    formatted = formatted.replace(new RegExp(`\\s+${kw}\\b`, 'g'), `\n${kw}`);
  }
  return formatted;
}

export function SqlEditorPage({
  connection,
  theme,
  history,
  onAddHistory,
  onLogActivity,
  onOpenConnectionSettings,
}: SqlEditorPageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  const [sqlText, setSqlText] = useState<string>('SELECT VERSION() AS version;\nSHOW DATABASES;');
  const [executing, setExecuting] = useState(false);
  const [result, setResult] = useState<SqlExecutionResult | null>(null);

  useEffect(() => {
    monaco.editor.defineTheme('adminpro-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [],
      colors: {
        'editor.background': '#0D1015',
        'editorLineNumber.foreground': '#475569',
        'editorLineNumber.activeForeground': '#38BDF8',
        'editor.lineHighlightBackground': '#161B22',
      },
    });

    monaco.editor.defineTheme('adminpro-light', {
      base: 'vs',
      inherit: true,
      rules: [],
      colors: {
        'editor.background': '#F8FAFC',
        'editorLineNumber.foreground': '#94A3B8',
        'editorLineNumber.activeForeground': '#0284C7',
      },
    });
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;

    const editor = monaco.editor.create(containerRef.current, {
      value: sqlText,
      language: 'sql',
      theme: theme === 'dark' ? 'adminpro-dark' : 'adminpro-light',
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 13,
      lineHeight: 22,
      lineNumbers: 'on',
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      automaticLayout: true,
      padding: { top: 12, bottom: 12 },
      tabSize: 2,
      wordWrap: 'on',
    });

    const disposable = editor.onDidChangeModelContent(() => {
      setSqlText(editor.getValue());
    });

    editorRef.current = editor;

    return () => {
      disposable.dispose();
      editor.dispose();
      editorRef.current = null;
    };
  }, []);

  useEffect(() => {
    monaco.editor.setTheme(theme === 'dark' ? 'adminpro-dark' : 'adminpro-light');
  }, [theme]);

  const setEditorContent = (next: string) => {
    setSqlText(next);
    if (editorRef.current && editorRef.current.getValue() !== next) {
      editorRef.current.setValue(next);
    }
  };

  const handleFormat = () => {
    const formatted = formatSqlQuery(sqlText);
    setEditorContent(formatted);
  };

  const handleClear = () => {
    setEditorContent('');
    setResult(null);
  };

  const handleExecute = async () => {
    const query = sqlText.trim();
    if (!query) {
      setResult({
        success: false,
        error: 'Орындау үшін SQL сұрауын енгізіңіз.',
        code: 'EMPTY_QUERY',
      });
      return;
    }

    if (!connection.connected) {
      const offlineMsg =
        'MySQL серверіне қосылым жоқ. Сұрау серверде орындалмады — нақты нәтиже алу үшін алдымен дерекқор қосылымын баптаңыз.';
      setResult({
        success: false,
        error: offlineMsg,
        code: 'NOT_CONNECTED',
      });
      onAddHistory({
        id: `q-${Date.now()}`,
        sql: query,
        executedAt: new Date().toLocaleTimeString('kk-KZ', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        durationMs: null,
        status: 'error',
        message: 'Серверге қосылым жоқ',
      });
      return;
    }

    setExecuting(true);
    const res = await mysqlApi.executeQuery(query);
    setExecuting(false);

    setResult(res.data);

    onAddHistory({
      id: `q-${Date.now()}`,
      sql: query,
      executedAt: new Date().toLocaleTimeString('kk-KZ', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      durationMs: res.data.durationMs ?? null,
      status: res.data.success ? 'success' : 'error',
      message: res.data.success
        ? res.data.type === 'resultset'
          ? `${res.data.rowCount ?? 0} жол қайтарылды`
          : `${res.data.affectedRows ?? 0} жол өзгертілді`
        : res.data.error || 'Қате',
    });

    if (res.data.success) {
      onLogActivity('sql', 'SQL сұрауы орындалды', query.slice(0, 120));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            SQL редакторы
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Синтаксистік ерекшелеуі бар кәсіби редактор, сұраулар тарихы және нәтижелер кестесі
          </p>
        </div>

        <select
          aria-label="Дайын SQL үлгілері"
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) setEditorContent(e.target.value);
          }}
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] text-slate-800 dark:text-slate-200"
        >
          <option value="" disabled>
            Дайын SQL сұрау үлгісін таңдау...
          </option>
          {SQL_PRESETS.map((p) => (
            <option key={p.label} value={p.sql}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      <ConnectionNotice connection={connection} onOpenSettings={onOpenConnectionSettings} />

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
        {/* Editor + Results */}
        <div className="xl:col-span-3 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] overflow-hidden">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-[#242A35] bg-slate-50/70 dark:bg-[#141820]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExecute}
                  disabled={executing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{executing ? 'Орындалуда...' : 'Орындау'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleFormat}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A3140] bg-white dark:bg-[#171B22] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E242E] whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-500" />
                  <span>Пішімдеу</span>
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A3140] bg-white dark:bg-[#171B22] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E242E] whitespace-nowrap shrink-0"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Тазалау</span>
                </button>
              </div>

              <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                SQL · UTF-8
              </span>
            </div>

            {/* Monaco Editor Container */}
            <div ref={containerRef} className="w-full h-64" />
          </div>

          {/* Execution Status & Results */}
          {result && (
            <div className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-[#242A35]">
                <div className="flex items-center gap-2 text-xs font-medium">
                  {result.success ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Сұрау сәтті орындалды
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-4 h-4 text-rose-500" />
                      <span className="text-rose-600 dark:text-rose-400">
                        Орындау қатесі {result.code ? `(${result.code})` : ''}
                      </span>
                    </>
                  )}
                </div>

                {typeof result.durationMs === 'number' && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{result.durationMs} мс</span>
                    {typeof result.rowCount === 'number' && <span>· {result.rowCount} жол</span>}
                  </div>
                )}
              </div>

              {!result.success ? (
                <div className="p-4 text-xs text-rose-700 dark:text-rose-300 bg-rose-500/5 font-mono leading-relaxed">
                  {result.error}
                </div>
              ) : result.type === 'mutation' ? (
                <div className="p-4 text-xs text-slate-700 dark:text-slate-300 font-mono">
                  Өзгертілген жолдар саны: {result.affectedRows ?? 0}
                  {result.info ? ` · ${result.info}` : ''}
                </div>
              ) : result.columns && result.columns.length > 0 ? (
                <div className="overflow-x-auto max-h-80">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#242A35] bg-slate-50 dark:bg-[#141820] text-slate-600 dark:text-slate-300">
                        {result.columns.map((col) => (
                          <th key={col} className="py-2.5 px-3.5 font-mono font-semibold whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-[#242A35]">
                      {(result.rows ?? []).map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50 dark:hover:bg-[#1B2029]">
                          {result.columns!.map((col) => (
                            <td
                              key={col}
                              className="py-2 px-3.5 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap tabular-nums"
                            >
                              {row[col] === null ? (
                                <span className="text-slate-400 italic">NULL</span>
                              ) : (
                                String(row[col])
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
                  Сұрау бос нәтиже жиынын қайтарды (0 жол).
                </div>
              )}
            </div>
          )}
        </div>

        {/* Query History Sidebar */}
        <div className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-4 flex flex-col h-fit">
          <div className="flex items-center gap-2 mb-3">
            <History className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Сұраулар тарихы
            </h2>
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Орындалған SQL сұраулары осы тізімде сақталады.
            </p>
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {history.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setEditorContent(item.sql)}
                  className="w-full text-left p-2.5 rounded-lg border border-slate-200 dark:border-[#242A35] hover:border-sky-500/60 bg-slate-50 dark:bg-[#101318] transition-colors"
                >
                  <div className="flex items-center justify-between text-[11px] mb-1 tabular-nums">
                    <span className={item.status === 'success' ? 'text-emerald-500 font-medium' : 'text-rose-500 font-medium'}>
                      {item.status === 'success' ? 'Сәтті' : 'Қате'}
                    </span>
                    <span className="text-slate-400">
                      {item.executedAt}
                      {item.durationMs !== null ? ` · ${item.durationMs} мс` : ''}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate">
                    {item.sql}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {item.message}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
