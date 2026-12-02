import { AlertTriangle, CheckCircle2, Settings2 } from 'lucide-react';
import type { ConnectionStatus } from '../types/mysql';

interface ConnectionNoticeProps {
  connection: ConnectionStatus;
  onOpenSettings: () => void;
  compact?: boolean;
}

export function ConnectionNotice({ connection, onOpenSettings, compact = false }: ConnectionNoticeProps) {
  if (connection.connected) {
    if (compact) return null;
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/5 text-xs">
        <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            Тікелей MySQL қосылымы белсенді: <span className="font-mono font-medium">{connection.user}@{connection.host}:{connection.port}</span>
            {connection.serverVersion ? ` · Нұсқасы: ${connection.serverVersion}` : ''}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:underline whitespace-nowrap shrink-0"
        >
          Қосылым баптаулары
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 text-xs">
      <div className="flex items-start sm:items-center gap-2.5 text-amber-800 dark:text-amber-200">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0 text-amber-600 dark:text-amber-400" />
        <div>
          <span className="font-medium">MySQL серверіне қосылмаған:</span>{' '}
          <span className="text-amber-700 dark:text-amber-300/90">
            {connection.error || 'Белсенді сервер қосылымы орнатылмаған. Анықтамалық SQL құрылымдары мен параметрлер көрсетілуде.'}
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={onOpenSettings}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-medium transition-colors whitespace-nowrap shrink-0"
      >
        <Settings2 className="w-3.5 h-3.5" />
        <span>Қосылымды баптау</span>
      </button>
    </div>
  );
}
