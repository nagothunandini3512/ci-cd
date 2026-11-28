import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Layout } from '../../components/Layout';
import { DataTable, DataTableColumn } from '../../components/DataTable';
import { DeploymentOutcomeIndicator } from '../../components/cd/GitOpsStatusBadge';
import { useGitOps } from '../../context/GitOpsContext';
import { GitOpsDeploymentRecord } from '../../types/gitops';
import { formatDuration, formatTimestamp } from '../../utils/formatters';

export const GitOpsDeploymentHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { gitops } = useGitOps();

  const [search, setSearch] = useState('');
  const [envFilter, setEnvFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [triggerFilter, setTriggerFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gitops.deployments.filter((d) => {
      if (envFilter !== 'all' && d.environmentId !== envFilter) return false;
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (triggerFilter !== 'all' && d.triggerSource !== triggerFilter) return false;
      if (!q) return true;
      return (
        d.applicationName.toLowerCase().includes(q) ||
        d.clusterName.toLowerCase().includes(q) ||
        d.revision.toLowerCase().includes(q) ||
        d.actor.toLowerCase().includes(q)
      );
    });
  }, [envFilter, gitops.deployments, search, statusFilter, triggerFilter]);

  const columns: DataTableColumn<GitOpsDeploymentRecord>[] = [
    {
      key: 'app',
      header: 'Application',
      sortable: true,
      sortValue: (d) => d.applicationName,
      render: (d) => (
        <div>
          <div className="font-semibold text-white">{d.applicationName}</div>
          <div className="text-[11px] font-mono text-[#8C96AA]">
            {d.clusterName} / {d.namespace}
          </div>
        </div>
      ),
    },
    {
      key: 'env',
      header: 'Environment',
      render: (d) => <span className="text-xs text-[#D5DAE6]">{d.environmentName}</span>,
    },
    {
      key: 'rev',
      header: 'Revision / Tag',
      render: (d) => (
        <div className="font-mono text-xs">
          <span className="text-[#38C6F4] tabular-nums">{d.revision}</span>
          {d.imageTag && <span className="text-[#8C96AA] ml-1.5">({d.imageTag})</span>}
        </div>
      ),
    },
    {
      key: 'trigger',
      header: 'Trigger Source',
      render: (d) => (
        <div>
          <div className="text-xs text-[#E6E9F0]">{d.triggerSource}</div>
          <div className="text-[11px] text-[#8C96AA]">{d.actor}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (d) => <DeploymentOutcomeIndicator status={d.status} />,
    },
    {
      key: 'duration',
      header: 'Duration',
      align: 'right',
      render: (d) => (
        <span className="font-mono text-xs text-[#C8D0E0] tabular-nums">
          {formatDuration(d.durationMs)}
        </span>
      ),
    },
    {
      key: 'started',
      header: 'Timestamp',
      align: 'right',
      render: (d) => (
        <span className="font-mono text-[11px] text-[#8C96AA] tabular-nums">
          {formatTimestamp(d.startedAt)}
        </span>
      ),
    },
  ];

  return (
    <Layout breadcrumbs={[{ label: 'CD (GitOps)', to: '/cd' }, { label: 'Deployment History' }]}>
      <div className="space-y-5">
        {gitops.deployments.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6B768C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search app, cluster, revision, actor..."
                className="pl-9 pr-3 py-2 w-72 rounded-md border border-[#252C3D] bg-[#121620] text-xs text-white placeholder-[#6B768C]"
              />
            </div>

            <select
              value={envFilter}
              onChange={(e) => setEnvFilter(e.target.value)}
              className="rounded-md border border-[#252C3D] bg-[#121620] px-3 py-2 text-xs text-white"
            >
              <option value="all">All Environments</option>
              {gitops.environments.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-md border border-[#252C3D] bg-[#121620] px-3 py-2 text-xs text-white"
            >
              <option value="all">All Statuses</option>
              <option value="Succeeded">Succeeded</option>
              <option value="InProgress">Reconciling</option>
              <option value="Failed">Failed</option>
            </select>

            <select
              value={triggerFilter}
              onChange={(e) => setTriggerFilter(e.target.value)}
              className="rounded-md border border-[#252C3D] bg-[#121620] px-3 py-2 text-xs text-white"
            >
              <option value="all">All Triggers</option>
              <option value="Manual Sync">Manual Sync</option>
              <option value="Auto Sync">Auto Sync</option>
              <option value="CI-to-CD Trigger">CI-to-CD Trigger</option>
              <option value="Rollback">Rollback</option>
              <option value="ApplicationSet">ApplicationSet</option>
            </select>
          </div>
        )}

        <DataTable
          data={filtered}
          columns={columns}
          rowKey={(d) => d.id}
          onRowClick={(d) => navigate(`/cd/applications/${d.applicationId}`)}
          emptyTitle="No deployments yet"
          emptyDescription="Deployment history will appear after your applications are synchronized."
        />
      </div>
    </Layout>
  );
};
