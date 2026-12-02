import { useEffect, useState } from 'react';
import { Gauge, Save } from 'lucide-react';
import type { ConnectionStatus, MysqlUser, ResourceLimits } from '../types/mysql';
import { mysqlApi } from '../services/api';
import { SqlPreviewBox } from '../components/SqlPreviewBox';
import { ConnectionNotice } from '../components/ConnectionNotice';

interface ResourcesPageProps {
  connection: ConnectionStatus;
  users: MysqlUser[];
  onRefreshUsers: () => Promise<void>;
  onLogActivity: (type: 'user', title: string, detail: string) => void;
  onNotify: (title: string, message: string, severity: 'success' | 'error' | 'info' | 'warning') => void;
  onOpenConnectionSettings: () => void;
}

export function ResourcesPage({
  connection,
  users,
  onRefreshUsers,
  onLogActivity,
  onNotify,
  onOpenConnectionSettings,
}: ResourcesPageProps) {
  const [selectedKey, setSelectedKey] = useState<string>(
    users[1] ? `${users[1].username}@${users[1].host}` : users[0] ? `${users[0].username}@${users[0].host}` : ''
  );

  const selectedUser = users.find((u) => `${u.username}@${u.host}` === selectedKey) ?? users[0];

  const [limits, setLimits] = useState<ResourceLimits>(
    selectedUser?.limits ?? {
      maxQueriesPerHour: 0,
      maxUpdatesPerHour: 0,
      maxConnectionsPerHour: 0,
      maxUserConnections: 0,
    }
  );
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedUser) {
      setLimits(selectedUser.limits);
    }
  }, [selectedKey, selectedUser]);

  const handleLimitChange = (field: keyof ResourceLimits, rawValue: string) => {
    const parsed = rawValue === '' ? 0 : Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    setLimits((prev) => ({ ...prev, [field]: Math.floor(parsed) }));
  };

  const generatedSql = selectedUser
    ? `ALTER USER '${selectedUser.username}'@'${selectedUser.host}'\n  WITH\n    MAX_QUERIES_PER_HOUR ${limits.maxQueriesPerHour}\n    MAX_UPDATES_PER_HOUR ${limits.maxUpdatesPerHour}\n    MAX_CONNECTIONS_PER_HOUR ${limits.maxConnectionsPerHour}\n    MAX_USER_CONNECTIONS ${limits.maxUserConnections};`
    : '';

  const handleApplyLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    if (!selectedUser) return;

    const values = [
      limits.maxQueriesPerHour,
      limits.maxUpdatesPerHour,
      limits.maxConnectionsPerHour,
      limits.maxUserConnections,
    ];
    if (values.some((v) => !Number.isInteger(v) || v < 0 || v > 10000000)) {
      setValidationError('Барлық шектеу мәндері 0 мен 10 000 000 аралығындағы бүтін сан болуы тиіс.');
      return;
    }

    if (!connection.connected) {
      setValidationError('MySQL серверіне қосылмаған. Параметрлерді серверде қолдану үшін алдымен қосылым орнатыңыз.');
      return;
    }

    setSaving(true);
    const res = await mysqlApi.updateLimits({
      username: selectedUser.username,
      host: selectedUser.host,
      ...limits,
    });
    setSaving(false);

    if (res.ok && res.data.success) {
      onNotify('Шектеулер сақталды', res.data.message || 'Ресурс лимиттері жаңартылды.', 'success');
      onLogActivity(
        'user',
        'Ресурс шектеулері жаңартылды',
        `ALTER USER '${selectedUser.username}'@'${selectedUser.host}' WITH MAX_QUERIES_PER_HOUR ${limits.maxQueriesPerHour}`
      );
      await onRefreshUsers();
    } else {
      setValidationError(res.data.error || 'Ресурс шектеулерін сақтау сәтсіз аяқталды.');
    }
  };

  const fields: Array<{ key: keyof ResourceLimits; label: string; hint: string }> = [
    {
      key: 'maxQueriesPerHour',
      label: 'MAX_QUERIES_PER_HOUR',
      hint: 'Пайдаланушының 1 сағат ішінде жібере алатын барлық сұраулар саны (0 = шектеусіз)',
    },
    {
      key: 'maxUpdatesPerHour',
      label: 'MAX_UPDATES_PER_HOUR',
      hint: 'Деректерді өзгертетін операциялар саны: INSERT, UPDATE, DELETE',
    },
    {
      key: 'maxConnectionsPerHour',
      label: 'MAX_CONNECTIONS_PER_HOUR',
      hint: 'Бір сағат ішінде серверге жаңадан қосылу мүмкіндігі саны',
    },
    {
      key: 'maxUserConnections',
      label: 'MAX_USER_CONNECTIONS',
      hint: 'Бір уақытта ашық тұра алатын параллель қосылымдар шегі',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Ресурстарды басқару (Resource Limits)
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Сервер жүктемесін теңестіру үшін жеке пайдаланушыларға сұрау және қосылым лимиттерін орнату
        </p>
      </div>

      <ConnectionNotice connection={connection} onOpenSettings={onOpenConnectionSettings} compact />

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        {/* Form */}
        <form
          onSubmit={handleApplyLimits}
          className="xl:col-span-2 rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Шектеу параметрлерін баптау
            </h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Пайдаланушыны таңдау
            </label>
            <select
              value={selectedKey}
              onChange={(e) => setSelectedKey(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
            >
              {users.map((u) => (
                <option key={`${u.username}@${u.host}`} value={`${u.username}@${u.host}`}>
                  {u.username}@{u.host}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3">
            {fields.map((f) => (
              <div key={f.key}>
                <label className="block text-xs font-mono font-medium text-slate-800 dark:text-slate-200 mb-1">
                  {f.label}
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000000}
                  value={limits[f.key]}
                  onChange={(e) => handleLimitChange(f.key, e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{f.hint}</p>
              </div>
            ))}
          </div>

          <SqlPreviewBox sql={generatedSql} />

          {validationError && (
            <div className="px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
              {validationError}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition-colors disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Сақталуда...' : 'Серверге қолдану (ALTER USER)'}</span>
          </button>
        </form>

        {/* Table of Configured Limits */}
        <div className="xl:col-span-3 rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] overflow-hidden h-fit">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-[#242A35]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Пайдаланушылар бойынша орнатылған шектеулер кестесі
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#242A35] bg-slate-50/70 dark:bg-[#141820] text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">Тіркелгі</th>
                  <th className="py-3 px-4 font-mono font-medium text-right">MAX_QUERIES</th>
                  <th className="py-3 px-4 font-mono font-medium text-right">MAX_UPDATES</th>
                  <th className="py-3 px-4 font-mono font-medium text-right">MAX_CONN/H</th>
                  <th className="py-3 px-4 font-mono font-medium text-right">MAX_USER_CONN</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#242A35]">
                {users.map((u) => {
                  const key = `${u.username}@${u.host}`;
                  const active = key === selectedKey;
                  return (
                    <tr
                      key={key}
                      onClick={() => setSelectedKey(key)}
                      className={`cursor-pointer transition-colors ${
                        active
                          ? 'bg-sky-500/10'
                          : 'hover:bg-slate-50 dark:hover:bg-[#1B2029]'
                      }`}
                    >
                      <td className="py-3 px-4 font-mono font-medium text-slate-900 dark:text-slate-100">
                        {key}
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {u.limits.maxQueriesPerHour === 0 ? '∞' : u.limits.maxQueriesPerHour.toLocaleString('kk-KZ')}
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {u.limits.maxUpdatesPerHour === 0 ? '∞' : u.limits.maxUpdatesPerHour.toLocaleString('kk-KZ')}
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {u.limits.maxConnectionsPerHour === 0 ? '∞' : u.limits.maxConnectionsPerHour.toLocaleString('kk-KZ')}
                      </td>
                      <td className="py-3 px-4 font-mono text-right tabular-nums text-slate-700 dark:text-slate-300">
                        {u.limits.maxUserConnections === 0 ? '∞' : u.limits.maxUserConnections.toLocaleString('kk-KZ')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
