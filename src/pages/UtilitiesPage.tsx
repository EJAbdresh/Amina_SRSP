import { useMemo, useState } from 'react';
import { Check, Copy, Search, TerminalSquare } from 'lucide-react';
import { MYSQL_UTILITIES } from '../data/mysqlReference';

interface UtilitiesPageProps {
  onNotify: (title: string, message: string, severity: 'info' | 'success') => void;
}

export function UtilitiesPage({ onNotify }: UtilitiesPageProps) {
  const [search, setSearch] = useState('');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return MYSQL_UTILITIES;
    return MYSQL_UTILITIES.filter(
      (u) =>
        u.command.toLowerCase().includes(q) ||
        u.subtitle.toLowerCase().includes(q) ||
        u.description.toLowerCase().includes(q) ||
        u.examples.some((ex) => ex.cmd.toLowerCase().includes(q)) ||
        u.parameters.some((p) => p.flag.toLowerCase().includes(q))
    );
  }, [search]);

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      onNotify('Пәрмен көшірілді', cmd, 'info');
      window.setTimeout(() => setCopiedCmd(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Әкімшілік утилиталар (MySQL CLI)
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Серверді басқару, резервтік көшіру, диагностика және қате кодтарын талдауға арналған 6 негізгі командалық жол құралы
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Утилита немесе кілт бойынша іздеу..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {filtered.map((util) => (
          <div
            key={util.id}
            className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-5 flex flex-col gap-4"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <TerminalSquare className="w-4 h-4 text-sky-500 shrink-0" />
                  <h2 className="font-mono text-base font-bold text-slate-900 dark:text-slate-100">
                    {util.command}
                  </h2>
                  <span className="text-xs text-slate-400">·</span>
                  <span className="text-xs font-medium text-sky-600 dark:text-sky-400">
                    {util.subtitle}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {util.description}
                </p>
              </div>
            </div>

            {/* Purpose */}
            <div className="rounded-lg border border-slate-200 dark:border-[#242A35] bg-slate-50/70 dark:bg-[#12161D] p-3 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">Мақсаты</div>
              <div className="text-slate-600 dark:text-slate-400 leading-relaxed">{util.purpose}</div>
            </div>

            {/* Command Examples */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Пәрмен үлгілері
              </div>
              {util.examples.map((ex) => {
                const isCopied = copiedCmd === ex.cmd;
                return (
                  <div
                    key={ex.cmd}
                    className="rounded-lg border border-slate-200 dark:border-[#242A35] bg-slate-50 dark:bg-[#0D1015] px-3 py-2 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs text-sky-700 dark:text-sky-300 truncate">
                        {ex.cmd}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {ex.label}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyCommand(ex.cmd)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1E2530] whitespace-nowrap shrink-0 transition-colors"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span className="text-emerald-600 dark:text-emerald-400">Көшірілді</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Көшіру</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Parameters Table */}
            <div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                Негізгі параметрлер мен кілттер
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#242A35] overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <tbody className="divide-y divide-slate-200 dark:divide-[#242A35]">
                    {util.parameters.map((p) => (
                      <tr key={p.flag}>
                        <td className="py-2 px-3 font-mono font-medium text-cyan-700 dark:text-cyan-400 whitespace-nowrap w-40 bg-slate-50/50 dark:bg-[#141820]">
                          {p.flag}
                        </td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{p.meaning}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Practical Scenario */}
            <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-200 dark:border-[#242A35]">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Тәжірибелік қолданылуы: </span>
              {util.practicalCase}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
