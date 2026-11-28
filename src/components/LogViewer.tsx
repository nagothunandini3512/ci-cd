import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, Search, Terminal } from 'lucide-react';
import { LogEntry } from '../types/cicd';
import { downloadTextFile } from '../utils/formatters';

interface LogViewerProps {
  logs: LogEntry[];
  title?: string;
  filename?: string;
}

export const LogViewer: React.FC<LogViewerProps> = ({
  logs,
  title = 'Execution Console',
  filename = 'execution.log',
}) => {
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<'ALL' | LogEntry['level']>('ALL');
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const filteredLogs = logs.filter((entry) => {
    const matchesLevel = levelFilter === 'ALL' || entry.level === levelFilter;
    const matchesSearch =
      !search.trim() || entry.message.toLowerCase().includes(search.toLowerCase());
    return matchesLevel && matchesSearch;
  });

  useEffect(() => {
    if (autoScroll && endRef.current) {
      endRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [autoScroll, filteredLogs.length]);

  const rawText = filteredLogs
    .map((l) => `[${l.timestamp}] [${l.level}] ${l.message}`)
    .join('\n');

  const levelColor = (lvl: LogEntry['level']) => {
    switch (lvl) {
      case 'ERROR':
        return 'text-rose-400';
      case 'WARN':
        return 'text-amber-400';
      case 'CMD':
        return 'text-[#38C6F4]';
      case 'SUCCESS':
        return 'text-emerald-400';
      default:
        return 'text-[#94A0B8]';
    }
  };

  return (
    <div className="rounded-lg border border-[#232836] bg-[#0B0E15] overflow-hidden flex flex-col">
      {/* Toolbar */}
      <div className="px-4 py-2.5 border-b border-[#1E2332] bg-[#131722] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-[#38C6F4]" />
          <span className="text-xs font-semibold text-white">{title}</span>
          <span className="text-[11px] font-mono text-[#7B859C] tabular-nums">
            ({filteredLogs.length} lines)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6B768C] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search logs..."
              className="pl-8 pr-2.5 py-1 rounded bg-[#0B0D12] border border-[#272E40] focus:border-[#00ADE4] focus:outline-none text-xs text-white w-44"
            />
          </div>

          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value as any)}
            className="px-2.5 py-1 rounded bg-[#0B0D12] border border-[#272E40] text-xs text-[#D5DAE6]"
          >
            <option value="ALL">All Levels</option>
            <option value="CMD">CMD</option>
            <option value="INFO">INFO</option>
            <option value="WARN">WARN</option>
            <option value="ERROR">ERROR</option>
            <option value="SUCCESS">SUCCESS</option>
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-[#9BA5BA] px-2 cursor-pointer">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
            />
            <span>Auto-scroll</span>
          </label>

          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(rawText);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1600);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#283044] bg-[#181E2B] hover:bg-[#21293C] text-xs text-[#D5DAE6]"
          >
            <Copy className="w-3 h-3" />
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={() => downloadTextFile(filename, rawText)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#283044] bg-[#181E2B] hover:bg-[#21293C] text-xs text-[#D5DAE6]"
          >
            <Download className="w-3 h-3" />
            <span>Download</span>
          </button>
        </div>
      </div>

      {/* Terminal Output */}
      <div className="p-4 font-mono text-xs leading-6 max-h-[380px] overflow-y-auto space-y-0.5">
        {filteredLogs.length === 0 ? (
          <div className="text-[#6B768C] py-8 text-center">
            No log lines available for the selected filter.
          </div>
        ) : (
          filteredLogs.map((entry, idx) => (
            <div key={idx} className="flex items-start gap-3 hover:bg-[#141925] px-2 rounded">
              <span className="text-[#4B556B] select-none w-7 text-right shrink-0 tabular-nums">
                {idx + 1}
              </span>
              <span className="text-[#6B768C] shrink-0 tabular-nums">{entry.timestamp}</span>
              <span className={`w-16 shrink-0 font-semibold ${levelColor(entry.level)}`}>
                [{entry.level}]
              </span>
              <span
                className={`break-all ${
                  entry.level === 'ERROR'
                    ? 'text-rose-300'
                    : entry.level === 'CMD'
                    ? 'text-white font-medium'
                    : 'text-[#D5DAE6]'
                }`}
              >
                {entry.message}
              </span>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
    </div>
  );
};
