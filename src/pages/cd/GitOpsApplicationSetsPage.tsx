import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Layers, Plus, Trash2, X } from 'lucide-react';
import { Layout } from '../../components/Layout';
import {
  HealthStatusIndicator,
  SyncStatusIndicator,
} from '../../components/cd/GitOpsStatusBadge';
import { useGitOps } from '../../context/GitOpsContext';
import {
  ApplicationSetGeneratorType,
  GitOpsApplicationSet,
} from '../../types/gitops';
import {
  DEFAULT_AUTO_SYNC_POLICY,
  DEFAULT_MANUAL_SYNC_POLICY,
} from '../../services/gitops/gitopsSeedData';
import { generateArgoApplicationSetYaml } from '../../services/gitops/argoYamlGenerator';
import { createId } from '../../utils/formatters';

export const GitOpsApplicationSetsPage: React.FC = () => {
  const navigate = useNavigate();
  const { gitops, upsertApplicationSet, deleteApplicationSet } = useGitOps();

  const [selectedId, setSelectedId] = useState(gitops.applicationSets[0]?.id || '');
  const [modalOpen, setModalOpen] = useState(false);

  // Create Form State
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState(gitops.projects[0]?.id || 'default');
  const [generatorType, setGeneratorType] = useState<ApplicationSetGeneratorType>('List');
  const [templateSourceType, setTemplateSourceType] =
    useState<GitOpsApplicationSet['templateSourceType']>('HelmGit');
  const [templateRepoId, setTemplateRepoId] = useState(gitops.repositories[0]?.id || '');
  const [templateRevision, setTemplateRevision] = useState('main');
  const [templatePathOrChart, setTemplatePathOrChart] = useState('');
  const [syncMode, setSyncMode] = useState<'Manual' | 'Automatic'>('Automatic');
  const [listRows, setListRows] = useState<
    { envName: string; environmentId: string; clusterId: string; namespace: string; valuesFile: string }[]
  >([]);

  const openCreateModal = () => {
    setName('');
    setDescription('');
    setProjectId(gitops.projects[0]?.id || 'default');
    setGeneratorType('List');
    setTemplateSourceType('HelmGit');
    setTemplateRepoId(gitops.repositories[0]?.id || '');
    setTemplateRevision('main');
    setTemplatePathOrChart('');
    setSyncMode('Automatic');
    setListRows(
      gitops.environments.length > 0 && gitops.clusters.length > 0
        ? [
            {
              envName: gitops.environments[0].name.toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
              environmentId: gitops.environments[0].id,
              clusterId:
                gitops.environments[0].clusterBindings[0]?.clusterId || gitops.clusters[0].id,
              namespace:
                gitops.environments[0].clusterBindings[0]?.namespace ||
                gitops.environments[0].defaultNamespace ||
                'default',
              valuesFile: 'values.yaml',
            },
          ]
        : []
    );
    setModalOpen(true);
  };

  const activeSet =
    gitops.applicationSets.find((s) => s.id === selectedId) || gitops.applicationSets[0];

  const draftSet: GitOpsApplicationSet = useMemo(
    () => ({
      id: 'draft',
      name: name.trim() || 'my-appset',
      description,
      projectId: projectId || 'default',
      generatorType,
      listElements: listRows,
      clusterSelectorLabels: [{ key: 'tier', value: 'customer' }],
      gitGeneratorConfig: {
        repoId: templateRepoId,
        revision: templateRevision,
        directoryPaths: ['apps/*'],
      },
      matrixConfig: {
        gitRepoId: templateRepoId,
        gitRevision: templateRevision,
        directoryPaths: ['addons/*'],
        clusterLabelKey: 'tier',
        clusterLabelValue: 'non-prod',
      },
      templateSourceType,
      templateRepoId,
      templateRevision,
      templatePathOrChart,
      syncPolicy: syncMode === 'Automatic' ? DEFAULT_AUTO_SYNC_POLICY : DEFAULT_MANUAL_SYNC_POLICY,
      generatedApplicationIds: [],
      status: 'Active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [
      description,
      generatorType,
      listRows,
      name,
      projectId,
      syncMode,
      templatePathOrChart,
      templateRepoId,
      templateRevision,
      templateSourceType,
    ]
  );

  const activeYaml = useMemo(() => {
    if (!activeSet) return '';
    const proj = gitops.projects.find((p) => p.id === activeSet.projectId);
    return generateArgoApplicationSetYaml(
      activeSet,
      proj?.name || 'default',
      gitops.repositories,
      gitops.clusters
    );
  }, [activeSet, gitops.clusters, gitops.projects, gitops.repositories]);

  const draftYaml = useMemo(() => {
    const proj = gitops.projects.find((p) => p.id === projectId);
    return generateArgoApplicationSetYaml(
      draftSet,
      proj?.name || 'default',
      gitops.repositories,
      gitops.clusters
    );
  }, [draftSet, gitops.clusters, gitops.projects, gitops.repositories, projectId]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = createId('appset');
    const created: GitOpsApplicationSet = {
      ...draftSet,
      id,
      name: name.trim(),
    };
    upsertApplicationSet(created, true);
    setSelectedId(id);
    setModalOpen(false);
  };

  const generatedChildApps = activeSet
    ? gitops.applications.filter((a) => a.managedByApplicationSetId === activeSet.id)
    : [];

  return (
    <Layout
      breadcrumbs={[{ label: 'CD (GitOps)', to: '/cd' }, { label: 'Application Sets' }]}
      headerActions={
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create ApplicationSet</span>
        </button>
      }
    >
      {gitops.applicationSets.length === 0 ? (
        <div className="rounded-lg border border-[#232836] bg-[#121620] px-6 py-14 text-center space-y-3">
          <div className="w-11 h-11 rounded-full bg-[#192030] border border-[#273147] flex items-center justify-center mx-auto">
            <Layers className="w-5 h-5 text-[#38C6F4]" />
          </div>
          <h2 className="text-base font-semibold text-white">No ApplicationSets created</h2>
          <p className="text-xs text-[#9BA5BA] max-w-md mx-auto">
            Create an ApplicationSet to manage applications across multiple clusters and environments.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold cursor-pointer"
            >
              Create ApplicationSet
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* ApplicationSets List */}
          <div className="lg:col-span-4 space-y-2.5">
            {gitops.applicationSets.map((set) => {
              const childCount = gitops.applications.filter(
                (a) => a.managedByApplicationSetId === set.id
              ).length;
              return (
                <div
                  key={set.id}
                  onClick={() => setSelectedId(set.id)}
                  className={`rounded-lg border p-4 cursor-pointer transition-colors ${
                    activeSet?.id === set.id
                      ? 'border-[#00ADE4] bg-[#131B2B]'
                      : 'border-[#232836] bg-[#121620] hover:border-[#343E57]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Layers className="w-4 h-4 text-[#38C6F4] shrink-0" />
                      <span className="text-sm font-semibold text-white truncate">{set.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteApplicationSet(set.id, false);
                      }}
                      className="p-1 text-[#8C96AA] hover:text-rose-400 cursor-pointer"
                      title="Delete ApplicationSet"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-[11px] font-mono text-[#38C6F4] mt-1">
                    Generator: {set.generatorType} · {set.templateSourceType}
                  </div>
                  {set.description && (
                    <p className="text-xs text-[#8C96AA] mt-1.5 line-clamp-2">{set.description}</p>
                  )}
                  <div className="mt-3 pt-2 border-t border-[#1E2434] flex items-center justify-between text-[11px] text-[#9BA5BA] tabular-nums">
                    <span>{childCount} generated app(s)</span>
                    <span className="text-emerald-400">{set.status}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Details & Generated YAML */}
          {activeSet && (
            <div className="lg:col-span-8 space-y-5">
              <div className="rounded-lg border border-[#232836] bg-[#121620] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-white">{activeSet.name}</h2>
                    {activeSet.description && (
                      <p className="text-xs text-[#8C96AA] mt-0.5">{activeSet.description}</p>
                    )}
                  </div>
                  <span className="text-xs font-mono text-[#38C6F4]">
                    {activeSet.generatorType} Generator
                  </span>
                </div>

                <div>
                  <div className="text-xs font-semibold text-white mb-2">
                    Generated Child Applications ({generatedChildApps.length})
                  </div>
                  <div className="divide-y divide-[#1E2332] rounded border border-[#232836] bg-[#0E121B]">
                    {generatedChildApps.map((child) => {
                      const cl = gitops.clusters.find((c) => c.id === child.clusterId);
                      return (
                        <div
                          key={child.id}
                          onClick={() => navigate(`/cd/applications/${child.id}`)}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[#161D2C] cursor-pointer text-xs"
                        >
                          <div>
                            <div className="font-semibold text-white">{child.name}</div>
                            <div className="text-[11px] font-mono text-[#8C96AA]">
                              {cl?.name || '—'} / {child.namespace}
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <HealthStatusIndicator status={child.healthStatus} />
                            <SyncStatusIndicator status={child.syncStatus} />
                          </div>
                        </div>
                      );
                    })}
                    {generatedChildApps.length === 0 && (
                      <div className="p-4 text-xs text-[#8C96AA] text-center">
                        No matching cluster/git targets currently active for this generator.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[#232836] bg-[#0D1017] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#232836] bg-[#141822] text-xs font-mono text-[#E6E9F0]">
                  ApplicationSet Manifest (argoproj.io/v1alpha1)
                </div>
                <pre className="p-4 text-xs font-mono text-[#D5DAE6] overflow-x-auto max-h-96 leading-5">
                  {activeYaml}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create ApplicationSet Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-lg border border-[#252C3D] bg-[#10131B] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#232836] flex items-center justify-between shrink-0">
              <h2 className="text-base font-bold text-white">Create Argo CD ApplicationSet</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-[#8C96AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="flex-1 overflow-y-auto p-6 space-y-4">
              {(gitops.repositories.length === 0 || gitops.clusters.length === 0) && (
                <div className="rounded border border-amber-500/30 bg-amber-950/20 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>
                      Connect at least one repository and register at least one Kubernetes cluster to generate child applications.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setModalOpen(false);
                      navigate('/cd');
                    }}
                    className="px-2.5 py-1 rounded bg-[#0278D5] text-white font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Go to Onboarding
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. web-service-set"
                    className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">AppProject</label>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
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
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">Generator Type</label>
                  <select
                    value={generatorType}
                    onChange={(e) => setGeneratorType(e.target.value as ApplicationSetGeneratorType)}
                    className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  >
                    <option value="List">List Generator (Multi-Environment)</option>
                    <option value="Cluster">Cluster Generator</option>
                    <option value="Git">Git Directory Generator</option>
                    <option value="Matrix">Matrix Generator</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">Template Source</label>
                  <select
                    value={templateSourceType}
                    onChange={(e) =>
                      setTemplateSourceType(e.target.value as GitOpsApplicationSet['templateSourceType'])
                    }
                    className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  >
                    <option value="HelmGit">Helm from Git</option>
                    <option value="KubernetesYAML">Kubernetes YAML</option>
                    <option value="Kustomize">Kustomize</option>
                    <option value="HelmRepo">Helm Repository</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">Repository</label>
                  <select
                    value={templateRepoId}
                    onChange={(e) => setTemplateRepoId(e.target.value)}
                    className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  >
                    {gitops.repositories.length === 0 ? (
                      <option value="">No repositories connected</option>
                    ) : (
                      gitops.repositories.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">Path / Chart</label>
                  <input
                    type="text"
                    value={templatePathOrChart}
                    onChange={(e) => setTemplatePathOrChart(e.target.value)}
                    placeholder="e.g. charts/my-service"
                    className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
              </div>

              {generatorType === 'List' && (
                <div className="rounded-lg border border-[#232836] bg-[#131722] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">
                      List Generator Elements
                      {listRows.length > 0 && name.trim()
                        ? ` (${listRows.map((r) => `${name.trim()}-${r.envName}`).join(', ')})`
                        : ''}
                    </span>
                    <button
                      type="button"
                      disabled={gitops.clusters.length === 0}
                      onClick={() =>
                        setListRows((prev) => [
                          ...prev,
                          {
                            envName: 'env',
                            environmentId: gitops.environments[0]?.id || '',
                            clusterId: gitops.clusters[0]?.id || '',
                            namespace: 'default',
                            valuesFile: 'values.yaml',
                          },
                        ])
                      }
                      className="text-xs text-[#38C6F4] hover:underline disabled:opacity-40 cursor-pointer"
                    >
                      + Add Element
                    </button>
                  </div>
                  {listRows.length === 0 ? (
                    <div className="text-[11px] text-[#8C96AA]">
                      No list generator elements yet. Add elements once clusters are registered.
                    </div>
                  ) : (
                    listRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2 items-center text-xs">
                        <input
                          type="text"
                          value={row.envName}
                          onChange={(e) =>
                            setListRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, envName: e.target.value } : r))
                            )
                          }
                          placeholder="env"
                          className="col-span-2 rounded border border-[#262C3D] bg-[#0D1017] px-2 py-1.5 font-mono text-white"
                        />
                        <select
                          value={row.clusterId}
                          onChange={(e) =>
                            setListRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, clusterId: e.target.value } : r))
                            )
                          }
                          className="col-span-4 rounded border border-[#262C3D] bg-[#0D1017] px-2 py-1.5 text-white"
                        >
                          {gitops.clusters.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={row.namespace}
                          onChange={(e) =>
                            setListRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, namespace: e.target.value } : r))
                            )
                          }
                          placeholder="namespace"
                          className="col-span-3 rounded border border-[#262C3D] bg-[#0D1017] px-2 py-1.5 font-mono text-white"
                        />
                        <input
                          type="text"
                          value={row.valuesFile}
                          onChange={(e) =>
                            setListRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, valuesFile: e.target.value } : r))
                            )
                          }
                          placeholder="valuesFile"
                          className="col-span-2 rounded border border-[#262C3D] bg-[#0D1017] px-2 py-1.5 font-mono text-white"
                        />
                        <button
                          type="button"
                          onClick={() => setListRows((prev) => prev.filter((_, i) => i !== idx))}
                          className="col-span-1 p-1 text-[#8C96AA] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              <div className="rounded-lg border border-[#232836] bg-[#0D1017] overflow-hidden">
                <div className="px-4 py-2 border-b border-[#232836] bg-[#141822] text-xs font-mono text-[#38C6F4]">
                  Live ApplicationSet YAML Preview
                </div>
                <pre className="p-3.5 text-[11px] font-mono text-[#D5DAE6] overflow-x-auto max-h-56 leading-5">
                  {draftYaml}
                </pre>
              </div>

              <div className="pt-3 border-t border-[#232836] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3.5 py-2 rounded border border-[#283044] bg-[#151A26] text-xs text-[#C8D0E0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!templateRepoId}
                  className="px-4 py-2 rounded bg-[#0278D5] hover:bg-[#008CEB] disabled:opacity-45 text-xs font-semibold text-white cursor-pointer"
                >
                  Create ApplicationSet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
};
