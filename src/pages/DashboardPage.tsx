import { useState } from 'react';
import {
  Activity,
  Clock,
  Cpu,
  Database,
  HardDrive,
  RefreshCw,
  Server,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  ActivityEvent,
  ConnectionStatus,
  DatabaseSizeInfo,
  NavSection,
  OverviewMetrics,
} from '../types/mysql';
import {
  REFERENCE_DATABASES,
  REFERENCE_LOAD_SERIES,
  REFERENCE_OVERVIEW_METRICS,
} from '../data/mysqlReference';
import { ConnectionNotice } from '../components/ConnectionNotice';

interface DashboardPageProps {
  connection: ConnectionStatus;
  liveMetrics: OverviewMetrics | null;
  liveDatabases: DatabaseSizeInfo[] | null;
  activities: ActivityEvent[];
  onRefresh: () => void;
  refreshing: boolean;
  onNavigate: (section: NavSection) => void;
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days} күн ${hours} сағ`;
  if (hours > 0) return `${hours} сағ ${mins} мин`;
  return `${mins} мин`;
}

export function DashboardPage({
  connection,
  liveMetrics,
  liveDatabases,
  activities,
  onRefresh,
  refreshing,
  onNavigate,
}: DashboardPageProps) {
  const [hoveredLoadIdx, setHoveredLoadIdx] = useState<number | null>(null);
  const [hoveredConnIdx, setHoveredConnIdx] = useState<number | null>(null);

  const isLive = connection.connected && liveMetrics !== null;
  const metrics = isLive ? liveMetrics : REFERENCE_OVERVIEW_METRICS;
  const databases = isLive && liveDatabases && liveDatabases.length > 0 ? liveDatabases : REFERENCE_DATABASES;

  const totalDbMb = databases.reduce((acc, d) => acc + d.sizeMb, 0);
  const maxDbMb = Math.max(...databases.map((d) => d.sizeMb), 1);
  const bufferPoolMb = Math.round(metrics.bufferPoolSizeBytes / (1024 * 1024));
  const bufferUsagePct = metrics.bufferPagesTotal > 0
    ? Math.min(100, Math.round((metrics.bufferPagesData / metrics.bufferPagesTotal) * 100))
    : 0;

  // Build SVG path for Server Load Dynamics
  const chartW = 540;
  const chartH = 180;
  const padX = 28;
  const padY = 20;
  const maxQps = Math.max(...REFERENCE_LOAD_SERIES.map((p) => p.qps), 360);
  const maxConn = Math.max(...REFERENCE_LOAD_SERIES.map((p) => p.connections), metrics.threadsConnected, 35);

  const loadPoints = REFERENCE_LOAD_SERIES.map((d, idx) => {
    const x = padX + (idx / (REFERENCE_LOAD_SERIES.length - 1)) * (chartW - padX * 2);
    const y = chartH - padY - (d.qps / maxQps) * (chartH - padY * 2);
    return { ...d, x, y };
  });

  const linePath = loadPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${loadPoints[loadPoints.length - 1].x.toFixed(1)} ${(chartH - padY).toFixed(1)} L ${loadPoints[0].x.toFixed(1)} ${(chartH - padY).toFixed(1)} Z`;

  const connSeries = REFERENCE_LOAD_SERIES.map((d, idx) => {
    if (isLive && idx === REFERENCE_LOAD_SERIES.length - 1) {
      return { ...d, connections: metrics.threadsConnected };
    }
    return d;
  });

  const kpis = [
    {
      label: 'MySQL серверінің күйі',
      value: connection.connected ? 'Белсенді' : 'Қосылмаған',
      sub: connection.connected
        ? `${connection.host}:${connection.port}`
        : 'Серверге қосылым жоқ',
      icon: connection.connected ? Wifi : WifiOff,
      tone: connection.connected ? 'text-emerald-500' : 'text-amber-500',
    },
    {
      label: 'Сервер нұсқасы',
      value: metrics.version,
      sub: isLive ? metrics.charset : `Анықтамалық мән · ${metrics.charset}`,
      icon: Server,
      tone: 'text-sky-500',
    },
    {
      label: 'Белсенді пайдаланушылар',
      value: String(metrics.userCount),
      sub: isLive ? 'mysql.user кестесінен' : 'Анықтамалық тіркелгілер саны',
      icon: Users,
      tone: 'text-cyan-500',
    },
    {
      label: 'Дерекқорлар саны',
      value: String(metrics.databaseCount),
      sub: isLive ? 'SHOW DATABASES нәтижесі' : 'Анықтамалық схемалар саны',
      icon: Database,
      tone: 'text-sky-500',
    },
    {
      label: 'Белсенді қосылымдар',
      value: `${metrics.threadsConnected} / ${metrics.maxConnections}`,
      sub: `Орындалуда: ${metrics.threadsRunning} ағын`,
      icon: Activity,
      tone: 'text-emerald-500',
    },
    {
      label: 'Сервердің жұмыс уақыты',
      value: formatUptime(metrics.uptimeSeconds),
      sub: `${metrics.questions.toLocaleString('kk-KZ')} сұрау өңделді`,
      icon: Clock,
      tone: 'text-sky-500',
    },
    {
      label: 'Жадыны пайдалану (InnoDB)',
      value: `${bufferUsagePct}%`,
      sub: `Буфер көлемі: ${bufferPoolMb} MB`,
      icon: Cpu,
      tone: 'text-cyan-500',
    },
    {
      label: 'Дискілік кеңістік',
      value: `${totalDbMb.toFixed(1)} MB`,
      sub: `${databases.length} дерекқор бойынша жиынтық`,
      icon: HardDrive,
      tone: 'text-sky-500',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Бақылау тақтасы
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isLive
              ? `Нақты уақыттағы MySQL телеметриясы · ${connection.host}:${connection.port}`
              : 'Сервер көрсеткіштері · Қосылым орнатылмаған кезде анықтамалық құрылым көрсетіледі'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1E242E] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Деректерді жаңарту</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sql-editor')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <span>SQL редакторына өту</span>
          </button>
        </div>
      </div>

      <ConnectionNotice connection={connection} onOpenSettings={() => onNavigate('about')} />

      {/* 8 KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-4 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{item.label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${item.tone}`} />
              </div>
              <div className="mt-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums truncate">
                {item.value}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                {item.sub}
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Chart 1: Server Load Dynamics */}
        <div className="xl:col-span-2 rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Сервер жүктемесінің динамикасы
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isLive
                  ? 'Тәуліктік сұрау қарқындылығының профилі (Queries/sec)'
                  : 'Анықтамалық жүктеме үлгісі (Queries/sec және CPU %)'}
              </p>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums font-mono">
              {hoveredLoadIdx !== null
                ? `${loadPoints[hoveredLoadIdx].time} · ${loadPoints[hoveredLoadIdx].qps} QPS · CPU ${loadPoints[hoveredLoadIdx].cpu}%`
                : `Шыңдық мән: ${maxQps} QPS`}
            </div>
          </div>

          <div className="relative w-full overflow-hidden">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-48 overflow-visible">
              <defs>
                <linearGradient id="loadAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = chartH - padY - ratio * (chartH - padY * 2);
                return (
                  <g key={ratio}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={chartW - padX}
                      y2={y}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-[#242A35]"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={4}
                      y={y + 3}
                      className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                    >
                      {Math.round(maxQps * ratio)}
                    </text>
                  </g>
                );
              })}

              <path d={areaPath} fill="url(#loadAreaGrad)" />
              <path
                d={linePath}
                fill="none"
                stroke="#0EA5E9"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {loadPoints.map((pt, idx) => (
                <g
                  key={pt.time}
                  onMouseEnter={() => setHoveredLoadIdx(idx)}
                  onMouseLeave={() => setHoveredLoadIdx(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={hoveredLoadIdx === idx ? 5 : 3}
                    className="fill-sky-500 stroke-white dark:stroke-[#171B22]"
                    strokeWidth="1.5"
                  />
                  <text
                    x={pt.x}
                    y={chartH - 2}
                    textAnchor="middle"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                  >
                    {pt.time}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* Chart 2: Connections Statistics */}
        <div className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Қосылымдар статистикасы
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Сағаттық белсенді сессиялар
                </p>
              </div>
              <span className="text-xs font-mono text-cyan-600 dark:text-cyan-400 tabular-nums">
                {hoveredConnIdx !== null
                  ? `${connSeries[hoveredConnIdx].time}: ${connSeries[hoveredConnIdx].connections}`
                  : `Макс: ${metrics.maxConnections}`}
              </span>
            </div>

            <div className="flex items-end justify-between gap-2 h-36 pt-4 px-1">
              {connSeries.map((item, idx) => {
                const heightPct = Math.max(10, Math.round((item.connections / maxConn) * 100));
                const isSelected = hoveredConnIdx === idx;
                return (
                  <div
                    key={item.time}
                    onMouseEnter={() => setHoveredConnIdx(idx)}
                    onMouseLeave={() => setHoveredConnIdx(null)}
                    className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end cursor-pointer"
                  >
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {item.connections}
                    </span>
                    <div className="w-full max-w-[26px] bg-slate-100 dark:bg-[#1E242E] rounded-t-sm h-full flex items-end overflow-hidden">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t-sm transition-colors ${
                          isSelected ? 'bg-cyan-400' : 'bg-sky-500/80'
                        }`}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                      {item.time.slice(0, 2)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-[#242A35] flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>Ағымдағы: {metrics.threadsConnected}</span>
            <span>Жүгіртілуде: {metrics.threadsRunning}</span>
            <span>Шектеу: {metrics.maxConnections}</span>
          </div>
        </div>
      </div>

      {/* Bottom Row: Database Sizes Chart & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Database Sizes */}
        <div className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Дерекқорлардың көлемі
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Деректер мен индекстер алатын дискілік көлем (MB)
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Барлығы: {totalDbMb.toFixed(1)} MB
            </span>
          </div>

          <div className="space-y-3">
            {databases.slice(0, 6).map((db) => {
              const pct = Math.max(3, Math.round((db.sizeMb / maxDbMb) * 100));
              return (
                <div key={db.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-medium text-slate-800 dark:text-slate-200 truncate">
                        {db.name}
                      </span>
                      <span className="text-slate-400 dark:text-slate-500 tabular-nums">
                        · {db.tableCount} кесте
                      </span>
                    </div>
                    <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                      {db.sizeMb.toFixed(1)} MB
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#1E242E] overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-500"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="rounded-xl border border-slate-200 dark:border-[#242A35] bg-white dark:bg-[#171B22] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Соңғы әрекеттер журналы
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Әкімшілендіру оқиғалары мен орындалған пәрмендер
              </p>
            </div>
            <ShieldCheck className="w-4 h-4 text-sky-500" />
          </div>

          <div className="divide-y divide-slate-200 dark:divide-[#242A35]">
            {activities.slice(0, 6).map((act) => (
              <div key={act.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-900 dark:text-slate-100">
                    <span>{act.title}</span>
                    <span className="text-slate-400 dark:text-slate-500 font-normal">· {act.actor}</span>
                  </div>
                  <div className="mt-1 text-xs font-mono text-slate-600 dark:text-slate-400 truncate">
                    {act.detail}
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                  {act.timestamp}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
