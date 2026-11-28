import React, { useMemo, useState } from 'react';
import { Lock, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { Layout } from '../../components/Layout';
import { useGitOps } from '../../context/GitOpsContext';
import { useApp } from '../../context/AppContext';
import {
  GitOpsAppProject,
  GitOpsContainerRegistry,
} from '../../types/gitops';
import { generateArgoAppProjectYaml } from '../../services/gitops/argoYamlGenerator';
import { createId, formatRelativeTime } from '../../utils/formatters';

export const GitOpsProjectsPage: React.FC = () => {
  const { state: ciState } = useApp();
  const {
    gitops,
    upsertProject,
    deleteProject,
    upsertContainerRegistry,
    deleteContainerRegistry,
  } = useGitOps();

  const [tab, setTab] = useState<'projects' | 'registries'>('projects');
  const [selectedProjectId, setSelectedProjectId] = useState(gitops.projects[0]?.id || '');

  // Project modal
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [projName, setProjName] = useState('');
  const [tenantOrg, setTenantOrg] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [enforceIsolation, setEnforceIsolation] = useState(true);
  const [destClusterId, setDestClusterId] = useState(gitops.clusters[0]?.id || '*');
  const [destNamespacePattern, setDestNamespacePattern] = useState('*');

  // Container Registry modal
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [regName, setRegName] = useState('');
  const [regUrl, setRegUrl] = useState('');
  const [regProjectId, setRegProjectId] = useState(gitops.projects[0]?.id || 'default');
  const [regPullSecret, setRegPullSecret] = useState('registry-pull-secret');
  const [regAuthType, setRegAuthType] =
    useState<GitOpsContainerRegistry['authType']>('Token');
  const [regConnectorId, setRegConnectorId] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regSecretInput, setRegSecretInput] = useState('');

  const activeProject =
    gitops.projects.find((p) => p.id === selectedProjectId) || gitops.projects[0];

  const appProjectYaml = useMemo(() => {
    if (!activeProject) return '';
    return generateArgoAppProjectYaml(activeProject, gitops.repositories, gitops.clusters);
  }, [activeProject, gitops.clusters, gitops.repositories]);

  const ciDockerConnectors = useMemo(
    () => ciState.connectors.filter((c) => c.type === 'DockerRegistry' || c.type === 'Nexus'),
    [ciState.connectors]
  );

  const openProjectModal = () => {
    setProjName('');
    setTenantOrg('');
    setProjDesc('');
    setEnforceIsolation(true);
    setDestClusterId(gitops.clusters[0]?.id || '*');
    setDestNamespacePattern('*');
    setProjectModalOpen(true);
  };

  const openRegistryModal = () => {
    setRegName('');
    setRegUrl('');
    setRegProjectId(gitops.projects[0]?.id || 'default');
    setRegPullSecret('registry-pull-secret');
    setRegAuthType('Token');
    setRegConnectorId(ciDockerConnectors[0]?.id || '');
    setRegUsername('');
    setRegSecretInput('');
    setRegModalOpen(true);
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    const id = createId('gproj');
    const created: GitOpsAppProject = {
      id,
      name: projName.trim(),
      tenantOrg: tenantOrg.trim() || 'Default Tenant',
      description: projDesc.trim(),
      allowedRepoIds: [],
      allowAllProjectRepos: true,
      allowedDestinations: [
        { clusterId: destClusterId || '*', namespacePattern: destNamespacePattern.trim() || '*' },
      ],
      clusterResourceWhitelist: [{ group: '', kind: 'Namespace' }],
      clusterResourceBlacklist: [
        { group: '', kind: 'Node' },
        { group: 'argoproj.io', kind: 'AppProject' },
      ],
      namespaceResourceBlacklist: [{ group: '', kind: 'ResourceQuota' }],
      roles: [
        {
          id: createId('role'),
          name: 'tenant-deployer',
          description: 'Deploy and sync tenant applications within allowed destinations.',
          groups: [`${projName.trim()}-engineers`],
          canCreateApps: true,
          canUpdateApps: true,
          canDeleteApps: false,
          canSyncApps: true,
        },
      ],
      enforceTenantIsolation: enforceIsolation,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    upsertProject(created);
    setSelectedProjectId(id);
    setProjectModalOpen(false);
    setProjName('');
    setProjDesc('');
  };

  const handleSaveRegistry = (e: React.FormEvent) => {
    e.preventDefault();
    upsertContainerRegistry({
      id: createId('greg'),
      name: regName.trim(),
      registryUrl: regUrl.trim(),
      projectId: regProjectId || 'default',
      imagePullSecretName: regPullSecret.trim() || 'registry-pull-secret',
      authType: regAuthType,
      reusedConnectorId: regAuthType === 'ReusedCIConnector' ? regConnectorId : undefined,
      usernamePreview: regUsername.trim() || undefined,
      maskedSecretPreview:
        regAuthType === 'ReusedCIConnector' ? `ref:${regConnectorId}` : '••••••••',
      status: 'Connected',
      lastVerifiedAt: new Date().toISOString(),
      rawSecretInput: regSecretInput,
    });
    setRegModalOpen(false);
    setRegName('');
    setRegUrl('');
    setRegSecretInput('');
  };

  return (
    <Layout
      breadcrumbs={[{ label: 'CD (GitOps)', to: '/cd' }, { label: 'Projects & Isolation' }]}
      headerActions={
        tab === 'projects' ? (
          <button
            type="button"
            onClick={openProjectModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Project</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={openRegistryModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Container Registry</span>
          </button>
        )
      }
    >
      <div className="space-y-5">
        {/* Sub-Navigation */}
        <div className="border-b border-[#232836] flex items-center gap-6 text-xs">
          <button
            type="button"
            onClick={() => setTab('projects')}
            className={`pb-3 font-medium border-b-2 cursor-pointer ${
              tab === 'projects'
                ? 'border-[#00ADE4] text-[#38C6F4]'
                : 'border-transparent text-[#8C96AA] hover:text-white'
            }`}
          >
            Argo CD AppProjects & Multi-Tenancy ({gitops.projects.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('registries')}
            className={`pb-3 font-medium border-b-2 cursor-pointer ${
              tab === 'registries'
                ? 'border-[#00ADE4] text-[#38C6F4]'
                : 'border-transparent text-[#8C96AA] hover:text-white'
            }`}
          >
            Container Registry ImagePullSecrets ({gitops.containerRegistries.length})
          </button>
        </div>

        {tab === 'projects' && (
          gitops.projects.length === 0 ? (
            <div className="rounded-lg border border-[#232836] bg-[#121620] px-6 py-14 text-center space-y-3">
              <div className="w-11 h-11 rounded-full bg-[#192030] border border-[#273147] flex items-center justify-center mx-auto">
                <ShieldCheck className="w-5 h-5 text-[#38C6F4]" />
              </div>
              <h2 className="text-base font-semibold text-white">No customer projects created</h2>
              <p className="text-xs text-[#9BA5BA] max-w-md mx-auto">
                Create a project to organize and control access to your GitOps resources.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={openProjectModal}
                  className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold cursor-pointer"
                >
                  Create Project
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-4 space-y-2.5">
                {gitops.projects.map((proj) => {
                  const appCount = gitops.applications.filter((a) => a.projectId === proj.id).length;
                  return (
                    <div
                      key={proj.id}
                      onClick={() => setSelectedProjectId(proj.id)}
                      className={`rounded-lg border p-4 cursor-pointer transition-colors ${
                        activeProject?.id === proj.id
                          ? 'border-[#00ADE4] bg-[#131B2B]'
                          : 'border-[#232836] bg-[#121620] hover:border-[#343E57]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-semibold text-white">{proj.name}</div>
                          <div className="text-[11px] text-[#8C96AA]">{proj.tenantOrg}</div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteProject(proj.id);
                          }}
                          className="p-1 text-[#8C96AA] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {proj.description && (
                        <p className="text-xs text-[#9BA5BA] mt-2 line-clamp-2">{proj.description}</p>
                      )}
                      <div className="mt-3 pt-2 border-t border-[#1E2434] flex items-center justify-between text-[11px] text-[#8C96AA] tabular-nums">
                        <span>{proj.allowedDestinations.length} destinations</span>
                        <span>{appCount} app(s)</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {activeProject && (
                <div className="lg:col-span-8 space-y-5">
                  <div className="rounded-lg border border-[#232836] bg-[#121620] p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-[#38C6F4]" />
                          <h2 className="text-base font-bold text-white">{activeProject.name}</h2>
                        </div>
                        {activeProject.description && (
                          <p className="text-xs text-[#8C96AA] mt-1">{activeProject.description}</p>
                        )}
                      </div>
                      <label className="flex items-center gap-2 text-xs text-emerald-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeProject.enforceTenantIsolation}
                          onChange={(e) =>
                            upsertProject({
                              ...activeProject,
                              enforceTenantIsolation: e.target.checked,
                            })
                          }
                        />
                        <span>Enforce Multi-Tenant Isolation</span>
                      </label>
                    </div>

                    {/* Allowed Destinations & Resource Policies */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="rounded border border-[#232A3C] bg-[#0E121B] p-3.5 space-y-2">
                        <div className="font-semibold text-white">Allowed Cluster Destinations</div>
                        {activeProject.allowedDestinations.map((d, idx) => {
                          const cl = gitops.clusters.find((c) => c.id === d.clusterId);
                          return (
                            <div
                              key={idx}
                              className="flex items-center justify-between font-mono text-[11px] text-[#D5DAE6]"
                            >
                              <span>{cl?.name || (d.clusterId === '*' ? 'All Registered Clusters' : d.clusterId)}</span>
                              <span className="text-[#38C6F4]">ns: {d.namespacePattern}</span>
                            </div>
                          );
                        })}
                      </div>

                      <div className="rounded border border-[#232A3C] bg-[#0E121B] p-3.5 space-y-2">
                        <div className="font-semibold text-white">Cluster Resource Guardrails</div>
                        <div className="text-[11px] text-[#8C96AA]">
                          Allowed:{' '}
                          <span className="font-mono text-emerald-300">
                            {activeProject.clusterResourceWhitelist.map((r) => r.kind).join(', ') || 'None'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8C96AA]">
                          Denied:{' '}
                          <span className="font-mono text-rose-300">
                            {activeProject.clusterResourceBlacklist.map((r) => r.kind).join(', ') || 'None'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Roles & Permissions */}
                    <div>
                      <div className="text-xs font-semibold text-white mb-2">Project Roles & RBAC</div>
                      <div className="divide-y divide-[#1E2332] rounded border border-[#232836] bg-[#0E121B]">
                        {activeProject.roles.map((role) => (
                          <div key={role.id} className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="font-semibold text-white">{role.name}</div>
                              <div className="text-[11px] text-[#8C96AA]">{role.description}</div>
                            </div>
                            <div className="font-mono text-[11px] text-[#38C6F4]">
                              {[
                                role.canCreateApps && 'create',
                                role.canUpdateApps && 'update',
                                role.canSyncApps && 'sync',
                                role.canDeleteApps && 'delete',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#232836] bg-[#0D1017] overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-[#232836] bg-[#141822] text-xs font-mono text-[#E6E9F0]">
                      Generated AppProject Manifest (argoproj.io/v1alpha1)
                    </div>
                    <pre className="p-4 text-xs font-mono text-[#D5DAE6] overflow-x-auto max-h-80 leading-5">
                      {appProjectYaml}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          )
        )}

        {tab === 'registries' && (
          <div className="space-y-4">
            {gitops.containerRegistries.length === 0 ? (
              <div className="rounded-lg border border-[#232836] bg-[#121620] px-6 py-14 text-center space-y-3">
                <div className="w-11 h-11 rounded-full bg-[#192030] border border-[#273147] flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5 text-[#38C6F4]" />
                </div>
                <h2 className="text-base font-semibold text-white">No container registries configured</h2>
                <p className="text-xs text-[#9BA5BA] max-w-md mx-auto">
                  Add container registry credentials to automatically supply Kubernetes imagePullSecrets for private application workloads.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={openRegistryModal}
                    className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold cursor-pointer"
                  >
                    Add Container Registry
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="rounded-lg border border-[#232A3C] bg-[#121620] px-4 py-3 text-xs text-[#9BA5BA] flex items-center gap-2.5">
                  <Lock className="w-4 h-4 text-[#38C6F4] shrink-0" />
                  <span>
                    Container Registry credentials are stored separately from Git, Helm, OCI chart, and Cluster API credentials and provision Kubernetes <span className="font-mono text-white">imagePullSecrets</span> for runtime image pulls.
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {gitops.containerRegistries.map((reg) => {
                    const proj = gitops.projects.find((p) => p.id === reg.projectId);
                    return (
                      <div
                        key={reg.id}
                        className="rounded-lg border border-[#232836] bg-[#121620] p-4 space-y-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="text-sm font-semibold text-white">{reg.name}</div>
                            <div className="font-mono text-[11px] text-[#38C6F4] mt-0.5">
                              {reg.registryUrl}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => deleteContainerRegistry(reg.id)}
                            className="p-1 text-[#8C96AA] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1E2434] text-[11px]">
                          <div>
                            <span className="text-[#8C96AA]">ImagePullSecret: </span>
                            <span className="font-mono text-white">{reg.imagePullSecretName}</span>
                          </div>
                          <div>
                            <span className="text-[#8C96AA]">Project: </span>
                            <span className="text-white">{proj?.name || 'default'}</span>
                          </div>
                          <div>
                            <span className="text-[#8C96AA]">Secret Preview: </span>
                            <span className="font-mono text-[#9BA5BA]">{reg.maskedSecretPreview}</span>
                          </div>
                          <div>
                            <span className="text-[#8C96AA]">Verified: </span>
                            <span className="text-emerald-400 tabular-nums">
                              {formatRelativeTime(reg.lastVerifiedAt)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Create AppProject Modal */}
      {projectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-lg border border-[#252C3D] bg-[#10131B] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Create AppProject</h3>
              <button
                type="button"
                onClick={() => setProjectModalOpen(false)}
                className="p-1 text-[#8C96AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="space-y-3 text-xs">
              <div>
                <label className="block text-[#C8D0E0] mb-1">Project Name *</label>
                <input
                  type="text"
                  required
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  placeholder="e.g. platform-core"
                  className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[#C8D0E0] mb-1">Tenant Organization</label>
                <input
                  type="text"
                  value={tenantOrg}
                  onChange={(e) => setTenantOrg(e.target.value)}
                  placeholder="e.g. Engineering Platform Team"
                  className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#C8D0E0] mb-1">Initial Allowed Cluster & Namespace Pattern</label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={destClusterId}
                    onChange={(e) => setDestClusterId(e.target.value)}
                    className="rounded border border-[#262C3D] bg-[#141822] px-2.5 py-2 text-white"
                  >
                    <option value="*">All Registered Clusters (*)</option>
                    {gitops.clusters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={destNamespacePattern}
                    onChange={(e) => setDestNamespacePattern(e.target.value)}
                    placeholder="e.g. team-* or *"
                    className="rounded border border-[#262C3D] bg-[#141822] px-2.5 py-2 font-mono text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[#C8D0E0] mb-1">Description</label>
                <input
                  type="text"
                  value={projDesc}
                  onChange={(e) => setProjDesc(e.target.value)}
                  className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-[#C8D0E0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={enforceIsolation}
                  onChange={(e) => setEnforceIsolation(e.target.checked)}
                />
                <span>Enforce strict multi-tenant destination & repo isolation</span>
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#232836]">
                <button
                  type="button"
                  onClick={() => setProjectModalOpen(false)}
                  className="px-3.5 py-2 rounded border border-[#283044] bg-[#151A26] text-[#C8D0E0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-[#0278D5] text-white font-semibold cursor-pointer"
                >
                  Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Container Registry Modal */}
      {regModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-lg border border-[#252C3D] bg-[#10131B] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Add Container Registry Credential</h3>
              <button
                type="button"
                onClick={() => setRegModalOpen(false)}
                className="p-1 text-[#8C96AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRegistry} className="space-y-3 text-xs">
              <div>
                <label className="block text-[#C8D0E0] mb-1">Display Name *</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. AWS ECR Prod"
                  className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-[#C8D0E0] mb-1">Registry URL *</label>
                <input
                  type="text"
                  required
                  value={regUrl}
                  onChange={(e) => setRegUrl(e.target.value)}
                  placeholder="123456789012.dkr.ecr.us-east-1.amazonaws.com"
                  className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 font-mono text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#C8D0E0] mb-1">ImagePullSecret Name *</label>
                  <input
                    type="text"
                    required
                    value={regPullSecret}
                    onChange={(e) => setRegPullSecret(e.target.value)}
                    className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[#C8D0E0] mb-1">AppProject</label>
                  <select
                    value={regProjectId}
                    onChange={(e) => setRegProjectId(e.target.value)}
                    className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-white"
                  >
                    <option value="default">default (Argo CD system project)</option>
                    {gitops.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[#C8D0E0] mb-1">Credential Mode</label>
                <select
                  value={regAuthType}
                  onChange={(e) =>
                    setRegAuthType(e.target.value as GitOpsContainerRegistry['authType'])
                  }
                  className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-white"
                >
                  <option value="Token">Registry Token (Write-Only)</option>
                  <option value="UsernamePassword">Username & Password (Write-Only)</option>
                  <option value="ReusedCIConnector">Reuse Authorized CI Registry Connector</option>
                </select>
              </div>
              {regAuthType === 'ReusedCIConnector' ? (
                <div>
                  <label className="block text-[#C8D0E0] mb-1">CI Registry Connector</label>
                  <select
                    value={regConnectorId}
                    onChange={(e) => setRegConnectorId(e.target.value)}
                    className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-white"
                  >
                    {ciDockerConnectors.length === 0 ? (
                      <option value="">No CI registry connectors found</option>
                    ) : (
                      ciDockerConnectors.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.type})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#C8D0E0] mb-1">Username</label>
                    <input
                      type="text"
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[#C8D0E0] mb-1">Secret / Token (Write-Only)</label>
                    <input
                      type="password"
                      required
                      value={regSecretInput}
                      onChange={(e) => setRegSecretInput(e.target.value)}
                      className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-white"
                    />
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t border-[#232836]">
                <button
                  type="button"
                  onClick={() => setRegModalOpen(false)}
                  className="px-3.5 py-2 rounded border border-[#283044] bg-[#151A26] text-[#C8D0E0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-[#0278D5] text-white font-semibold cursor-pointer"
                >
                  Save Registry Credential
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
};
