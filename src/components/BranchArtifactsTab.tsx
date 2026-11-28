import React, { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Package } from 'lucide-react';
import {
  ArtifactItem,
  BranchPublishedArtifact,
  PipelineExecution,
} from '../types/cicd';
import { formatRelativeTime } from '../utils/formatters';

interface BranchArtifactsTabProps {
  branchName: string;
  pipelineId: string;
  executions: PipelineExecution[];
  globalArtifacts: ArtifactItem[];
  onNavigateToExecution: (execId: string) => void;
}

export const BranchArtifactsTab: React.FC<BranchArtifactsTabProps> = ({
  branchName,
  pipelineId,
  executions,
  globalArtifacts,
  onNavigateToExecution,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const artifacts = useMemo<BranchPublishedArtifact[]>(() => {
    const map = new Map<string, BranchPublishedArtifact>();

    for (const exec of executions) {
      for (const art of exec.publishedArtifacts || []) {
        if (art.branch === branchName) {
          map.set(`${art.name}:${art.version}:${art.buildNumber}`, art);
        }
      }
    }

    for (const g of globalArtifacts) {
      if (g.pipelineId === pipelineId && g.branch === branchName) {
        const key = `${g.name}:${g.version}:${g.buildNumber || 0}`;
        if (!map.has(key)) {
          map.set(key, {
            id: g.id,
            name: g.name,
            version: g.version,
            type: g.artifactType || g.registryType,
            repository: g.repository || g.registryType,
            buildNumber: g.buildNumber || 0,
            executionId: g.executionId,
            branch: branchName,
            size: g.size,
            digest: g.digest,
            pullCommand: g.pullCommand,
            createdAt: g.createdAt,
          });
        }
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [executions, globalArtifacts, pipelineId, branchName]);

  if (artifacts.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto rounded-xl border border-[#232836] bg-[#121620] p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-lg bg-[#161D2C] border border-[#263147] flex items-center justify-center mx-auto">
            <Package className="w-5 h-5 text-[#38C6F4]" />
          </div>
          <h3 className="text-sm font-semibold text-white">
            No artifacts published for branch "{branchName}"
          </h3>
          <p className="text-xs text-[#8C96AA] max-w-md mx-auto leading-relaxed">
            Artifacts published by Docker, Nexus (Maven/Gradle), npm, Python, or generic artifact steps on branch "{branchName}" will appear here after execution.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[#8C96AA]">
          Showing <span className="font-mono text-white font-semibold">{artifacts.length}</span>{' '}
          published artifact(s) for branch{' '}
          <span className="font-mono text-[#38C6F4]">{branchName}</span>
        </div>
      </div>

      <div className="rounded-xl border border-[#232836] bg-[#121620] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1E2332] bg-[#151A26] text-[11px] uppercase tracking-wider text-[#7B859C]">
                <th className="py-3 px-4 font-semibold">Artifact Name</th>
                <th className="py-3 px-4 font-semibold">Version</th>
                <th className="py-3 px-4 font-semibold">Type</th>
                <th className="py-3 px-4 font-semibold">Repository</th>
                <th className="py-3 px-4 font-semibold">Build #</th>
                <th className="py-3 px-4 font-semibold">Published</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A202D] text-xs">
              {artifacts.map((art) => (
                <tr key={art.id} className="hover:bg-[#161B28] transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2">
                      <Package className="w-3.5 h-3.5 text-[#38C6F4] shrink-0" />
                      <div>
                        <div className="font-mono font-semibold text-white">{art.name}</div>
                        {art.size && (
                          <div className="text-[11px] text-[#7B859C] font-mono">{art.size}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-[#38C6F4]">{art.version}</td>
                  <td className="py-3.5 px-4 text-[#C8D0E0]">{art.type}</td>
                  <td className="py-3.5 px-4 font-mono text-[#9BA5BA]">{art.repository}</td>
                  <td className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() => onNavigateToExecution(art.executionId)}
                      className="inline-flex items-center gap-1 font-mono text-[#38C6F4] hover:underline cursor-pointer tabular-nums"
                    >
                      <span>#{art.buildNumber}</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-[#8C96AA] whitespace-nowrap">
                    {formatRelativeTime(art.createdAt)}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {art.pullCommand && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(art.pullCommand || '');
                          setCopiedId(art.id);
                          window.setTimeout(() => setCopiedId(null), 1600);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#283044] bg-[#161B26] hover:bg-[#1E2535] text-xs text-[#D5DAE6] cursor-pointer"
                        title={art.pullCommand}
                      >
                        {copiedId === art.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy Pull Cmd</span>
                          </>
                        )}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
