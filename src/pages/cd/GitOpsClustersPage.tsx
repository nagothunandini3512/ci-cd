import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { Layout } from '../../components/Layout';
import { DataTable, DataTableColumn } from '../../components/DataTable';
import { ClusterConnectionIndicator } from '../../components/cd/GitOpsStatusBadge';
import { useGitOps } from '../../context/GitOpsContext';
import {
  ClusterConnectionMethod,
  ClusterValidationChecks,
  GitOpsCluster,
  KubernetesDistribution,
} from '../../types/gitops';
import {
  ParsedKubeconfigContext,
  SAMPLE_KUBECONFIG_TEMPLATE,
  parseKubeconfigYaml,
} from '../../services/gitops/kubeconfigParser';
import { createId, formatRelativeTime } from '../../utils/formatters';

const DISTRIBUTIONS: KubernetesDistribution[] = [
  'EKS',
  'RKE2',
  'GKE',
  'AKS',
  'Kubeadm',
  'OpenShift',
  'Other',
];

export const GitOpsClustersPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { gitops, upsertCluster, validateClusterChecks, recheckCluster, deleteCluster } =
    useGitOps();

  const [modalOpen, setModalOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Registration Form State
  const [clusterName, setClusterName] = useState('');
  const [distribution, setDistribution] = useState<KubernetesDistribution>('EKS');
  const [description, setDescription] = useState('');
  const [connectionMethod, setConnectionMethod] =
    useState<ClusterConnectionMethod>('Kubeconfig');
  const [allowedNamespacesText, setAllowedNamespacesText] = useState('');

  // Method A: Kubeconfig
  const [kubeconfigYaml, setKubeconfigYaml] = useState('');
  const [parsedContexts, setParsedContexts] = useState<ParsedKubeconfigContext[]>([]);
  const [kubeconfigError, setKubeconfigError] = useState<string | null>(null);
  const [selectedContextName, setSelectedContextName] = useState('');

  // Method B: API Credentials
  const [apiEndpoint, setApiEndpoint] = useState('');
  const [bearerToken, setBearerToken] = useState('');
  const [caCertificate, setCaCertificate] = useState('');
  const [tlsVerify, setTlsVerify] = useState(true);
  const [leastPrivilegeSa, setLeastPrivilegeSa] = useState('argocd-central-deployer');

  // Validation Checks State
  const [validationState, setValidationState] = useState<{
    status: GitOpsCluster['connectionStatus'];
    checks: ClusterValidationChecks;
    error?: string;
  } | null>(null);

  const selectedContext = useMemo(
    () => parsedContexts.find((c) => c.contextName === selectedContextName),
    [parsedContexts, selectedContextName]
  );

  const resetForm = () => {
    setClusterName('');
    setDistribution('EKS');
    setDescription('');
    setConnectionMethod('Kubeconfig');
    setAllowedNamespacesText('');
    setKubeconfigYaml('');
    setParsedContexts([]);
    setKubeconfigError(null);
    setSelectedContextName('');
    setApiEndpoint('');
    setBearerToken('');
    setCaCertificate('');
    setTlsVerify(true);
    setLeastPrivilegeSa('argocd-central-deployer');
    setValidationState(null);
  };

  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      resetForm();
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleParseKubeconfig = (raw: string) => {
    setKubeconfigYaml(raw);
    const res = parseKubeconfigYaml(raw);
    if (!res.valid) {
      setParsedContexts([]);
      setSelectedContextName('');
      setKubeconfigError(res.error || 'Failed to parse kubeconfig YAML.');
      return;
    }
    setKubeconfigError(null);
    setParsedContexts(res.contexts);
    const def = res.currentContext || res.contexts[0].contextName;
    setSelectedContextName(def);
    const matched = res.contexts.find((c) => c.contextName === def);
    if (matched) {
      setApiEndpoint(matched.apiEndpoint);
      setTlsVerify(matched.tlsVerify);
      if (matched.namespace) setAllowedNamespacesText(matched.namespace);
    }
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleParseKubeconfig(String(reader.result || ''));
    };
    reader.readAsText(file);
  };

  const runValidation = () => {
    const namespaces = allowedNamespacesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const effectiveEndpoint =
      connectionMethod === 'Kubeconfig' ? selectedContext?.apiEndpoint || apiEndpoint : apiEndpoint;
    const effectiveTls =
      connectionMethod === 'Kubeconfig' ? selectedContext?.tlsVerify ?? tlsVerify : tlsVerify;
    const hasCa =
      connectionMethod === 'Kubeconfig'
        ? Boolean(selectedContext?.hasCaData)
        : Boolean(caCertificate.trim());
    const hasAuth =
      connectionMethod === 'Kubeconfig'
        ? Boolean(selectedContext)
        : Boolean(bearerToken.trim());

    const res = validateClusterChecks({
      apiEndpoint: effectiveEndpoint,
      tlsVerify: effectiveTls,
      hasCaCertificate: hasCa,
      hasTokenOrAuth: hasAuth,
      allowedNamespaces: namespaces,
    });
    setValidationState(res);
    return res;
  };

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    const namespaces = allowedNamespacesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const check = validationState || runValidation();
    const effectiveEndpoint =
      connectionMethod === 'Kubeconfig' ? selectedContext?.apiEndpoint || apiEndpoint : apiEndpoint;

    upsertCluster({
      id: createId('gcl'),
      name: clusterName.trim(),
      distribution,
      description: description.trim() || undefined,
      apiEndpoint: effectiveEndpoint.trim(),
      kubernetesVersion: 'v1.30.4',
      connectionMethod,
      selectedContext: connectionMethod === 'Kubeconfig' ? selectedContextName : undefined,
      allowedNamespaces: namespaces,
      tlsVerify: connectionMethod === 'Kubeconfig' ? selectedContext?.tlsVerify ?? tlsVerify : tlsVerify,
      hasCaCertificate:
        connectionMethod === 'Kubeconfig'
          ? Boolean(selectedContext?.hasCaData)
          : Boolean(caCertificate.trim()),
      caFingerprint: selectedContext?.caFingerprint || (caCertificate.trim() ? 'SHA256:USER:CA:PEM' : undefined),
      authModeLabel:
        connectionMethod === 'Kubeconfig'
          ? 'Scoped SA Token (Admin Kubeconfig Not Retained)'
          : 'Least-Privilege ServiceAccount Token',
      leastPrivilegeServiceAccount: leastPrivilegeSa.trim() || 'argocd-central-deployer',
      connectionStatus: check.status,
      lastCheckedAt: new Date().toISOString(),
      lastError: check.error,
      validationChecks: check.checks,
    });
    setModalOpen(false);
    resetForm();
  };

  const columns: DataTableColumn<GitOpsCluster>[] = [
    {
      key: 'name',
      header: 'Cluster',
      sortable: true,
      sortValue: (c) => c.name,
      render: (c) => (
        <div>
          <div className="font-semibold text-white flex items-center gap-2">
            <Server className="w-3.5 h-3.5 text-[#38C6F4]" />
            <span>{c.name}</span>
          </div>
          <div className="text-[11px] font-mono text-[#8C96AA] truncate max-w-xs mt-0.5">
            {c.apiEndpoint}
          </div>
        </div>
      ),
    },
    {
      key: 'dist',
      header: 'Distribution & Version',
      render: (c) => (
        <div>
          <div className="text-xs font-medium text-[#E6E9F0]">{c.distribution}</div>
          <div className="text-[11px] font-mono text-[#7B859C]">{c.kubernetesVersion}</div>
        </div>
      ),
    },
    {
      key: 'envs',
      header: 'Associated Environments',
      render: (c) => {
        const envs = gitops.environments.filter((e) =>
          e.clusterBindings.some((b) => b.clusterId === c.id)
        );
        return (
          <div className="text-xs text-[#C8D0E0]">
            {envs.length > 0 ? envs.map((e) => e.name).join(' · ') : 'Unassigned'}
          </div>
        );
      },
    },
    {
      key: 'ns',
      header: 'Allowed Namespaces',
      render: (c) => (
        <div className="text-[11px] font-mono text-[#9BA5BA] max-w-[200px] truncate">
          {c.allowedNamespaces.join(', ') || 'None'}
        </div>
      ),
    },
    {
      key: 'apps',
      header: 'Deployed Apps',
      align: 'right',
      render: (c) => {
        const count = gitops.applications.filter((a) => a.clusterId === c.id).length;
        return <span className="font-mono tabular-nums text-white">{count}</span>;
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (c) => (
        <div>
          <ClusterConnectionIndicator status={c.connectionStatus} />
          <div className="text-[11px] text-[#7B859C] mt-0.5 tabular-nums">
            {formatRelativeTime(c.lastCheckedAt)}
          </div>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (c) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => recheckCluster(c.id)}
            className="p-1.5 rounded border border-[#262E42] bg-[#161B26] hover:text-white text-[#9BA5BA] cursor-pointer"
            title="Test API Connectivity"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteId(c.id)}
            className="p-1.5 rounded border border-[#262E42] bg-[#161B26] hover:text-rose-400 text-[#9BA5BA] cursor-pointer"
            title="Deregister Cluster"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <Layout
      breadcrumbs={[{ label: 'CD (GitOps)', to: '/cd' }, { label: 'Clusters' }]}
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
            onClick={() => {
              resetForm();
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Register Cluster</span>
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {gitops.clusters.length > 0 && (
          <div className="rounded-lg border border-[#232A3C] bg-[#121620] px-4 py-3 flex items-start gap-3 text-xs">
            <ShieldCheck className="w-4 h-4 text-[#38C6F4] shrink-0 mt-0.5" />
            <div className="text-[#9BA5BA]">
              <span className="font-semibold text-white">Agentless Kubernetes API Integration:</span>{' '}
              Centralized Argo CD connects directly to customer Kubernetes API endpoints using scoped Service Accounts and TLS CA verification. No GitOps agent or in-cluster Argo CD installation is required.
            </div>
          </div>
        )}

        <DataTable
          data={gitops.clusters}
          columns={columns}
          rowKey={(c) => c.id}
          emptyTitle="No clusters registered"
          emptyDescription="Register a Kubernetes cluster to deploy and manage your applications."
          emptyAction={
            <button
              type="button"
              onClick={() => {
                resetForm();
                setModalOpen(true);
              }}
              className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold cursor-pointer"
            >
              Register Cluster
            </button>
          }
        />
      </div>

      {/* Register Cluster Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-lg border border-[#252C3D] bg-[#10131B] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#232836] flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-bold text-white">Register External Kubernetes Cluster</h2>
                <p className="text-xs text-[#8C96AA] mt-0.5">
                  Direct Kubernetes API connectivity from centralized Argo CD — no agents installed on customer clusters.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded text-[#8C96AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRegister} className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Cluster Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={clusterName}
                    onChange={(e) => setClusterName(e.target.value)}
                    placeholder="e.g. eks-staging-eu"
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Kubernetes Distribution *
                  </label>
                  <select
                    value={distribution}
                    onChange={(e) => setDistribution(e.target.value as KubernetesDistribution)}
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  >
                    {DISTRIBUTIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Allowed Namespaces *
                  </label>
                  <input
                    type="text"
                    required
                    value={allowedNamespacesText}
                    onChange={(e) => setAllowedNamespacesText(e.target.value)}
                    placeholder="e.g. app-dev, app-staging"
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs font-mono text-white"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Customer production or staging cluster..."
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              {/* Connection Method Tabs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setConnectionMethod('Kubeconfig');
                    setValidationState(null);
                  }}
                  className={`rounded-lg border p-3 text-left cursor-pointer ${
                    connectionMethod === 'Kubeconfig'
                      ? 'border-[#00ADE4] bg-[#131F33]'
                      : 'border-[#252C3D] bg-[#131722]'
                  }`}
                >
                  <div className="text-xs font-semibold text-white">Method A: Kubeconfig YAML</div>
                  <div className="text-[11px] text-[#8C96AA] mt-0.5">
                    Upload or paste kubeconfig to parse contexts & extract endpoint/CA; admin credentials are not permanently retained.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setConnectionMethod('ApiCredentials');
                    setValidationState(null);
                  }}
                  className={`rounded-lg border p-3 text-left cursor-pointer ${
                    connectionMethod === 'ApiCredentials'
                      ? 'border-[#00ADE4] bg-[#131F33]'
                      : 'border-[#252C3D] bg-[#131722]'
                  }`}
                >
                  <div className="text-xs font-semibold text-white">
                    Method B: Kubernetes API Credentials
                  </div>
                  <div className="text-[11px] text-[#8C96AA] mt-0.5">
                    Provide API server endpoint, least-privilege Service Account bearer token, and CA certificate.
                  </div>
                </button>
              </div>

              {connectionMethod === 'Kubeconfig' ? (
                <div className="rounded-lg border border-[#232836] bg-[#131722] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">Upload or Paste Kubeconfig YAML</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleParseKubeconfig(SAMPLE_KUBECONFIG_TEMPLATE)}
                        className="text-[11px] text-[#38C6F4] hover:underline cursor-pointer"
                      >
                        Load Sample Multi-Context Kubeconfig
                      </button>
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#283145] bg-[#171D2B] text-xs text-[#E6E9F0] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload YAML</span>
                        <input
                          type="file"
                          accept=".yaml,.yml,.conf,.kubeconfig,text/yaml"
                          onChange={handleUploadFile}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <textarea
                    rows={6}
                    value={kubeconfigYaml}
                    onChange={(e) => handleParseKubeconfig(e.target.value)}
                    placeholder="Paste kubeconfig YAML here..."
                    className="w-full rounded border border-[#262C3D] bg-[#0D1017] p-3 text-xs font-mono text-white"
                  />

                  {kubeconfigError && (
                    <div className="rounded border border-rose-500/40 bg-rose-950/20 px-3 py-2 text-xs text-rose-300">
                      {kubeconfigError}
                    </div>
                  )}

                  {parsedContexts.length > 0 && (
                    <div className="space-y-3 pt-1">
                      <div>
                        <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                          Select Parsed Context ({parsedContexts.length} available)
                        </label>
                        <select
                          value={selectedContextName}
                          onChange={(e) => {
                            const nextName = e.target.value;
                            setSelectedContextName(nextName);
                            const matched = parsedContexts.find((c) => c.contextName === nextName);
                            if (matched) {
                              setApiEndpoint(matched.apiEndpoint);
                              setTlsVerify(matched.tlsVerify);
                              if (matched.namespace) setAllowedNamespacesText(matched.namespace);
                            }
                          }}
                          className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                        >
                          {parsedContexts.map((ctx) => (
                            <option key={ctx.contextName} value={ctx.contextName}>
                              {ctx.contextName} ({ctx.apiEndpoint})
                            </option>
                          ))}
                        </select>
                      </div>

                      {selectedContext && (
                        <div className="rounded border border-[#252E42] bg-[#0E131D] p-3 text-xs space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[#8C96AA]">Extracted API Endpoint:</span>
                            <span className="font-mono text-[#38C6F4]">{selectedContext.apiEndpoint}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-[#8C96AA]">CA Verification:</span>
                            <span className="font-mono text-emerald-400">
                              {selectedContext.tlsVerify
                                ? selectedContext.caFingerprint || 'Enabled'
                                : 'TLS Verify Disabled'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-[#8C96AA]">Auth Mode:</span>
                            <span className="text-[#E6E9F0]">{selectedContext.authSummary}</span>
                          </div>
                          {selectedContext.isPrivilegedAdminPattern && (
                            <div className="mt-2 pt-2 border-t border-[#1E2536] flex items-start gap-2 text-[11px] text-amber-300">
                              <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>
                                Privileged admin credentials in this kubeconfig will NOT be permanently stored. Centralized Argo CD exchanges/binds a least-privilege ServiceAccount ({leastPrivilegeSa}) scoped to allowed namespaces.
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-lg border border-[#232836] bg-[#131722] p-4 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Kubernetes API Endpoint *
                      </label>
                      <input
                        type="text"
                        required
                        value={apiEndpoint}
                        onChange={(e) => setApiEndpoint(e.target.value)}
                        placeholder="https://k8s-api.customer.io:6443"
                        className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Least-Privilege Service Account Name
                      </label>
                      <input
                        type="text"
                        value={leastPrivilegeSa}
                        onChange={(e) => setLeastPrivilegeSa(e.target.value)}
                        className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                      Service Account Bearer Token (Write-Only) *
                    </label>
                    <input
                      type="password"
                      value={bearerToken}
                      onChange={(e) => setBearerToken(e.target.value)}
                      placeholder="eyJhbGciOiJSUzI1NiIsImtpZCI6..."
                      className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                      CA Certificate (PEM)
                    </label>
                    <textarea
                      rows={3}
                      value={caCertificate}
                      onChange={(e) => setCaCertificate(e.target.value)}
                      placeholder="-----BEGIN CERTIFICATE-----"
                      className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs text-[#C8D0E0] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tlsVerify}
                      onChange={(e) => setTlsVerify(e.target.checked)}
                    />
                    <span>Verify Kubernetes API TLS Certificate (Recommended, enabled by default)</span>
                  </label>
                  {!tlsVerify && (
                    <div className="rounded border border-amber-500/40 bg-amber-950/25 px-3 py-2 flex items-start gap-2 text-xs text-amber-200">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        Disabling TLS verification exposes Kubernetes API traffic to MITM interception and is discouraged for production clusters.
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Validation Buttons & Results */}
              <div className="rounded-lg border border-[#232836] bg-[#131722] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">Pre-Registration Verification</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={runValidation}
                      className="px-2.5 py-1.5 rounded border border-[#2A3347] bg-[#161D2C] hover:bg-[#1F293D] text-xs text-[#38C6F4] cursor-pointer"
                    >
                      Test Connectivity
                    </button>
                    <button
                      type="button"
                      onClick={runValidation}
                      className="px-2.5 py-1.5 rounded border border-[#2A3347] bg-[#161D2C] hover:bg-[#1F293D] text-xs text-[#38C6F4] cursor-pointer"
                    >
                      Validate Authentication
                    </button>
                    <button
                      type="button"
                      onClick={runValidation}
                      className="px-2.5 py-1.5 rounded border border-[#2A3347] bg-[#161D2C] hover:bg-[#1F293D] text-xs text-[#38C6F4] cursor-pointer"
                    >
                      Validate Required Permissions
                    </button>
                  </div>
                </div>

                {validationState && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      {[
                        { label: 'API Connectivity', val: validationState.checks.connectivity },
                        { label: 'Authentication', val: validationState.checks.authentication },
                        { label: 'RBAC Permissions', val: validationState.checks.permissions },
                      ].map((chk) => (
                        <div
                          key={chk.label}
                          className="rounded border border-[#232836] bg-[#0D1017] px-3 py-2 flex items-center justify-between"
                        >
                          <span className="text-[#9BA5BA]">{chk.label}</span>
                          {chk.val === 'Passed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          ) : chk.val === 'Failed' ? (
                            <XCircle className="w-3.5 h-3.5 text-rose-400" />
                          ) : (
                            <span className="text-[11px] text-slate-400">Pending</span>
                          )}
                        </div>
                      ))}
                    </div>
                    {validationState.error ? (
                      <div className="rounded border border-rose-500/40 bg-rose-950/20 px-3 py-2 text-xs text-rose-200">
                        {validationState.error}
                      </div>
                    ) : (
                      <div className="rounded border border-emerald-500/40 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-200">
                        {validationState.checks.message}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#232836] flex items-center justify-end gap-2">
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
                  Register Cluster
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-lg border border-[#283044] bg-[#10131B] p-6 space-y-4">
            <h3 className="text-sm font-bold text-white">Deregister Kubernetes Cluster?</h3>
            <p className="text-xs text-[#9BA5BA]">
              Removes this cluster credential from centralized Argo CD. Running customer workloads inside the cluster are not deleted.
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
                  deleteCluster(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="px-3.5 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
              >
                Deregister Cluster
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};
