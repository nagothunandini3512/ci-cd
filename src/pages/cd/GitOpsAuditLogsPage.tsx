import React, { useMemo, useState } from 'react';
import { Download, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Layout } from '../../components/Layout';
import { DataTable, DataTableColumn } from '../../components/DataTable';
import { useGitOps } from '../../context/GitOpsContext';
import { GitOpsAuditCategory, GitOpsAuditLog } from '../../types/gitops';
import { downloadTextFile, formatTimestamp } from '../../utils/formatters';

const CATEGORIES: GitOpsAuditCategory[] = [
  'Application',
  'ApplicationSet',
  'Environment',
  'Cluster',
  'Repository',
  'Project',
  'Registry',
  'CI-to-CD',
  'Security',
];

export const GitOpsAuditLogsPage: React.FC = () => {
  const { gitops } = useGitOps();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GitOpsAuditCategory>('all');
  const [outcomeFilter, setOutcomeFilter] = useState<'all' | GitOpsAuditLog['outcome']>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gitops.auditLogs.filter((log) => {
      if (categoryFilter !== 'all' && log.category !== categoryFilter) return false;
      if (outcomeFilter !== 'all' && log.outcome !== outcomeFilter) return false;
      if (!q) return true;
      return (
        log.actor.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.target.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, gitops.auditLogs, outcomeFilter, search]);

  const columns: DataTableColumn<GitOpsAuditLog>[] = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      sortable: true,
      sortValue: (l) => l.timestamp,
      render: (l) => (
        <span className="font-mono text-[11px] text-[#8C96AA] tabular-nums whitespace-nowrap">
          {formatTimestamp(l.timestamp)}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (l) => <span className="font-semibold text-white whitespace-nowrap">{l.actor}</span>,
    },
    {
      key: 'category',
      header: 'Category',
      render: (l) => <span className="font-mono text-xs text-[#38C6F4]">{l.category}</span>,
    },
    {
      key: 'action',
      header: 'Action & Target',
      render: (l) => (
        <div>
          <div className="text-xs text-white">
            {l.action} · <span className="font-mono text-[#38C6F4]">{l.target}</span>
          </div>
          <div className="text-[11px] text-[#8C96AA] mt-0.5">{l.details}</div>
        </div>
      ),
    },
    {
      key: 'outcome',
      header: 'Outcome',
      align: 'right',
      render: (l) =>
        l.outcome === 'Allowed' ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400 whitespace-nowrap">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Allowed</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-400 whitespace-nowrap">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>{l.outcome}</span>
          </span>
        ),
    },
  ];

  return (
    <Layout
      breadcrumbs={[{ label: 'CD (GitOps)', to: '/cd' }, { label: 'Audit Logs' }]}
      headerActions={
        <button
          type="button"
          onClick={() =>
            downloadTextFile(
              'gitops-audit-logs.json',
              JSON.stringify(filtered, null, 2),
              'application/json'
            )
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#283145] bg-[#151A26] hover:bg-[#1C2333] text-xs font-medium text-[#D5DAE6] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Audit JSON</span>
        </button>
      }
    >
      <div className="space-y-5">
        {gitops.auditLogs.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6B768C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search actor, action, target, policy details..."
                className="pl-9 pr-3 py-2 w-80 rounded-md border border-[#252C3D] bg-[#121620] text-xs text-white placeholder-[#6B768C]"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | GitOpsAuditCategory)}
              className="rounded-md border border-[#252C3D] bg-[#121620] px-3 py-2 text-xs text-white"
            >
              <option value="all">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={outcomeFilter}
              onChange={(e) =>
                setOutcomeFilter(e.target.value as 'all' | GitOpsAuditLog['outcome'])
              }
              className="rounded-md border border-[#252C3D] bg-[#121620] px-3 py-2 text-xs text-white"
            >
              <option value="all">All Outcomes</option>
              <option value="Allowed">Allowed</option>
              <option value="Blocked">Blocked (Tenant Isolation)</option>
              <option value="Failed">Failed</option>
            </select>
          </div>
        )}

        <DataTable
          data={filtered}
          columns={columns}
          rowKey={(l) => l.id}
          emptyTitle="No activity recorded"
          emptyDescription="GitOps activity will appear here as you configure and manage resources."
        />
      </div>
    </Layout>
  );
};
