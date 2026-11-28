import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Edit3, Globe2, Plus, Server, Trash2, X } from 'lucide-react';
import { Layout } from '../../components/Layout';
import { useGitOps } from '../../context/GitOpsContext';
import {
  EnvironmentClusterBinding,
  GitOpsEnvironment,
  LogicalEnvironmentType,
} from '../../types/gitops';
import {
  DEFAULT_AUTO_SYNC_POLICY,
  DEFAULT_MANUAL_SYNC_POLICY,
} from '../../services/gitops/gitopsSeedData';
import {
  DeploymentOutcomeIndicator,
  HealthStatusIndicator,
  SyncStatusIndicator,
} from '../../components/cd/GitOpsStatusBadge';
import { createId, formatRelativeTime } from '../../utils/formatters';

const ENV_TYPES: LogicalEnvironmentType[] = [
  'Development',
  'QA',
  'Testing',
  'Staging',
  'Pre-Production',
  'Production',
  'Custom',
];

export const GitOpsEnvironmentsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { gitops, upsertEnvironment, deleteEnvironment } = useGitOps();

  const [selectedEnvId, setSelectedEnvId] = useState<string>(gitops.environments[0]?.id || '');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEnvId, setEditingEnvId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [envType, setEnvType] = useState<LogicalEnvironmentType>('Development');
  const [customTypeName, setCustomTypeName] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState(gitops.projects[0]?.id || 'default');
  const [defaultNamespace, setDefaultNamespace] = useState('');
  const [defaultSyncMode, setDefaultSyncMode] = useState<'Manual' | 'Automatic'>('Manual');
  const [bindings, setBindings] = useState<EnvironmentClusterBinding[]>([]);

  const activeEnv =
    gitops.environments.find((e) => e.id === selectedEnvId) || gitops.environments[0];

  const openCreateModal = () => {
    setEditingEnvId(null);
    setName('');
    setEnvType('Development');
    setCustomTypeName('');
    setDescription('');
    setProjectId(gitops.projects[0]?.id || 'default');
    setDefaultNamespace('');
    setDefaultSyncMode('Manual');
    const firstCluster = gitops.clusters[0];
    setBindings(
      firstCluster
        ? [
            {
              clusterId: firstCluster.id,
              namespace: firstCluster.allowedNamespaces[0] || '',
            },
          ]
        : []
    );
    setModalOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      openCreateModal();
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openEditModal = (env: GitOpsEnvironment) => {
    setEditingEnvId(env.id);
    setName(env.name);
    setEnvType(env.type);
    setCustomTypeName(env.customTypeName || '');
    setDescription(env.description);
    setProjectId(env.projectId || gitops.projects[0]?.id || 'default');
    setDefaultNamespace(env.defaultNamespace || '');
    setDefaultSyncMode(env.defaultSyncPolicy?.mode || 'Manual');
    setBindings(env.clusterBindings.length > 0 ? [...env.clusterBindings] : []);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = upsertEnvironment({
      id: editingEnvId || createId('genv'),
      name: name.trim(),
      type: envType,
      customTypeName: envType === 'Custom' ? customTypeName.trim() : undefined,
      description: description.trim(),
      projectId: projectId || 'default',
      clusterBindings: bindings.filter((b) => b.clusterId && b.namespace.trim()),
      defaultNamespace: defaultNamespace.trim() || undefined,
      defaultSyncPolicy:
        defaultSyncMode === 'Automatic' ? DEFAULT_AUTO_SYNC_POLICY : DEFAULT_MANUAL_SYNC_POLICY,
    });
    setSelectedEnvId(saved.id);
    setModalOpen(false);
  };

  const envApps = activeEnv
    ? gitops.applications.filter((a) => a.environmentId === activeEnv.id)
    : [];
  const envDeployments = activeEnv
    ? gitops.deployments.filter((d) => d.environmentId === activeEnv.id)
    : [];

  return (
    <Layout
      breadcrumbs={[{ label: 'CD (GitOps)', to: '/cd' }, { label: 'Environments' }]}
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
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Environment</span>
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {gitops.environments.length === 0 ? (
          <div className="rounded-lg border border-[#232836] bg-[#121620] px-6 py-14 text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-[#192030] border border-[#273147] flex items-center justify-center mx-auto">
              <Globe2 className="w-5 h-5 text-[#38C6F4]" />
            </div>
            <h2 className="text-base font-semibold text-white">No environments created</h2>
            <p className="text-xs text-[#9BA5BA] max-w-md mx-auto">
              Create an environment and associate it with your Kubernetes clusters.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold cursor-pointer"
              >
                Create Environment
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Environments List */}
            <div className="lg:col-span-4 space-y-2.5">
              {gitops.environments.map((env) => {
                const appsCount = gitops.applications.filter((a) => a.environmentId === env.id).length;
                const isSelected = activeEnv?.id === env.id;
                return (
                  <div
                    key={env.id}
                    onClick={() => setSelectedEnvId(env.id)}
                    className={`rounded-lg border p-4 cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[#00ADE4] bg-[#131B2B]'
                        : 'border-[#232836] bg-[#121620] hover:border-[#343E57]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-white">{env.name}</div>
                        <div className="text-[11px] text-[#38C6F4] mt-0.5">
                          {env.type === 'Custom' && env.customTypeName ? env.customTypeName : env.type}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(env);
                          }}
                          className="p-1 text-[#8C96AA] hover:text-white cursor-pointer"
                          title="Edit Environment"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteEnvironment(env.id);
                          }}
                          className="p-1 text-[#8C96AA] hover:text-rose-400 cursor-pointer"
                          title="Delete Environment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {env.description && (
                      <p className="text-xs text-[#8C96AA] mt-2 line-clamp-2">{env.description}</p>
                    )}
                    <div className="mt-3 pt-2.5 border-t border-[#1E2434] flex items-center justify-between text-[11px] text-[#9BA5BA] tabular-nums">
                      <span>{env.clusterBindings.length} cluster binding(s)</span>
                      <span>{appsCount} application(s)</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Environment Details */}
            {activeEnv && (
              <div className="lg:col-span-8 space-y-5">
                <div className="rounded-lg border border-[#232836] bg-[#121620] p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Globe2 className="w-4 h-4 text-[#38C6F4]" />
                        <h2 className="text-base font-bold text-white">{activeEnv.name}</h2>
                      </div>
                      {activeEnv.description && (
                        <p className="text-xs text-[#8C96AA] mt-1">{activeEnv.description}</p>
                      )}
                    </div>
                    <div className="text-right text-xs">
                      <div className="text-[#8C96AA]">Default Sync Policy</div>
                      <div className="font-semibold text-white mt-0.5">
                        {activeEnv.defaultSyncPolicy?.mode || 'Manual'}
                      </div>
                    </div>
                  </div>

                  {/* Associated Clusters + Namespaces */}
                  <div>
                    <div className="text-xs font-semibold text-white mb-2">
                      Associated Clusters & Namespace Isolation
                    </div>
                    {activeEnv.clusterBindings.length === 0 ? (
                      <div className="rounded border border-[#232A3C] bg-[#0E121B] p-3 text-xs text-[#8C96AA]">
                        No clusters bound to this environment yet. Edit the environment to attach a cluster and namespace.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {activeEnv.clusterBindings.map((b, idx) => {
                          const cluster = gitops.clusters.find((c) => c.id === b.clusterId);
                          return (
                            <div
                              key={`${b.clusterId}-${idx}`}
                              className="rounded-md border border-[#232A3C] bg-[#0E121B] p-3 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Server className="w-3.5 h-3.5 text-[#38C6F4] shrink-0" />
                                <div className="min-w-0">
                                  <div className="font-semibold text-white truncate">
                                    {cluster?.name || b.clusterId}
                                  </div>
                                  <div className="text-[11px] text-[#8C96AA]">{cluster?.distribution}</div>
                                </div>
                              </div>
                              <span className="font-mono text-[11px] text-[#38C6F4] shrink-0">
                                ns: {b.namespace}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Environment Applications */}
                <div className="rounded-lg border border-[#232836] bg-[#121620] p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-white">
                    Applications in {activeEnv.name} ({envApps.length})
                  </h3>
                  <div className="divide-y divide-[#1E2332]">
                    {envApps.map((app) => (
                      <div
                        key={app.id}
                        onClick={() => navigate(`/cd/applications/${app.id}`)}
                        className="py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#171C29] px-2 rounded"
                      >
                        <div>
                          <div className="text-xs font-semibold text-white">{app.name}</div>
                          <div className="text-[11px] font-mono text-[#8C96AA]">
                            ns: {app.namespace} · rev: {app.currentRevision}
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <HealthStatusIndicator status={app.healthStatus} />
                          <SyncStatusIndicator status={app.syncStatus} />
                        </div>
                      </div>
                    ))}
                    {envApps.length === 0 && (
                      <div className="py-6 text-center text-xs text-[#8C96AA]">
                        No applications deployed to {activeEnv.name} yet.
                      </div>
                    )}
                  </div>
                </div>

                {/* Environment Deployment History */}
                <div className="rounded-lg border border-[#232836] bg-[#121620] p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-white">
                    Deployment History ({envDeployments.length})
                  </h3>
                  <div className="divide-y divide-[#1E2332]">
                    {envDeployments.slice(0, 6).map((dep) => (
                      <div key={dep.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-medium text-white">{dep.applicationName}</div>
                          <div className="text-[11px] text-[#8C96AA]">
                            {dep.triggerSource} · {dep.actor} · rev{' '}
                            <span className="font-mono">{dep.revision}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <DeploymentOutcomeIndicator status={dep.status} />
                          <span className="text-[11px] text-[#7B859C] tabular-nums">
                            {formatRelativeTime(dep.startedAt)}
                          </span>
                        </div>
                      </div>
                    ))}
                    {envDeployments.length === 0 && (
                      <div className="py-6 text-center text-xs text-[#8C96AA]">
                        No deployment records recorded for this environment yet.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create / Edit Environment Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-lg border border-[#252C3D] bg-[#10131B] shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-[#232836] flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                {editingEnvId ? 'Edit Environment' : 'Create Logical Environment'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded text-[#8C96AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Environment Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Development"
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Environment Type *
                  </label>
                  <select
                    value={envType}
                    onChange={(e) => setEnvType(e.target.value as LogicalEnvironmentType)}
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  >
                    {ENV_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                {envType === 'Custom' && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                      Custom Environment Classification
                    </label>
                    <input
                      type="text"
                      value={customTypeName}
                      onChange={(e) => setCustomTypeName(e.target.value)}
                      placeholder="e.g. Performance-Soak"
                      className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Associated AppProject *
                  </label>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  >
                    {gitops.projects.length === 0 && (
                      <option value="default">default (Argo CD system project)</option>
                    )}
                    {gitops.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                    {gitops.projects.length > 0 && (
                      <option value="default">default (Argo CD system project)</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Default Namespace (Optional)
                  </label>
                  <input
                    type="text"
                    value={defaultNamespace}
                    onChange={(e) => setDefaultNamespace(e.target.value)}
                    placeholder="e.g. app-dev"
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Default Sync Policy
                  </label>
                  <select
                    value={defaultSyncMode}
                    onChange={(e) => setDefaultSyncMode(e.target.value as 'Manual' | 'Automatic')}
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  >
                    <option value="Manual">Manual Sync</option>
                    <option value="Automatic">Automatic Sync (with Auto-Prune & Self-Heal)</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional environment notes..."
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              {/* Multi-Cluster & Namespace Bindings */}
              <div className="rounded-lg border border-[#232836] bg-[#131722] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-white">
                      Cluster & Namespace Bindings
                    </div>
                    <div className="text-[11px] text-[#8C96AA]">
                      Associate one or multiple clusters, or reuse a shared cluster with a distinct namespace.
                    </div>
                  </div>
                  {gitops.clusters.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setBindings((prev) => [
                          ...prev,
                          {
                            clusterId: gitops.clusters[0]?.id || '',
                            namespace: defaultNamespace || '',
                          },
                        ])
                      }
                      className="text-xs text-[#38C6F4] hover:underline cursor-pointer"
                    >
                      + Add Cluster Binding
                    </button>
                  )}
                </div>

                {gitops.clusters.length === 0 ? (
                  <div className="rounded border border-amber-500/30 bg-amber-950/20 px-3 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-200">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Register a Kubernetes cluster first to bind namespaces to this environment.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setModalOpen(false);
                        navigate('/cd/clusters?action=create');
                      }}
                      className="px-2.5 py-1 rounded bg-[#0278D5] text-white font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Register Cluster
                    </button>
                  </div>
                ) : (
                  bindings.map((b, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <select
                        value={b.clusterId}
                        onChange={(e) =>
                          setBindings((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, clusterId: e.target.value } : item
                            )
                          )
                        }
                        className="col-span-6 rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs text-white"
                      >
                        {gitops.clusters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.distribution})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={b.namespace}
                        onChange={(e) =>
                          setBindings((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, namespace: e.target.value } : item
                            )
                          )
                        }
                        placeholder="e.g. app-dev"
                        className="col-span-5 rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs font-mono text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setBindings((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 p-1 text-[#8C96AA] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-3 border-t border-[#232836] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3.5 py-2 rounded-md border border-[#283044] bg-[#151A26] text-xs text-[#C8D0E0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
                >
                  {editingEnvId ? 'Save Environment' : 'Create Environment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
};
