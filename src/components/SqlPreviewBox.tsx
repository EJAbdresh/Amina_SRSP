import { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';

interface SqlPreviewBoxProps {
  title?: string;
  sql: string;
  onCopy?: () => void;
}

export function SqlPreviewBox({ title = 'Генерацияланған SQL пәрмені', sql, onCopy }: SqlPreviewBoxProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      onCopy?.();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 dark:border-[#242A35] bg-slate-50 dark:bg-[#0D1015] overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200 dark:border-[#242A35] bg-slate-100/70 dark:bg-[#141820]">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400">
          <Terminal className="w-3.5 h-3.5 text-sky-500" />
          <span>{title}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1E2530] transition-colors whitespace-nowrap shrink-0"
        >
          {copied ? (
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
      <pre className="p-3.5 text-xs leading-relaxed font-mono text-sky-700 dark:text-sky-300 overflow-x-auto whitespace-pre-wrap break-all">
        {sql}
      </pre>
    </div>
  );
}
