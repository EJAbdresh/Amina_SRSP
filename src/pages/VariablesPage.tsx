import { useEffect, useMemo, useState } from 'react';
import { Eye, RefreshCw, Search, Sliders } from 'lucide-react';
import type { ConnectionStatus, SystemVariable } from '../types/mysql';
import { REFERENCE_VARIABLES } from '../data/mysqlReference';
import { mysqlApi } from '../services/api';
import { Modal } from '../components/Modal';
import { SqlPreviewBox } from '../components/SqlPreviewBox';
import { ConnectionNotice } from '../components/ConnectionNotice';

interface VariablesPageProps {
  connection: ConnectionStatus;
  onOpenConnectionSettings: () => void;
}

export function VariablesPage({ connection, onOpenConnectionSettings }: VariablesPageProps) {
  const [scopeFilter, setScopeFilter] = useState<'GLOBAL' | 'SESSION'>('GLOBAL');
  const [categoryFilter, setCategoryFilter] = useState<string>('Барлығы');
  const [search, setSearch] = useState('');
  const [liveVariables, setLiveVariables] = useState<Array<{ name: string; value: string; scope: 'GLOBAL' | 'SESSION' }>>([]);
  const [loading, setLoading] = useState(false);
  const [selectedVar, setSelectedVar] = useState<SystemVariable | null>(null);

  const fetchLiveVariables = async (scope: 'GLOBAL' | 'SESSION') => {
    if (!connection.connected) {
      setLiveVariables([]);
      return;
    }
    setLoading(true);
    const res = await mysqlApi.getVariables(scope);
    setLoading(false);
    if (res.ok && res.data.variables) {
      setLiveVariables(res.data.variables);
    }
  };

  useEffect(() => {
    void fetchLiveVariables(scopeFilter);
  }, [connection.connected, scopeFilter]);

  const variables = useMemo<SystemVariable[]>(() => {
    const refMap = new Map(REFERENCE_VARIABLES.map((v) => [v.name, v]));

    if (connection.connected && liveVariables.length > 0) {
      return liveVariables.map((lv) => {
        const ref = refMap.get(lv.name);
        return {
          name: lv.name,
          value: lv.value,
          scope: lv.scope,
          category: ref?.category ?? 'Жалпы сервер параметрлері',
          description:
            ref?.description ??
            `MySQL серверінен алынған ${lv.scope} деңгейіндегі жүйелік айнымалы.`,
          unit: ref?.unit,
        };
      });
    }

    return REFERENCE_VARIABLES.filter((v) => {
      if (scopeFilter === 'GLOBAL') return v.scope === 'GLOBAL' || v.scope === 'BOTH';
      return v.scope === 'SESSION' || v.scope === 'BOTH';
    });
  }, [connection.connected, liveVariables, scopeFilter]);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(variables.map((v) => v.category)));
    return ['Барлығы', ...cats];
  }, [variables]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return variables.filter((v) => {
      if (categoryFilter !== 'Барлығы' && v.category !== categoryFilter) return false;
      if (q) {
        return (
          v.name.toLowerCase().includes(q) ||
          v.value.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [variables, categoryFilter, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Жүйелік айнымалылар (System Variables)
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            GLOBAL және SESSION деңгейіндегі MySQL конфигурациялық параметрлерін зерттеу
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#171B22] border border-slate-200 dark:border-[#242A35]">
            {(['GLOBAL', 'SESSION'] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setScopeFilter(sc)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  scopeFilter === sc
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {sc}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => fetchLiveVariables(scopeFilter)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1E242E]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Жаңарту</span>
          </button>
        </div>
      </div>

      <ConnectionNotice connection={connection} onOpenSettings={onOpenConnectionSettings} compact />

      {/* Search & Category Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-3.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Айнымалы атауы, мәні немесе сипаттамасы бойынша іздеу..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Санат сүзгісі"
          className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#2A3140] bg-slate-50 dark:bg-[#101318] text-slate-800 dark:text-slate-200"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Variables Table */}
      <div className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#242A35] bg-slate-50/70 dark:bg-[#141820] text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-medium">Айнымалы атауы</th>
                <th className="py-3 px-4 font-medium">Ағымдағы мәні</th>
                <th className="py-3 px-4 font-medium">Қамту аймағы</th>
                <th className="py-3 px-4 font-medium">Санат</th>
                <th className="py-3 px-4 font-medium">Сипаттама</th>
                <th className="py-3 px-4 text-right font-medium">Тексеру</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#242A35]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    Сүзгі шарттарына сәйкес жүйелік айнымалылар табылмады.
                  </td>
                </tr>
              ) : (
                filtered.slice(0, 120).map((v) => (
                  <tr
                    key={v.name}
                    className="hover:bg-slate-50/70 dark:hover:bg-[#1B2029] transition-colors"
                  >
                    <td className="py-3 px-4 font-mono font-semibold text-sky-600 dark:text-sky-400">
                      {v.name}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-900 dark:text-slate-100 tabular-nums max-w-[240px] truncate">
                      {v.value || '—'}
                      {v.unit ? ` ${v.unit}` : ''}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {v.scope === 'BOTH' ? 'GLOBAL · SESSION' : v.scope}
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {v.category}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-md truncate">
                      {v.description}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedVar(v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-[#242B38]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ашу</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reference SQL Commands */}
      <SqlPreviewBox
        title="Жүйелік айнымалыларды тексерудің стандартты SQL пәрмендері"
        sql={`SHOW VARIABLES;\nSHOW GLOBAL VARIABLES;\nSHOW SESSION VARIABLES;\nSELECT @@GLOBAL.max_connections;\nSELECT @@SESSION.sql_mode;`}
      />

      {/* Variable Detail Modal */}
      <Modal
        open={Boolean(selectedVar)}
        onClose={() => setSelectedVar(null)}
        title={selectedVar ? `Айнымалы: ${selectedVar.name}` : ''}
        subtitle={selectedVar ? `Санат: ${selectedVar.category}` : undefined}
      >
        {selectedVar && (
          <div className="space-y-4 text-xs">
            <div className="rounded-lg border border-slate-200 dark:border-[#242A35] p-4 space-y-3">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold">
                <Sliders className="w-4 h-4 text-sky-500" />
                <span>Мәні және сипаттамасы</span>
              </div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-[#101318] font-mono text-slate-900 dark:text-sky-300 break-all tabular-nums">
                {selectedVar.value || '(бос)'} {selectedVar.unit ?? ''}
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {selectedVar.description}
              </p>
              <div className="text-slate-500 dark:text-slate-400">
                Қамту аймағы: <span className="font-mono font-medium">{selectedVar.scope}</span>
              </div>
            </div>

            <SqlPreviewBox
              title="Нақты айнымалыны тексеру пәрмендері"
              sql={`SHOW GLOBAL VARIABLES LIKE '${selectedVar.name}';\nSELECT @@${scopeFilter}.${selectedVar.name};`}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
