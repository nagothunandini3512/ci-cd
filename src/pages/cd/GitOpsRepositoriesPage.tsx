import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FolderGit2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { Layout } from '../../components/Layout';
import { DataTable, DataTableColumn } from '../../components/DataTable';
import { ClusterConnectionIndicator } from '../../components/cd/GitOpsStatusBadge';
import { useGitOps } from '../../context/GitOpsContext';
import { useApp } from '../../context/AppContext';
import {
  GitOpsRepoAuthMethod,
  GitOpsRepoType,
  GitOpsRepository,
} from '../../types/gitops';
import { createId, formatRelativeTime } from '../../utils/formatters';

const AUTH_METHODS_BY_TYPE: Record<GitOpsRepoType, { id: GitOpsRepoAuthMethod; label: string }[]> = {
  Git: [
    { id: 'Public', label: 'Public / Anonymous' },
    { id: 'UsernamePassword', label: 'Username & Password' },
    { id: 'PersonalAccessToken', label: 'Personal Access Token (PAT)' },
    { id: 'SSHKey', label: 'SSH Private Key' },
    { id: 'GitHubApp', label: 'GitHub App Authentication' },
    { id: 'ExistingCredential', label: 'Existing Stored CI Credential' },
  ],
  Helm: [
    { id: 'Public', label: 'Public / Anonymous' },
    { id: 'UsernamePassword', label: 'Username & Password' },
    { id: 'PersonalAccessToken', label: 'Personal Access Token' },
    { id: 'ExistingCredential', label: 'Existing Stored CI Credential' },
  ],
  OCI: [
    { id: 'Public', label: 'Public / Anonymous' },
    { id: 'UsernamePassword', label: 'Username & Password' },
    { id: 'PersonalAccessToken', label: 'Registry Token / PAT' },
    { id: 'ExistingCredential', label: 'Existing Stored CI Credential' },
  ],
};

export const GitOpsRepositoriesPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { state: ciState } = useApp();
  const {
    gitops,
    upsertRepository,
    testRepositoryConnection,
    refreshRepository,
    deleteRepository,
  } = useGitOps();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | GitOpsRepoType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRepoId, setEditingRepoId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form state (never pre-populates stored plaintext secrets)
  const [name, setName] = useState('');
  const [repoType, setRepoType] = useState<GitOpsRepoType>('Git');
  const [url, setUrl] = useState('');
  const [authMethod, setAuthMethod] = useState<GitOpsRepoAuthMethod>('PersonalAccessToken');
  const [projectId, setProjectId] = useState(gitops.projects[0]?.id || 'default');
  const [username, setUsername] = useState('');
  const [secretValue, setSecretValue] = useState('');
  const [githubAppId, setGithubAppId] = useState('');
  const [githubInstallationId, setGithubInstallationId] = useState('');
  const [reusedCredId, setReusedCredId] = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const compatibleCiCredentials = useMemo(() => {
    const connItems = ciState.connectors
      .filter((c) => ['GitHub', 'GitLab', 'Bitbucket', 'Nexus', 'DockerRegistry'].includes(c.type))
      .map((c) => ({ id: c.id, label: `Connector: ${c.name} (${c.type})` }));
    const secItems = ciState.secrets.map((s) => ({
      id: s.id,
      label: `Secret: ${s.name} (${s.maskedPreview})`,
    }));
    return [...connItems, ...secItems];
  }, [ciState.connectors, ciState.secrets]);

  const openAddModal = () => {
    setEditingRepoId(null);
    setName('');
    setRepoType('Git');
    setUrl('');
    setAuthMethod('PersonalAccessToken');
    setProjectId(gitops.projects[0]?.id || 'default');
    setUsername('');
    setSecretValue('');
    setGithubAppId('');
    setGithubInstallationId('');
    setReusedCredId(compatibleCiCredentials[0]?.id || '');
    setTestResult(null);
    setModalOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      openAddModal();
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openEditModal = (repo: GitOpsRepository) => {
    setEditingRepoId(repo.id);
    setName(repo.name);
    setRepoType(repo.type);
    setUrl(repo.url);
    setAuthMethod(repo.authMethod);
    setProjectId(repo.associatedProjectId || gitops.projects[0]?.id || 'default');
    setUsername('');
    setSecretValue('');
    setGithubAppId(repo.githubAppMeta?.appId || '');
    setGithubInstallationId(repo.githubAppMeta?.installationId || '');
    setReusedCredId(repo.credentialRefId || compatibleCiCredentials[0]?.id || '');
    setTestResult(null);
    setModalOpen(true);
  };

  const handleTest = () => {
    const res = testRepositoryConnection({
      url,
      type: repoType,
      authMethod,
      credentialInput: secretValue || (editingRepoId ? 'existing-vault-secret' : ''),
      githubAppId,
      githubInstallationId,
      reusedCredentialId: reusedCredId,
    });
    setTestResult(res);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const reusedObj = compatibleCiCredentials.find((c) => c.id === reusedCredId);
    upsertRepository({
      id: editingRepoId || createId('grepo'),
      name: name.trim(),
      type: repoType,
      url: url.trim(),
      authMethod,
      associatedProjectId: projectId || 'default',
      connectionStatus: testResult?.ok ? 'Connected' : editingRepoId ? 'Connected' : 'Unverified',
      lastCheckedAt: new Date().toISOString(),
      lastCheckMessage: testResult?.message || 'Saved to centralized Argo CD repository store',
      credentialRefId: authMethod === 'ExistingCredential' ? reusedCredId : undefined,
      credentialLabel: authMethod === 'ExistingCredential' ? reusedObj?.label : undefined,
      githubAppMeta:
        authMethod === 'GitHubApp'
          ? {
              appId: githubAppId.trim(),
              installationId: githubInstallationId.trim(),
              hasPrivateKey: Boolean(secretValue.trim() || editingRepoId),
            }
          : undefined,
      rawSecretInput: secretValue,
    });
    setModalOpen(false);
  };

  const filteredRepos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gitops.repositories.filter((r) => {
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || r.url.toLowerCase().includes(q);
    });
  }, [gitops.repositories, search, typeFilter]);

  const columns: DataTableColumn<GitOpsRepository>[] = [
    {
      key: 'name',
      header: 'Repository',
      sortable: true,
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <div className="font-semibold text-white flex items-center gap-2">
            <FolderGit2 className="w-3.5 h-3.5 text-[#38C6F4]" />
            <span>{r.name}</span>
          </div>
          <div className="text-[11px] font-mono text-[#8C96AA] truncate max-w-xs mt-0.5">{r.url}</div>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (r) => (
        <span className="text-xs text-[#D5DAE6]">
          {r.type === 'Git' ? 'Git Repository' : r.type === 'Helm' ? 'Helm Repository' : 'OCI Helm Registry'}
        </span>
      ),
    },
    {
      key: 'auth',
      header: 'Authentication',
      render: (r) => (
        <div>
          <div className="text-xs text-[#E6E9F0]">{r.authMethod}</div>
          {r.maskedSecretPreview && (
            <div className="text-[11px] font-mono text-[#7B859C] flex items-center gap-1 mt-0.5">
              <Lock className="w-3 h-3" />
              <span>{r.maskedSecretPreview}</span>
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'project',
      header: 'Project',
      render: (r) => {
        const p = gitops.projects.find((pr) => pr.id === r.associatedProjectId);
        return (
          <span className="text-xs text-[#C8D0E0]">
            {p?.name || (r.associatedProjectId === 'default' ? 'default' : '—')}
          </span>
        );
      },
    },
    {
      key: 'apps',
      header: 'Apps Using',
      align: 'right',
      render: (r) => {
        const count = gitops.applications.filter((a) =>
          a.sources.some((s) => s.repoId === r.id)
        ).length;
        return <span className="font-mono tabular-nums text-white">{count}</span>;
      },
    },
    {
      key: 'status',
      header: 'Connection Status',
      render: (r) => (
        <div>
          <ClusterConnectionIndicator status={r.connectionStatus} />
          <div className="text-[11px] text-[#7B859C] mt-0.5 tabular-nums">
            {formatRelativeTime(r.lastCheckedAt)}
          </div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => refreshRepository(r.id)}
            className="p-1.5 rounded border border-[#262E42] bg-[#161B26] hover:text-white text-[#9BA5BA] cursor-pointer"
            title="Test & Refresh Connection"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => openEditModal(r)}
            className="p-1.5 rounded border border-[#262E42] bg-[#161B26] hover:text-white text-[#9BA5BA] cursor-pointer"
            title="Edit Repository"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteId(r.id)}
            className="p-1.5 rounded border border-[#262E42] bg-[#161B26] hover:text-rose-400 text-[#9BA5BA] cursor-pointer"
            title="Delete Repository"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <Layout
      breadcrumbs={[{ label: 'CD (GitOps)', to: '/cd' }, { label: 'Repositories' }]}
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
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Connect Repository</span>
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {gitops.repositories.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6B768C] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Git, Helm, or OCI repositories..."
                  className="pl-9 pr-3 py-2 w-72 rounded-md border border-[#252C3D] bg-[#121620] text-xs text-white placeholder-[#6B768C]"
                />
              </div>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | GitOpsRepoType)}
                className="rounded-md border border-[#252C3D] bg-[#121620] px-3 py-2 text-xs text-white"
              >
                <option value="all">All Repository Types</option>
                <option value="Git">Git Repository</option>
                <option value="Helm">Traditional Helm Repository</option>
                <option value="OCI">OCI Helm Registry</option>
              </select>
            </div>
            <div className="text-xs text-[#8C96AA] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-400" />
              <span>Credentials stored in write-only vault; plaintext secrets never displayed.</span>
            </div>
          </div>
        )}

        <DataTable
          data={filteredRepos}
          columns={columns}
          rowKey={(r) => r.id}
          emptyTitle="No repositories connected"
          emptyDescription="Connect a Git repository, Helm repository or OCI registry to configure your deployment source."
          emptyAction={
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold cursor-pointer"
            >
              Connect Repository
            </button>
          }
        />
      </div>

      {/* Add / Edit Repository Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-lg border border-[#252C3D] bg-[#10131B] shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-[#232836] flex items-center justify-between">
              <h2 className="text-base font-bold text-white">
                {editingRepoId ? 'Edit GitOps Repository' : 'Add GitOps Repository'}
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
                    Repository Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. gitops-manifests"
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Repository Type *
                  </label>
                  <select
                    value={repoType}
                    onChange={(e) => {
                      const next = e.target.value as GitOpsRepoType;
                      setRepoType(next);
                      const validMethods = AUTH_METHODS_BY_TYPE[next].map((m) => m.id);
                      if (!validMethods.includes(authMethod)) {
                        setAuthMethod(validMethods[0]);
                      }
                    }}
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  >
                    <option value="Git">Git Repository</option>
                    <option value="Helm">Traditional Helm Repository</option>
                    <option value="OCI">OCI Helm Registry</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Repository URL *
                  </label>
                  <input
                    type="text"
                    required
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder={
                      repoType === 'OCI'
                        ? 'oci://ghcr.io/org/charts'
                        : repoType === 'Helm'
                        ? 'https://charts.example.com/helm/'
                        : 'https://github.com/org/gitops-manifests.git'
                    }
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Authentication Method *
                  </label>
                  <select
                    value={authMethod}
                    onChange={(e) => {
                      setAuthMethod(e.target.value as GitOpsRepoAuthMethod);
                      setTestResult(null);
                    }}
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  >
                    {AUTH_METHODS_BY_TYPE[repoType].map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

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
              </div>

              {/* Dynamic Auth Fields */}
              {authMethod === 'UsernamePassword' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-lg border border-[#232836] bg-[#131722] p-4">
                  <div>
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">Username</label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                      Password (Write-Only)
                    </label>
                    <input
                      type="password"
                      value={secretValue}
                      onChange={(e) => setSecretValue(e.target.value)}
                      placeholder={editingRepoId ? 'Leave blank to keep existing secret' : '••••••••'}
                      className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              )}

              {authMethod === 'PersonalAccessToken' && (
                <div className="rounded-lg border border-[#232836] bg-[#131722] p-4">
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Personal Access Token (Write-Only)
                  </label>
                  <input
                    type="password"
                    value={secretValue}
                    onChange={(e) => setSecretValue(e.target.value)}
                    placeholder={editingRepoId ? 'Leave blank to retain stored PAT' : 'ghp_... / glpat-...'}
                    className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
              )}

              {authMethod === 'SSHKey' && (
                <div className="rounded-lg border border-[#232836] bg-[#131722] p-4">
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    SSH Private Key (Write-Only, Never Displayed After Save)
                  </label>
                  <textarea
                    rows={4}
                    value={secretValue}
                    onChange={(e) => setSecretValue(e.target.value)}
                    placeholder={
                      editingRepoId
                        ? 'Leave blank to retain stored SSH private key'
                        : '-----BEGIN OPENSSH PRIVATE KEY-----'
                    }
                    className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
              )}

              {authMethod === 'GitHubApp' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-lg border border-[#232836] bg-[#131722] p-4">
                  <div>
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                      GitHub App ID *
                    </label>
                    <input
                      type="text"
                      value={githubAppId}
                      onChange={(e) => setGithubAppId(e.target.value)}
                      placeholder="e.g. 849201"
                      className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                      Installation ID *
                    </label>
                    <input
                      type="text"
                      value={githubInstallationId}
                      onChange={(e) => setGithubInstallationId(e.target.value)}
                      placeholder="e.g. 4821940"
                      className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                      GitHub App Private Key PEM (Write-Only)
                    </label>
                    <textarea
                      rows={3}
                      value={secretValue}
                      onChange={(e) => setSecretValue(e.target.value)}
                      placeholder={
                        editingRepoId
                          ? 'Leave blank to retain stored GitHub App private key'
                          : '-----BEGIN RSA PRIVATE KEY-----'
                      }
                      className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                    />
                  </div>
                </div>
              )}

              {authMethod === 'ExistingCredential' && (
                <div className="rounded-lg border border-[#232836] bg-[#131722] p-4 space-y-2">
                  <label className="block text-xs font-medium text-[#C8D0E0]">
                    Reuse Existing Compatible CI Credential (Read-Only Reference)
                  </label>
                  <select
                    value={reusedCredId}
                    onChange={(e) => setReusedCredId(e.target.value)}
                    className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs text-white"
                  >
                    {compatibleCiCredentials.length === 0 ? (
                      <option value="">No CI connectors or secrets available</option>
                    ) : (
                      compatibleCiCredentials.map((cred) => (
                        <option key={cred.id} value={cred.id}>
                          {cred.label}
                        </option>
                      ))
                    )}
                  </select>
                  <p className="text-[11px] text-[#7B859C]">
                    References existing CI connector or secret by ID without altering CI configuration.
                  </p>
                </div>
              )}

              {testResult && (
                <div
                  className={`rounded-md border px-3.5 py-2.5 flex items-start gap-2 text-xs ${
                    testResult.ok
                      ? 'border-emerald-500/40 bg-emerald-950/20 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-950/20 text-rose-200'
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <span>{testResult.message}</span>
                </div>
              )}

              <div className="pt-3 border-t border-[#232836] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleTest}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#2B354D] bg-[#161D2C] hover:bg-[#1E283D] text-xs font-medium text-[#38C6F4] cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Test Connection</span>
                </button>

                <div className="flex items-center gap-2">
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
                    {editingRepoId ? 'Save Changes' : 'Connect Repository'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-lg border border-[#283044] bg-[#10131B] p-6 space-y-4">
            <h3 className="text-sm font-bold text-white">Remove GitOps Repository?</h3>
            <p className="text-xs text-[#9BA5BA]">
              This detaches the repository from centralized Argo CD. Existing CI connectors and Git commits are unaffected.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-3 py-1.5 rounded border border-[#283044] bg-[#151A26] text-xs text-[#C8D0E0] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteRepository(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="px-3.5 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
              >
                Remove Repository
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};
