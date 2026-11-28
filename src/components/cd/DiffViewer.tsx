import React, { useMemo } from 'react';
import { computeLineDiff } from '../../services/gitops/argoYamlGenerator';

interface DiffViewerProps {
  liveYaml: string;
  desiredYaml: string;
  resourceLabel?: string;
}

export const DiffViewer: React.FC<DiffViewerProps> = ({
  liveYaml,
  desiredYaml,
  resourceLabel,
}) => {
  const diffLines = useMemo(
    () => computeLineDiff(liveYaml, desiredYaml),
    [desiredYaml, liveYaml]
  );

  const hasChanges = diffLines.some((l) => l.type !== 'equal');
  const addedCount = diffLines.filter((l) => l.type === 'added').length;
  const removedCount = diffLines.filter((l) => l.type === 'removed').length;

  return (
    <div className="rounded-lg border border-[#232836] bg-[#0D1017] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[#232836] bg-[#141822] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-mono text-[#E6E9F0] font-medium">
            {resourceLabel || 'Live Cluster vs Desired Git State'}
          </span>
          {hasChanges ? (
            <span className="text-[11px] font-mono tabular-nums text-[#9BA5BA]">
              <span className="text-emerald-400">+{addedCount}</span>
              {' / '}
              <span className="text-rose-400">-{removedCount}</span>
            </span>
          ) : (
            <span className="text-[11px] text-emerald-400">In Sync (No diff)</span>
          )}
        </div>
        <div className="flex items-center gap-4 text-[11px] text-[#8C96AA]">
          <span>Left: Live Cluster</span>
          <span>Right: Desired Git Revision</span>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[520px] overflow-y-auto font-mono text-xs leading-5">
        {diffLines.map((line, idx) => {
          const rowClass =
            line.type === 'added'
              ? 'bg-emerald-950/35 text-emerald-200'
              : line.type === 'removed'
              ? 'bg-rose-950/35 text-rose-200'
              : 'text-[#A9B3C9] hover:bg-[#141924]';
          const marker = line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ';
          const markerColor =
            line.type === 'added'
              ? 'text-emerald-400'
              : line.type === 'removed'
              ? 'text-rose-400'
              : 'text-[#4B5468]';

          return (
            <div key={idx} className={`flex items-stretch border-b border-[#141822]/60 ${rowClass}`}>
              <span className="w-11 shrink-0 px-2 py-0.5 text-right text-[11px] text-[#556078] select-none tabular-nums border-r border-[#1C2130]">
                {line.lineNumberLeft ?? ''}
              </span>
              <span className="w-11 shrink-0 px-2 py-0.5 text-right text-[11px] text-[#556078] select-none tabular-nums border-r border-[#1C2130]">
                {line.lineNumberRight ?? ''}
              </span>
              <span className={`w-6 shrink-0 text-center py-0.5 select-none font-bold ${markerColor}`}>
                {marker}
              </span>
              <pre className="flex-1 px-3 py-0.5 whitespace-pre">{line.text}</pre>
            </div>
          );
        })}
      </div>
    </div>
  );
};
