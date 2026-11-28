import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  LayoutGrid,
  Layers,
  Link2,
  List,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { Layout } from '../../components/Layout';
import { DataTable, DataTableColumn } from '../../components/DataTable';
import {
  HealthStatusIndicator,
  SyncStatusIndicator,
} from '../../components/cd/GitOpsStatusBadge';
import { CreateApplicationWizard } from '../../components/cd/CreateApplicationWizard';
import { CiToCdIntegrationModal } from '../../components/cd/CiToCdIntegrationModal';
import { useGitOps } from '../../context/GitOpsContext';
import { GitOpsApplication } from '../../types/gitops';
import { formatRelativeTime } from '../../utils/formatters';

export const GitOpsApplicationsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { gitops, syncApplication, refreshApplication } = useGitOps();

  const [viewMode, setViewMode] = useState<'cards' | 'table' | 'grouped'>('cards');
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [envFilter, setEnvFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState('all');
  const [syncFilter, setSyncFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [prereqModalOpen, setPrereqModalOpen] = useState(false);
  const [ciToCdOpen, setCiToCdOpen] = useState(false);

  const hasRepo = gitops.repositories.length > 0;
  const hasCluster = gitops.clusters.length > 0;
  const hasEnv = gitops.environments.length > 0;
  const prerequisitesMet = hasRepo && hasCluster && hasEnv;

  const handleAttemptCreate = () => {
    if (!prerequisitesMet) {
      setPrereqModalOpen(true);
      return;
    }
    setCreateOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      if (prerequisitesMet) {
        setCreateOpen(true);
      } else {
        setPrereqModalOpen(true);
      }
      setSearchParams({}, { replace: true });
    }
  }, [prerequisitesMet, searchParams, setSearchParams]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gitops.applications.filter((app) => {
      if (projectFilter !== 'all' && app.projectId !== projectFilter) return false;
      if (envFilter !== 'all' && app.environmentId !== envFilter) return false;
      if (healthFilter !== 'all' && app.healthStatus !== healthFilter) return false;
      if (syncFilter !== 'all' && app.syncStatus !== syncFilter) return false;
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.microserviceGroup.toLowerCase().includes(q) ||
        app.namespace.toLowerCase().includes(q)
      );
    });
  }, [envFilter, gitops.applications, healthFilter, projectFilter, search, syncFilter]);

  const groupedByMicroservice = useMemo(() => {
    const map = new Map<string, GitOpsApplication[]>();
    for (const app of filteredApps) {
      const key = app.microserviceGroup || app.name;
      const list = map.get(key) || [];
      list.push(app);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [filteredApps]);

  const columns: DataTableColumn<GitOpsApplication>[] = [
    {
      key: 'name',
      header: 'Application',
      sortable: true,
      sortValue: (a) => a.name,
      render: (a) => (
        <div>
          <div className="font-semibold text-white">{a.name}</div>
          <div className="text-[11px] text-[#8C96AA] mt-0.5">
            {a.sourceType}
            {a.managedByApplicationSetName ? ` · AppSet: ${a.managedByApplicationSetName}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'env',
      header: 'Environment & Cluster',
      render: (a) => {
        const env = gitops.environments.find((e) => e.id === a.environmentId);
        const cl = gitops.clusters.find((c) => c.id === a.clusterId);
        return (
          <div>
            <div className="text-xs text-[#E6E9F0]">{env?.name || '—'}</div>
            <div className="text-[11px] font-mono text-[#8C96AA]">
              {cl?.name || '—'} / {a.namespace}
            </div>
          </div>
        );
      },
    },
    {
      key: 'health',
      header: 'Health',
      render: (a) => <HealthStatusIndicator status={a.healthStatus} />,
    },
    {
      key: 'sync',
      header: 'Sync',
      render: (a) => <SyncStatusIndicator status={a.syncStatus} />,
    },
    {
      key: 'rev',
      header: 'Revision',
      render: (a) => (
        <span className="font-mono text-xs text-[#C8D0E0] tabular-nums">{a.currentRevision}</span>
      ),
    },
    {
      key: 'synced',
      header: 'Last Synced',
      render: (a) => (
        <span className="text-xs text-[#8C96AA] tabular-nums">
          {formatRelativeTime(a.lastSyncedAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (a) => (
        <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => syncApplication(a.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#273147] bg-[#161D2C] hover:bg-[#1E283D] text-[11px] font-medium text-[#38C6F4] cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Sync</span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <Layout
      breadcrumbs={[{ label: 'CD (GitOps)', to: '/cd' }, { label: 'Applications' }]}
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/cd')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#283145] bg-[#151A26] hover:bg-[#1C2333] text-xs font-medium text-[#D5DAE6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Overview</span>
          </button>
          {gitops.applications.length > 0 && (
            <button
              type="button"
              onClick={() => setCiToCdOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#283145] bg-[#151A26] hover:bg-[#1C2333] text-xs font-medium text-[#D5DAE6] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5 text-[#38C6F4]" />
              <span>CI-to-CD Linking</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleAttemptCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Application</span>
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {gitops.applications.length === 0 ? (
          <div className="rounded-lg border border-[#232836] bg-[#121620] px-6 py-14 text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-[#192030] border border-[#273147] flex items-center justify-center mx-auto">
              <Layers className="w-5 h-5 text-[#38C6F4]" />
            </div>
            <h2 className="text-base font-semibold text-white">No GitOps applications yet</h2>
            <p className="text-xs text-[#9BA5BA] max-w-md mx-auto">
              Create your first GitOps application by selecting a deployment source and destination.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={handleAttemptCreate}
                className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold cursor-pointer"
              >
                Create Application
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#6B768C] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search applications or namespaces..."
                    className="pl-9 pr-3 py-2 w-64 rounded-md border border-[#252C3D] bg-[#121620] text-xs text-white placeholder-[#6B768C]"
                  />
                </div>

                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="rounded-md border border-[#252C3D] bg-[#121620] px-2.5 py-2 text-xs text-white"
                >
                  <option value="all">All Projects</option>
                  {gitops.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                  {gitops.applications.some((a) => a.projectId === 'default') && (
                    <option value="default">default</option>
                  )}
                </select>

                <select
                  value={envFilter}
                  onChange={(e) => setEnvFilter(e.target.value)}
                  className="rounded-md border border-[#252C3D] bg-[#121620] px-2.5 py-2 text-xs text-white"
                >
                  <option value="all">All Environments</option>
                  {gitops.environments.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>

                <select
                  value={healthFilter}
                  onChange={(e) => setHealthFilter(e.target.value)}
                  className="rounded-md border border-[#252C3D] bg-[#121620] px-2.5 py-2 text-xs text-white"
                >
                  <option value="all">All Health</option>
                  <option value="Healthy">Healthy</option>
                  <option value="Progressing">Progressing</option>
                  <option value="Degraded">Degraded</option>
                </select>

                <select
                  value={syncFilter}
                  onChange={(e) => setSyncFilter(e.target.value)}
                  className="rounded-md border border-[#252C3D] bg-[#121620] px-2.5 py-2 text-xs text-white"
                >
                  <option value="all">All Sync</option>
                  <option value="Synced">Synced</option>
                  <option value="OutOfSync">OutOfSync</option>
                </select>
              </div>

              {/* View Mode Toggle */}
              <div className="flex items-center rounded-md border border-[#252C3D] bg-[#121620] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded cursor-pointer ${
                    viewMode === 'cards' ? 'bg-[#1D2538] text-[#38C6F4] font-medium' : 'text-[#8C96AA]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded cursor-pointer ${
                    viewMode === 'table' ? 'bg-[#1D2538] text-[#38C6F4] font-medium' : 'text-[#8C96AA]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>Table</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grouped')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded cursor-pointer ${
                    viewMode === 'grouped'
                      ? 'bg-[#1D2538] text-[#38C6F4] font-medium'
                      : 'text-[#8C96AA]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Grouped</span>
                </button>
              </div>
            </div>

            {filteredApps.length === 0 ? (
              <div className="rounded-lg border border-[#232836] bg-[#121620] px-6 py-12 text-center space-y-3">
                <div className="text-sm font-semibold text-white">
                  No applications match the active filters
                </div>
                <p className="text-xs text-[#8C96AA]">
                  Clear search or filter selections to view your configured applications.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setProjectFilter('all');
                    setEnvFilter('all');
                    setHealthFilter('all');
                    setSyncFilter('all');
                  }}
                  className="px-3.5 py-1.5 rounded-md border border-[#283145] bg-[#151A26] hover:bg-[#1C2333] text-xs font-medium text-[#D5DAE6] cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <>
                {/* Cards View */}
                {viewMode === 'cards' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredApps.map((app) => {
                      const env = gitops.environments.find((e) => e.id === app.environmentId);
                      const cl = gitops.clusters.find((c) => c.id === app.clusterId);
                      return (
                        <div
                          key={app.id}
                          onClick={() => navigate(`/cd/applications/${app.id}`)}
                          className="rounded-lg border border-[#232836] bg-[#121620] hover:border-[#37435F] p-4 space-y-3 cursor-pointer transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white truncate">{app.name}</div>
                              <div className="text-[11px] text-[#8C96AA] mt-0.5 truncate">
                                {env?.name || '—'} · {cl?.name || '—'}
                              </div>
                            </div>
                            <span className="text-[11px] font-mono text-[#38C6F4] shrink-0">
                              {app.sourceType}
                            </span>
                          </div>

                          <p className="text-xs text-[#9BA5BA] line-clamp-2">
                            {app.description || 'GitOps application managed by centralized Argo CD.'}
                          </p>

                          <div className="flex items-center justify-between pt-2 border-t border-[#1E2434]">
                            <HealthStatusIndicator status={app.healthStatus} />
                            <SyncStatusIndicator status={app.syncStatus} />
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-[#7B859C] pt-1">
                            <span className="font-mono truncate">
                              ns: {app.namespace} · rev: {app.currentRevision}
                            </span>
                            <div
                              className="flex items-center gap-1.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => refreshApplication(app.id)}
                                className="px-2 py-1 rounded border border-[#252D40] bg-[#161B26] hover:text-white text-[#9BA5BA] cursor-pointer"
                              >
                                Refresh
                              </button>
                              <button
                                type="button"
                                onClick={() => syncApplication(app.id)}
                                className="px-2.5 py-1 rounded bg-[#0278D5]/20 border border-[#0278D5]/40 hover:bg-[#0278D5]/30 text-[#38C6F4] font-medium cursor-pointer"
                              >
                                Sync
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Table View */}
                {viewMode === 'table' && (
                  <DataTable
                    data={filteredApps}
                    columns={columns}
                    rowKey={(a) => a.id}
                    onRowClick={(a) => navigate(`/cd/applications/${a.id}`)}
                    emptyTitle="No GitOps applications yet"
                    emptyDescription="Create your first GitOps application by selecting a deployment source and destination."
                    emptyAction={
                      <button
                        type="button"
                        onClick={handleAttemptCreate}
                        className="px-4 py-2 rounded-md bg-[#0278D5] text-white text-xs font-semibold cursor-pointer"
                      >
                        Create Application
                      </button>
                    }
                  />
                )}

                {/* Grouped by Microservice / Environment View */}
                {viewMode === 'grouped' && (
                  <div className="space-y-4">
                    {groupedByMicroservice.map(([group, apps]) => (
                      <div
                        key={group}
                        className="rounded-lg border border-[#232836] bg-[#121620] overflow-hidden"
                      >
                        <div className="px-4 py-3 border-b border-[#232836] bg-[#141925] flex items-center justify-between">
                          <div className="text-xs font-bold text-white">
                            Microservice: <span className="text-[#38C6F4] font-mono">{group}</span>
                          </div>
                          <span className="text-[11px] text-[#8C96AA] tabular-nums">
                            {apps.length} environment deployment{apps.length === 1 ? '' : 's'}
                          </span>
                        </div>
                        <div className="divide-y divide-[#1E2332]">
                          {apps.map((app) => {
                            const env = gitops.environments.find((e) => e.id === app.environmentId);
                            const cl = gitops.clusters.find((c) => c.id === app.clusterId);
                            return (
                              <div
                                key={app.id}
                                onClick={() => navigate(`/cd/applications/${app.id}`)}
                                className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#171D2B] cursor-pointer"
                              >
                                <div>
                                  <div className="text-xs font-semibold text-white">
                                    {env?.name || 'Env'} · <span className="text-[#38C6F4]">{app.name}</span>
                                  </div>
                                  <div className="text-[11px] font-mono text-[#8C96AA] mt-0.5">
                                    {cl?.name || '—'} / {app.namespace} · rev {app.currentRevision}
                                  </div>
                                </div>
                                <div className="flex items-center gap-4">
                                  <HealthStatusIndicator status={app.healthStatus} />
                                  <SyncStatusIndicator status={app.syncStatus} />
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      syncApplication(app.id);
                                    }}
                                    className="px-2.5 py-1 rounded border border-[#273147] bg-[#161D2C] text-[11px] text-[#38C6F4] cursor-pointer"
                                  >
                                    Sync
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* Prerequisites Required Modal */}
      {prereqModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-lg border border-[#252C3D] bg-[#10131B] p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Complete Prerequisites Before Creating an Application
                  </h3>
                  <p className="text-xs text-[#9BA5BA] mt-0.5">
                    A GitOps application requires a deployment repository, a registered Kubernetes cluster, and an environment.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPrereqModalOpen(false)}
                className="p-1 text-[#8C96AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {[
                {
                  done: hasRepo,
                  label: '1. Connect a Repository',
                  to: '/cd/repositories?action=create',
                  cta: 'Connect Repository',
                },
                {
                  done: hasCluster,
                  label: '2. Register a Kubernetes Cluster',
                  to: '/cd/clusters?action=create',
                  cta: 'Register Cluster',
                },
                {
                  done: hasEnv,
                  label: '3. Create an Environment',
                  to: '/cd/environments?action=create',
                  cta: 'Create Environment',
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-md border border-[#232836] bg-[#141822] px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        item.done ? 'text-emerald-400' : 'text-[#5A647A]'
                      }`}
                    />
                    <span className={item.done ? 'text-[#9BA5BA]' : 'text-white font-medium'}>
                      {item.label}
                    </span>
                  </div>
                  {item.done ? (
                    <span className="text-[11px] text-emerald-400">Completed</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setPrereqModalOpen(false);
                        navigate(item.to);
                      }}
                      className="px-2.5 py-1 rounded bg-[#0278D5] hover:bg-[#008CEB] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      {item.cta}
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setPrereqModalOpen(false)}
                className="px-3.5 py-1.5 rounded border border-[#283044] bg-[#151A26] text-xs text-[#C8D0E0] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <CreateApplicationWizard open={createOpen} onClose={() => setCreateOpen(false)} />
      <CiToCdIntegrationModal open={ciToCdOpen} onClose={() => setCiToCdOpen(false)} />
    </Layout>
  );
};
