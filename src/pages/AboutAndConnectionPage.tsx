import { useState } from 'react';
import {
  CheckCircle2,
  Database,
  PlugZap,
  Server,
  Shield,
  Terminal,
  Unplug,
  XCircle,
} from 'lucide-react';
import type { ConnectionStatus } from '../types/mysql';
import { mysqlApi } from '../services/api';

interface AboutAndConnectionPageProps {
  connection: ConnectionStatus;
  savedHint: { host: string; port: number; user: string; database: string };
  onUpdateHint: (hint: { host: string; port: number; user: string; database: string }) => void;
  onConnectionChanged: () => Promise<void>;
  onLogActivity: (type: 'connection', title: string, detail: string) => void;
  onNotify: (title: string, message: string, severity: 'success' | 'error' | 'info' | 'warning') => void;
}

export function AboutAndConnectionPage({
  connection,
  savedHint,
  onUpdateHint,
  onConnectionChanged,
  onLogActivity,
  onNotify,
}: AboutAndConnectionPageProps) {
  const [host, setHost] = useState(connection.host || savedHint.host || '127.0.0.1');
  const [port, setPort] = useState(String(connection.port || savedHint.port || 3306));
  const [user, setUser] = useState(connection.user || savedHint.user || 'root');
  const [password, setPassword] = useState('');
  const [database, setDatabase] = useState(connection.database || savedHint.database || '');

  const [testing, setTesting] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await mysqlApi.testConnection({
      host: host.trim(),
      port: Number(port) || 3306,
      user: user.trim(),
      password,
      database: database.trim(),
    });
    setTesting(false);

    if (res.ok && res.data.success) {
      setTestResult({
        ok: true,
        message: `${res.data.message} Нұсқа: ${res.data.serverVersion ?? 'MySQL'}`,
      });
    } else {
      setTestResult({
        ok: false,
        message: res.data.error || 'Қосылу сәтсіз аяқталды.',
      });
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    setTestResult(null);

    const payload = {
      host: host.trim(),
      port: Number(port) || 3306,
      user: user.trim(),
      password,
      database: database.trim(),
    };

    onUpdateHint({
      host: payload.host,
      port: payload.port,
      user: payload.user,
      database: payload.database,
    });

    const res = await mysqlApi.configureConnection(payload);
    setConnecting(false);

    if (res.ok && res.data.success) {
      setTestResult({ ok: true, message: res.data.message || 'Серверге қосылу орнатылды.' });
      onNotify('Қосылым орнатылды', `${payload.user}@${payload.host}:${payload.port}`, 'success');
      onLogActivity('connection', 'Серверге қосылым орнатылды', `${payload.user}@${payload.host}:${payload.port}`);
      await onConnectionChanged();
    } else {
      setTestResult({ ok: false, message: res.data.error || 'Серверге қосылу мүмкін болмады.' });
      onNotify('Қосылу қатесі', res.data.error || 'Қосылу сәтсіз.', 'error');
      await onConnectionChanged();
    }
  };

  const handleDisconnect = async () => {
    await mysqlApi.disconnect();
    setTestResult(null);
    onNotify('Қосылым үзілді', 'MySQL серверімен байланыс ажыратылды.', 'info');
    await onConnectionChanged();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Жүйе туралы және қосылым баптаулары
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Нақты MySQL серверіне қосылу параметрлерін орнату, диагностика және жүйе архитектурасы
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        {/* Connection Configuration Form */}
        <form
          onSubmit={handleConnect}
          className="xl:col-span-3 rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-[#242A35]">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-sky-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                MySQL серверіне қосылу параметрлері
              </h2>
            </div>

            <div className="flex items-center gap-1.5 text-xs font-medium">
              {connection.connected ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Қосылған ({connection.serverVersion})</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                  <XCircle className="w-4 h-4" />
                  <span>Қосылмаған</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Хост (Host)
              </label>
              <input
                type="text"
                required
                value={host}
                onChange={(e) => setHost(e.target.value)}
                placeholder="127.0.0.1 немесе db.example.com"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Порт (Port)
              </label>
              <input
                type="number"
                required
                min={1}
                max={65535}
                value={port}
                onChange={(e) => setPort(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Пайдаланушы аты (Username)
              </label>
              <input
                type="text"
                required
                value={user}
                onChange={(e) => setUser(e.target.value)}
                placeholder="root"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Құпиясөз (Password)
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Тек сервер жадында сақталады"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Дерекқор атауы (міндетті емес)
            </label>
            <input
              type="text"
              value={database}
              onChange={(e) => setDatabase(e.target.value)}
              placeholder="мысалы: university_erp"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
            />
          </div>

          {testResult && (
            <div
              className={`px-3.5 py-2.5 rounded-lg border text-xs ${
                testResult.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              }`}
            >
              {testResult.message}
            </div>
          )}

          {!testResult && connection.error && !connection.connected && (
            <div className="px-3.5 py-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
              Соңғы қосылым күйі: {connection.error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E242E] disabled:opacity-60"
            >
              <PlugZap className="w-3.5 h-3.5 text-cyan-500" />
              <span>{testing ? 'Тексерілуде...' : 'Қосылымды тексеру'}</span>
            </button>

            <button
              type="submit"
              disabled={connecting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition-colors disabled:opacity-60"
            >
              <Server className="w-3.5 h-3.5" />
              <span>{connecting ? 'Қосылуда...' : 'Сақтау және қосылу'}</span>
            </button>

            {connection.connected && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-medium ml-auto"
              >
                <Unplug className="w-3.5 h-3.5" />
                <span>Ажырату</span>
              </button>
            )}
          </div>
        </form>

        {/* System Architecture & Coursework Info */}
        <div className="xl:col-span-2 rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              MySQL AdminPro жүйелік архитектурасы
            </h2>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            MySQL AdminPro — реляциялық дерекқорларды кәсіби әкімшілендіруге арналған толыққанды веб-консоль. Жүйе пайдаланушылар тіркелгілерін, көпдеңгейлі қол жеткізу құқықтарын, RBAC рөлдік моделін, ресурс шектеулерін және сервер айнымалыларын басқаруды біріктіреді.
          </p>

          <div className="space-y-2.5 text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-[#242A35] bg-slate-50/60 dark:bg-[#12161D]">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                Қауіпсіз серверлік шлюз
              </div>
              <div className="mt-1 text-slate-500 dark:text-slate-400 leading-relaxed">
                Барлық ДҚ қосылымы Node.js + Express + mysql2/promise сервері арқылы орындалады. Құпиясөздер мен орта айнымалылары клиенттік браузерге жіберілмейді.
              </div>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 dark:border-[#242A35] bg-slate-50/60 dark:bg-[#12161D]">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                SQL инъекциясынан қорғау
              </div>
              <div className="mt-1 text-slate-500 dark:text-slate-400 leading-relaxed">
                Пайдаланушы, рөл және құқық операциялары қатаң тексеруден өтеді және параметрленген сұраулар мен идентификаторларды экрандау арқылы орындалады.
              </div>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 dark:border-[#242A35] bg-slate-50/60 dark:bg-[#12161D] flex items-start gap-2.5">
              <Terminal className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Технологиялық стек
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  React 19 · TypeScript · Tailwind CSS · Monaco Editor · Express · mysql2/promise
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
