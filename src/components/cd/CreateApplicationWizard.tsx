import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  GitBranch,
  Layers,
  Package,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useGitOps } from '../../context/GitOpsContext';
import {
  DeploymentSourceType,
  GeneratedDeploymentSpec,
  GitOpsApplication,
  GitOpsApplicationSourceItem,
  GitOpsSyncPolicyConfig,
} from '../../types/gitops';
import {
  DEFAULT_AUTO_SYNC_POLICY,
  DEFAULT_MANUAL_SYNC_POLICY,
  buildApplicationResourceGraph,
} from '../../services/gitops/gitopsSeedData';
import {
  generateArgoApplicationYaml,
  generateDeploymentFilesFromSpec,
} from '../../services/gitops/argoYamlGenerator';
import { projectAuthService } from '../../services/gitops/gitopsServices';
import { createId, downloadTextFile } from '../../utils/formatters';

interface CreateApplicationWizardProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (apps: GitOpsApplication[]) => void;
}

const SOURCE_OPTIONS: {
  id: DeploymentSourceType;
  title: string;
  subtitle: string;
  Icon: React.ElementType;
}[] = [
  {
    id: 'KubernetesYAML',
    title: 'Kubernetes YAML Manifests',
    subtitle: 'Raw YAML manifests from a registered Git repository path',
    Icon: FileCode2,
  },
  {
    id: 'HelmGit',
    title: 'Helm Chart from Git',
    subtitle: 'Helm chart directory stored inside Git with values files',
    Icon: Package,
  },
  {
    id: 'HelmRepo',
    title: 'Helm Repository',
    subtitle: 'Traditional Helm repository (Nexus, ChartMuseum, Bitnami)',
    Icon: Package,
  },
  {
    id: 'OciHelm',
    title: 'OCI Helm Chart',
    subtitle: 'OCI-compliant container registry Helm chart (oci://...)',
    Icon: Layers,
  },
  {
    id: 'Kustomize',
    title: 'Kustomize',
    subtitle: 'Kustomize base or overlay directory with image/prefix overrides',
    Icon: GitBranch,
  },
  {
    id: 'MultiSource',
    title: 'Multi-Source Application',
    subtitle: 'Combine chart + separate Git values repo via $values references',
    Icon: Layers,
  },
  {
    id: 'GeneratedConfig',
    title: 'Generate Deployment Config',
    subtitle: 'No manifests yet? Generate K8s YAML or Helm Chart & commit/PR to Git',
    Icon: Sparkles,
  },
];

export const CreateApplicationWizard: React.FC<CreateApplicationWizardProps> = ({
  open,
  onClose,
  onCreated,
}) => {
  const { gitops, createApplications } = useGitOps();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  const firstGitRepo = useMemo(
    () => gitops.repositories.find((r) => r.type === 'Git') || gitops.repositories[0],
    [gitops.repositories]
  );
  const firstHelmRepo = useMemo(
    () => gitops.repositories.find((r) => r.type === 'Helm') || gitops.repositories[0],
    [gitops.repositories]
  );
  const firstOciRepo = useMemo(
    () => gitops.repositories.find((r) => r.type === 'OCI') || gitops.repositories[0],
    [gitops.repositories]
  );

  // Step 1: General
  const [appName, setAppName] = useState('');
  const [microserviceGroup, setMicroserviceGroup] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState(gitops.projects[0]?.id || 'default');
  const [labels, setLabels] = useState<{ key: string; value: string }[]>([]);
  const [annotations, setAnnotations] = useState<{ key: string; value: string }[]>([]);

  // Step 2: Source
  const [sourceType, setSourceType] = useState<DeploymentSourceType>('KubernetesYAML');
  const [singleRepoId, setSingleRepoId] = useState(firstGitRepo?.id || '');
  const [revision, setRevision] = useState('main');
  const [pathOrChart, setPathOrChart] = useState('');
  const [directoryRecurse, setDirectoryRecurse] = useState(true);
  const [releaseName, setReleaseName] = useState('');
  const [valueFilesText, setValueFilesText] = useState('');
  const [helmValuesYaml, setHelmValuesYaml] = useState('');
  const [ignoreMissingValues, setIgnoreMissingValues] = useState(false);
  const [kustomizePrefix, setKustomizePrefix] = useState('');
  const [kustomizeSuffix, setKustomizeSuffix] = useState('');
  const [kustomizeImagesText, setKustomizeImagesText] = useState('');

  // Multi-source state
  const [multiSources, setMultiSources] = useState<GitOpsApplicationSourceItem[]>([]);

  // Source G: Generated Deployment Configuration
  const [genSpec, setGenSpec] = useState<GeneratedDeploymentSpec>({
    outputFormat: 'KubernetesYAML',
    targetRepoId: firstGitRepo?.id || '',
    targetBranch: 'main',
    targetPath: '',
    commitMode: 'PullRequest',
    appName: '',
    imageRepository: '',
    imageTag: 'v1.0.0',
    containerPort: 8080,
    replicas: 2,
    cpuRequest: '200m',
    cpuLimit: '1000m',
    memoryRequest: '256Mi',
    memoryLimit: '1Gi',
    serviceType: 'ClusterIP',
    servicePort: 80,
    configMapVars: [],
    secretRefs: [],
    imagePullSecretName: gitops.containerRegistries[0]?.imagePullSecretName || '',
    enableIngress: false,
    ingressHost: '',
    ingressTlsSecret: '',
    enableProbes: true,
    livenessPath: '/healthz',
    readinessPath: '/ready',
    enablePvc: false,
    pvcSize: '10Gi',
    pvcMountPath: '/data',
    enableHpa: false,
    hpaMinReplicas: 2,
    hpaMaxReplicas: 6,
    hpaTargetCpu: 75,
  });
  const [generatedBundleCommitted, setGeneratedBundleCommitted] = useState(false);

  // Step 3: Destination(s) & Sync Policy
  const [multiEnvEnabled, setMultiEnvEnabled] = useState(false);
  const [selectedEnvId, setSelectedEnvId] = useState(gitops.environments[0]?.id || '');
  const [selectedClusterId, setSelectedClusterId] = useState(gitops.clusters[0]?.id || '');
  const [namespace, setNamespace] = useState('');
  const [multiEnvTargets, setMultiEnvTargets] = useState<
    { environmentId: string; clusterId: string; namespace: string; enabled: boolean }[]
  >([]);
  const [containerRegistryId, setContainerRegistryId] = useState(
    gitops.containerRegistries[0]?.id || ''
  );

  const [syncPolicy, setSyncPolicy] = useState<GitOpsSyncPolicyConfig>(() =>
    JSON.parse(JSON.stringify(DEFAULT_MANUAL_SYNC_POLICY))
  );
  const [showAdvancedSync, setShowAdvancedSync] = useState(false);

  const [validationMessage, setValidationMessage] = useState<{
    ok: boolean;
    lines: string[];
  } | null>(null);
  const [copiedYaml, setCopiedYaml] = useState(false);

  // Reset & sync dropdown defaults whenever the wizard opens
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setAppName('');
    setMicroserviceGroup('');
    setDescription('');
    setProjectId(gitops.projects[0]?.id || 'default');
    setLabels([]);
    setAnnotations([]);
    setValidationMessage(null);

    const defaultSource: DeploymentSourceType =
      gitops.repositories.some((r) => r.type === 'Git')
        ? 'KubernetesYAML'
        : gitops.repositories[0]?.type === 'Helm'
        ? 'HelmRepo'
        : gitops.repositories[0]?.type === 'OCI'
        ? 'OciHelm'
        : 'KubernetesYAML';

    setSourceType(defaultSource);
    setSingleRepoId(
      defaultSource === 'HelmRepo'
        ? firstHelmRepo?.id || ''
        : defaultSource === 'OciHelm'
        ? firstOciRepo?.id || ''
        : firstGitRepo?.id || ''
    );
    setRevision(defaultSource === 'HelmRepo' || defaultSource === 'OciHelm' ? '1.0.0' : 'main');
    setPathOrChart('');
    setReleaseName('');
    setValueFilesText('');
    setHelmValuesYaml('');
    setGeneratedBundleCommitted(false);

    setMultiSources(
      gitops.repositories[0]
        ? [
            {
              id: createId('ms'),
              sourceKind:
                gitops.repositories[0].type === 'OCI'
                  ? 'OciHelm'
                  : gitops.repositories[0].type === 'Helm'
                  ? 'HelmRepo'
                  : 'KubernetesYAML',
              repoId: gitops.repositories[0].id,
              repoUrl: gitops.repositories[0].url,
              targetRevision: gitops.repositories[0].type === 'Git' ? 'main' : '1.0.0',
              path: gitops.repositories[0].type === 'Git' ? '.' : undefined,
              ref: 'source1',
            },
          ]
        : []
    );

    setGenSpec((prev) => ({
      ...prev,
      targetRepoId: firstGitRepo?.id || '',
      appName: '',
      targetPath: '',
      imageRepository: '',
      imagePullSecretName: gitops.containerRegistries[0]?.imagePullSecretName || '',
    }));

    const defaultEnv = gitops.environments[0];
    const defaultCluster =
      gitops.clusters.find((c) => c.id === defaultEnv?.clusterBindings[0]?.clusterId) ||
      gitops.clusters[0];
    const defaultNs =
      defaultEnv?.clusterBindings[0]?.namespace ||
      defaultEnv?.defaultNamespace ||
      defaultCluster?.allowedNamespaces[0] ||
      'default';

    setMultiEnvEnabled(false);
    setSelectedEnvId(defaultEnv?.id || '');
    setSelectedClusterId(defaultCluster?.id || '');
    setNamespace(defaultNs);
    setMultiEnvTargets(
      gitops.environments.map((env, idx) => ({
        environmentId: env.id,
        clusterId: env.clusterBindings[0]?.clusterId || gitops.clusters[0]?.id || '',
        namespace:
          env.clusterBindings[0]?.namespace ||
          env.defaultNamespace ||
          gitops.clusters[0]?.allowedNamespaces[0] ||
          'default',
        enabled: idx === 0,
      }))
    );
    setContainerRegistryId(gitops.containerRegistries[0]?.id || '');
    setSyncPolicy(JSON.parse(JSON.stringify(DEFAULT_MANUAL_SYNC_POLICY)));
  }, [
    open,
    firstGitRepo,
    firstHelmRepo,
    firstOciRepo,
    gitops.clusters,
    gitops.containerRegistries,
    gitops.environments,
    gitops.projects,
    gitops.repositories,
  ]);

  const activeProject = gitops.projects.find((p) => p.id === projectId);
  const activeProjectLabel = activeProject?.name || 'default';

  const resolvedSources = useMemo<GitOpsApplicationSourceItem[]>(() => {
    if (sourceType === 'MultiSource') return multiSources;
    if (sourceType === 'GeneratedConfig') {
      const targetRepo = gitops.repositories.find((r) => r.id === genSpec.targetRepoId);
      return [
        {
          id: 'src-gen',
          sourceKind: genSpec.outputFormat === 'HelmChart' ? 'HelmGit' : 'KubernetesYAML',
          repoId: genSpec.targetRepoId,
          repoUrl: targetRepo?.url || '',
          targetRevision: genSpec.targetBranch || 'main',
          path: genSpec.targetPath || (appName ? `apps/${appName}` : '.'),
          directoryRecurse: genSpec.outputFormat === 'KubernetesYAML',
          releaseName: genSpec.outputFormat === 'HelmChart' ? appName : undefined,
        },
      ];
    }

    const repo = gitops.repositories.find((r) => r.id === singleRepoId);
    const kind =
      sourceType === 'KubernetesYAML' ||
      sourceType === 'HelmGit' ||
      sourceType === 'HelmRepo' ||
      sourceType === 'OciHelm' ||
      sourceType === 'Kustomize'
        ? sourceType
        : 'KubernetesYAML';

    return [
      {
        id: 'src-primary',
        sourceKind: kind,
        repoId: singleRepoId,
        repoUrl: repo?.url || '',
        targetRevision: revision || 'main',
        path: kind !== 'HelmRepo' && kind !== 'OciHelm' ? pathOrChart || '.' : undefined,
        chart: kind === 'HelmRepo' || kind === 'OciHelm' ? pathOrChart : undefined,
        directoryRecurse: kind === 'KubernetesYAML' ? directoryRecurse : undefined,
        releaseName:
          kind === 'HelmGit' || kind === 'HelmRepo' || kind === 'OciHelm'
            ? releaseName || appName || undefined
            : undefined,
        valueFiles:
          kind === 'HelmGit' || kind === 'HelmRepo' || kind === 'OciHelm'
            ? valueFilesText
                .split(',')
                .map((v) => v.trim())
                .filter(Boolean)
            : undefined,
        helmValuesYaml: helmValuesYaml.trim() || undefined,
        ignoreMissingValueFiles: ignoreMissingValues,
        kustomizeNamePrefix: kind === 'Kustomize' ? kustomizePrefix || undefined : undefined,
        kustomizeNameSuffix: kind === 'Kustomize' ? kustomizeSuffix || undefined : undefined,
        kustomizeImages:
          kind === 'Kustomize'
            ? kustomizeImagesText
                .split('\n')
                .map((i) => i.trim())
                .filter(Boolean)
            : undefined,
      },
    ];
  }, [
    appName,
    directoryRecurse,
    genSpec.outputFormat,
    genSpec.targetBranch,
    genSpec.targetPath,
    genSpec.targetRepoId,
    gitops.repositories,
    helmValuesYaml,
    ignoreMissingValues,
    kustomizeImagesText,
    kustomizePrefix,
    kustomizeSuffix,
    multiSources,
    pathOrChart,
    releaseName,
    revision,
    singleRepoId,
    sourceType,
    valueFilesText,
  ]);

  const previewTargetCluster = useMemo(() => {
    const firstMulti = multiEnvTargets.find((m) => m.enabled);
    const cid = multiEnvEnabled ? firstMulti?.clusterId : selectedClusterId;
    return gitops.clusters.find((c) => c.id === cid) || gitops.clusters[0];
  }, [gitops.clusters, multiEnvEnabled, multiEnvTargets, selectedClusterId]);

  const previewNamespace = useMemo(() => {
    const firstMulti = multiEnvTargets.find((m) => m.enabled);
    return multiEnvEnabled ? firstMulti?.namespace || 'default' : namespace || 'default';
  }, [multiEnvEnabled, multiEnvTargets, namespace]);

  const generatedArgoYaml = useMemo(
    () =>
      generateArgoApplicationYaml(
        {
          name: multiEnvEnabled
            ? `${appName || 'my-app'}-env`
            : appName || 'my-app',
          projectId,
          namespace: previewNamespace,
          labels,
          annotations,
          sources: resolvedSources,
          syncPolicy,
        },
        activeProjectLabel,
        previewTargetCluster?.apiEndpoint || 'https://kubernetes.default.svc'
      ),
    [
      activeProjectLabel,
      annotations,
      appName,
      labels,
      multiEnvEnabled,
      previewNamespace,
      previewTargetCluster?.apiEndpoint,
      projectId,
      resolvedSources,
      syncPolicy,
    ]
  );

  const generatedFilesPreview = useMemo(
    () =>
      sourceType === 'GeneratedConfig'
        ? generateDeploymentFilesFromSpec({ ...genSpec, appName: appName || 'my-app' })
        : [],
    [appName, genSpec, sourceType]
  );

  if (!open) return null;

  const matchingReposForSource = gitops.repositories.filter((r) =>
    sourceType === 'HelmRepo'
      ? r.type === 'Helm'
      : sourceType === 'OciHelm'
      ? r.type === 'OCI'
      : r.type === 'Git'
  );

  const handleSelectSourceType = (next: DeploymentSourceType) => {
    setSourceType(next);
    if (next === 'HelmRepo' && firstHelmRepo) setSingleRepoId(firstHelmRepo.id);
    else if (next === 'OciHelm' && firstOciRepo) setSingleRepoId(firstOciRepo.id);
    else if (firstGitRepo) setSingleRepoId(firstGitRepo.id);
    if (next === 'HelmRepo' || next === 'OciHelm') {
      setPathOrChart(appName);
      setRevision('1.0.0');
    } else if (next === 'Kustomize') {
      setPathOrChart('overlays/dev');
      setRevision('main');
    } else {
      setPathOrChart(
        appName
          ? next === 'KubernetesYAML'
            ? `apps/${appName}`
            : `charts/${appName}`
          : ''
      );
      setRevision('main');
    }
  };

  const handleValidateConfig = () => {
    const errors: string[] = [];
    if (!appName.trim() || !/^[a-z0-9-]+$/.test(appName.trim())) {
      errors.push('Application name must be lowercase alphanumeric with hyphens only.');
    }
    if (resolvedSources.length === 0 || resolvedSources.some((s) => !s.repoUrl.trim())) {
      errors.push('Select a registered repository for the deployment source.');
    }
    const targets = multiEnvEnabled
      ? multiEnvTargets.filter((t) => t.enabled)
      : [{ environmentId: selectedEnvId, clusterId: selectedClusterId, namespace, enabled: true }];
    if (targets.length === 0 || targets.some((t) => !t.environmentId || !t.clusterId)) {
      errors.push('Select at least one valid target environment and cluster.');
    }
    for (const t of targets) {
      const cl = gitops.clusters.find((c) => c.id === t.clusterId);
      const check = projectAuthService.validateApplicationPlacement({
        project: activeProject,
        projectId,
        cluster: cl,
        namespace: t.namespace,
        repoUrls: resolvedSources.map((s) => s.repoUrl),
        repositories: gitops.repositories,
      });
      if (!check.allowed) errors.push(...check.reasons);
    }
    if (errors.length > 0) {
      setValidationMessage({ ok: false, lines: errors });
    } else {
      setValidationMessage({
        ok: true,
        lines: [
          `Validated ${targets.length} deployment target(s) in project "${activeProjectLabel}".`,
        ],
      });
    }
  };

  const handleCreate = () => {
    if (!appName.trim() || !/^[a-z0-9-]+$/.test(appName.trim())) {
      setValidationMessage({
        ok: false,
        lines: ['Application name is required and must be lowercase alphanumeric with hyphens only.'],
      });
      return;
    }
    if (resolvedSources.length === 0 || resolvedSources.some((s) => !s.repoUrl.trim())) {
      setValidationMessage({
        ok: false,
        lines: ['Select a valid deployment source repository before creating the application.'],
      });
      return;
    }

    const targets = multiEnvEnabled
      ? multiEnvTargets.filter((t) => t.enabled)
      : [{ environmentId: selectedEnvId, clusterId: selectedClusterId, namespace, enabled: true }];

    if (targets.length === 0 || targets.some((t) => !t.environmentId || !t.clusterId)) {
      setValidationMessage({
        ok: false,
        lines: ['Select a valid target environment and Kubernetes cluster.'],
      });
      return;
    }

    const reg = gitops.containerRegistries.find((r) => r.id === containerRegistryId);
    const nowIso = new Date().toISOString();

    const newApps: GitOpsApplication[] = targets.map((t) => {
      const envObj = gitops.environments.find((e) => e.id === t.environmentId);
      const envSuffix = envObj
        ? envObj.type === 'Pre-Production'
          ? 'preprod'
          : envObj.type === 'Production'
          ? 'prod'
          : envObj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
        : 'env';
      const finalName = multiEnvEnabled ? `${appName.trim()}-${envSuffix}` : appName.trim();
      const imageRepo =
        sourceType === 'GeneratedConfig' && genSpec.imageRepository.trim()
          ? genSpec.imageRepository.trim()
          : reg?.registryUrl
          ? `${reg.registryUrl}/${appName.trim()}`
          : appName.trim();
      const tag = sourceType === 'GeneratedConfig' ? genSpec.imageTag : 'v1.0.0';
      const graph = buildApplicationResourceGraph({
        appName: finalName,
        namespace: t.namespace.trim() || 'default',
        imageRepo,
        desiredTag: tag,
        liveTag: tag,
        replicas: envSuffix === 'prod' ? 3 : 2,
        health: 'Progressing',
        sync: 'OutOfSync',
      });

      return {
        id: createId('app'),
        name: finalName,
        microserviceGroup: microserviceGroup.trim() || appName.trim(),
        description: description.trim(),
        projectId: projectId || 'default',
        environmentId: t.environmentId,
        clusterId: t.clusterId,
        namespace: t.namespace.trim() || 'default',
        labels,
        annotations,
        sourceType,
        sources: JSON.parse(JSON.stringify(resolvedSources)),
        generatedSpec:
          sourceType === 'GeneratedConfig' ? { ...genSpec, appName: finalName } : undefined,
        syncPolicy: JSON.parse(JSON.stringify(syncPolicy)),
        healthStatus: 'Progressing',
        syncStatus: 'OutOfSync',
        currentRevision: revision || 'main',
        targetRevision: revision || 'main',
        lastSyncedAt: nowIso,
        lastRefreshedAt: nowIso,
        containerRegistryId: containerRegistryId || undefined,
        imagePullSecretName: reg?.imagePullSecretName,
        resources: graph.resources,
        events: graph.events,
        podLogs: graph.podLogs,
        history: [
          {
            id: createId('hist'),
            revision: revision || 'init',
            shortRevision: (revision || 'init').slice(0, 7),
            author: 'Elena Rostova',
            message: `Registered GitOps application ${finalName} (${sourceType})`,
            deployedAt: nowIso,
            status: 'Succeeded',
            triggeredBy: 'Manual Sync',
            imageTag: tag,
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    });

    const res = createApplications(newApps);
    if (res.blockedReasons.length > 0) {
      setValidationMessage({ ok: false, lines: res.blockedReasons });
      return;
    }

    onCreated?.(res.created);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-lg border border-[#252C3D] bg-[#10131B] shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#232836] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-bold text-white">Create GitOps Application</h2>
            <p className="text-xs text-[#8C96AA] mt-0.5">
              Centralized Argo CD deploys directly to your registered Kubernetes clusters without cluster agents.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1B2130] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper */}
        <div className="px-6 py-3 bg-[#0D1017] border-b border-[#232836] grid grid-cols-4 gap-2 shrink-0">
          {[
            { num: 1, title: 'General Config' },
            { num: 2, title: 'Deployment Source' },
            { num: 3, title: 'Destination & Sync' },
            { num: 4, title: 'Review & YAML' },
          ].map((item) => {
            const active = step === item.num;
            const done = step > item.num;
            return (
              <button
                key={item.num}
                type="button"
                onClick={() => setStep(item.num as 1 | 2 | 3 | 4)}
                className={`flex items-center gap-2 px-3 py-2 rounded-md border text-left text-xs transition-colors cursor-pointer ${
                  active
                    ? 'border-[#00ADE4] bg-[#141F32] text-white font-semibold'
                    : done
                    ? 'border-emerald-500/30 bg-emerald-950/15 text-emerald-300'
                    : 'border-[#222838] bg-[#131722] text-[#8C96AA]'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-[#1C2333] flex items-center justify-center text-[11px] font-bold tabular-nums shrink-0">
                  {done ? '✓' : item.num}
                </span>
                <span className="truncate">{item.title}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Application Name *
                  </label>
                  <input
                    type="text"
                    value={appName}
                    onChange={(e) => {
                      setAppName(e.target.value);
                      setMicroserviceGroup(e.target.value);
                    }}
                    placeholder="e.g. orders-api"
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#00ADE4]"
                  />
                  <p className="text-[11px] text-[#7B859C] mt-1">
                    Lowercase alphanumeric and hyphens only (DNS label).
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Argo CD AppProject *
                  </label>
                  <select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00ADE4]"
                  >
                    {gitops.projects.length === 0 && (
                      <option value="default">default (Argo CD system project)</option>
                    )}
                    {gitops.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.tenantOrg})
                      </option>
                    ))}
                    {gitops.projects.length > 0 && (
                      <option value="default">default (Argo CD system project)</option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Microservice Group (for grouped views)
                  </label>
                  <input
                    type="text"
                    value={microserviceGroup}
                    onChange={(e) => setMicroserviceGroup(e.target.value)}
                    placeholder="e.g. orders-api"
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00ADE4]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional application summary"
                    className="w-full rounded-md border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00ADE4]"
                  />
                </div>
              </div>

              {/* Labels & Annotations */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="rounded-lg border border-[#232836] bg-[#131722] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">Labels (Optional)</span>
                    <button
                      type="button"
                      onClick={() => setLabels((l) => [...l, { key: '', value: '' }])}
                      className="inline-flex items-center gap-1 text-[11px] text-[#38C6F4] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add Label
                    </button>
                  </div>
                  {labels.length === 0 && (
                    <p className="text-[11px] text-[#6B768C]">
                      No labels added (e.g., app.kubernetes.io/part-of).
                    </p>
                  )}
                  {labels.map((lbl, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={lbl.key}
                        onChange={(e) =>
                          setLabels((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item))
                          )
                        }
                        placeholder="key"
                        className="flex-1 rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs font-mono text-white"
                      />
                      <input
                        type="text"
                        value={lbl.value}
                        onChange={(e) =>
                          setLabels((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                          )
                        }
                        placeholder="value"
                        className="flex-1 rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs font-mono text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setLabels((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-[#8C96AA] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="rounded-lg border border-[#232836] bg-[#131722] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">Annotations (Optional)</span>
                    <button
                      type="button"
                      onClick={() => setAnnotations((a) => [...a, { key: '', value: '' }])}
                      className="inline-flex items-center gap-1 text-[11px] text-[#38C6F4] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add Annotation
                    </button>
                  </div>
                  {annotations.length === 0 && (
                    <p className="text-[11px] text-[#6B768C]">
                      No annotations added (e.g., argocd.argoproj.io/sync-wave).
                    </p>
                  )}
                  {annotations.map((ann, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={ann.key}
                        onChange={(e) =>
                          setAnnotations((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item))
                          )
                        }
                        placeholder="annotation key"
                        className="flex-1 rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs font-mono text-white"
                      />
                      <input
                        type="text"
                        value={ann.value}
                        onChange={(e) =>
                          setAnnotations((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                          )
                        }
                        placeholder="value"
                        className="flex-1 rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs font-mono text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setAnnotations((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-[#8C96AA] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <div className="text-xs font-semibold text-white mb-2.5">
                  Select Deployment Source Type (7 Supported GitOps Workflows)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {SOURCE_OPTIONS.map((opt) => {
                    const Icon = opt.Icon;
                    const active = sourceType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectSourceType(opt.id)}
                        className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#00ADE4] bg-[#131F33]'
                            : 'border-[#252C3D] bg-[#131722] hover:border-[#37425B]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#38C6F4]' : 'text-[#8C96AA]'}`} />
                          <span className="text-xs font-semibold text-white">{opt.title}</span>
                        </div>
                        <p className="text-[11px] text-[#8C96AA] mt-1.5 leading-relaxed">{opt.subtitle}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Source A-E Forms */}
              {(sourceType === 'KubernetesYAML' ||
                sourceType === 'HelmGit' ||
                sourceType === 'HelmRepo' ||
                sourceType === 'OciHelm' ||
                sourceType === 'Kustomize') && (
                <div className="rounded-lg border border-[#232836] bg-[#131722] p-4 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Registered Repository *
                      </label>
                      <select
                        value={singleRepoId}
                        onChange={(e) => setSingleRepoId(e.target.value)}
                        className="w-full rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs text-white"
                      >
                        {matchingReposForSource.length === 0 ? (
                          <option value="">
                            No matching {sourceType === 'HelmRepo' ? 'Helm' : sourceType === 'OciHelm' ? 'OCI' : 'Git'} repository registered
                          </option>
                        ) : (
                          matchingReposForSource.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} ({r.type})
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        {sourceType === 'HelmRepo' || sourceType === 'OciHelm'
                          ? 'Chart Version / Tag *'
                          : 'Branch, Tag, or Commit *'}
                      </label>
                      <input
                        type="text"
                        value={revision}
                        onChange={(e) => setRevision(e.target.value)}
                        className="w-full rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        {sourceType === 'HelmRepo' || sourceType === 'OciHelm'
                          ? 'Chart Name *'
                          : sourceType === 'Kustomize'
                          ? 'Kustomize Overlay Path *'
                          : 'Repository Path *'}
                      </label>
                      <input
                        type="text"
                        value={pathOrChart}
                        onChange={(e) => setPathOrChart(e.target.value)}
                        placeholder={
                          sourceType === 'HelmRepo' || sourceType === 'OciHelm'
                            ? 'e.g. my-chart'
                            : 'e.g. manifests/dev'
                        }
                        className="w-full rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>
                  </div>

                  {sourceType === 'KubernetesYAML' && (
                    <label className="flex items-center gap-2 text-xs text-[#C8D0E0] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={directoryRecurse}
                        onChange={(e) => setDirectoryRecurse(e.target.checked)}
                      />
                      <span>Enable directory recursion (scan nested YAML subdirectories)</span>
                    </label>
                  )}

                  {(sourceType === 'HelmGit' || sourceType === 'HelmRepo' || sourceType === 'OciHelm') && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                          Helm Release Name
                        </label>
                        <input
                          type="text"
                          value={releaseName}
                          onChange={(e) => setReleaseName(e.target.value)}
                          placeholder={appName || 'release-name'}
                          className="w-full rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                          Values Files (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={valueFilesText}
                          onChange={(e) => setValueFilesText(e.target.value)}
                          placeholder="values.yaml, values-dev.yaml"
                          className="w-full rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                          Inline Helm Values Override (YAML, Optional)
                        </label>
                        <textarea
                          rows={3}
                          value={helmValuesYaml}
                          onChange={(e) => setHelmValuesYaml(e.target.value)}
                          placeholder={'replicaCount: 2\nimage:\n  tag: v1.0.1'}
                          className="w-full rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                        />
                      </div>
                      {sourceType === 'HelmGit' && (
                        <label className="flex items-center gap-2 text-xs text-[#C8D0E0] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ignoreMissingValues}
                            onChange={(e) => setIgnoreMissingValues(e.target.checked)}
                          />
                          <span>Ignore missing value files</span>
                        </label>
                      )}
                    </div>
                  )}

                  {sourceType === 'Kustomize' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                          Name Prefix
                        </label>
                        <input
                          type="text"
                          value={kustomizePrefix}
                          onChange={(e) => setKustomizePrefix(e.target.value)}
                          placeholder="dev-"
                          className="w-full rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                          Name Suffix
                        </label>
                        <input
                          type="text"
                          value={kustomizeSuffix}
                          onChange={(e) => setKustomizeSuffix(e.target.value)}
                          placeholder="-v1"
                          className="w-full rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                          Image Overrides (one per line: repo=repo:tag)
                        </label>
                        <textarea
                          rows={2}
                          value={kustomizeImagesText}
                          onChange={(e) => setKustomizeImagesText(e.target.value)}
                          placeholder="ghcr.io/org/service=ghcr.io/org/service:v1.0.0"
                          className="w-full rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Source F: Multi-Source */}
              {sourceType === 'MultiSource' && (
                <div className="rounded-lg border border-[#232836] bg-[#131722] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-white">
                        Multi-Source Configuration ({multiSources.length} sources)
                      </div>
                      <div className="text-[11px] text-[#8C96AA]">
                        Assign a source ref (e.g. "values") and reference it from Helm sources using $values/path/to/values.yaml.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setMultiSources((prev) => [
                          ...prev,
                          {
                            id: createId('ms'),
                            sourceKind: 'KubernetesYAML',
                            repoId: firstGitRepo?.id || '',
                            repoUrl: firstGitRepo?.url || '',
                            targetRevision: 'main',
                            path: 'environments/dev',
                            ref: `src${prev.length + 1}`,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0278D5] text-white text-xs font-medium cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Source
                    </button>
                  </div>

                  <div className="space-y-3">
                    {multiSources.map((src, idx) => (
                      <div
                        key={src.id}
                        className="rounded-md border border-[#262E42] bg-[#0E121B] p-3.5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#38C6F4] tabular-nums">
                            Source #{idx + 1}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                setMultiSources((prev) => {
                                  const next = [...prev];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  return next;
                                })
                              }
                              className="p-1 text-[#8C96AA] hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === multiSources.length - 1}
                              onClick={() =>
                                setMultiSources((prev) => {
                                  const next = [...prev];
                                  [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                  return next;
                                })
                              }
                              className="p-1 text-[#8C96AA] hover:text-white disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            {multiSources.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setMultiSources((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1 text-[#8C96AA] hover:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-[11px] text-[#8C96AA] mb-1">Source Kind</label>
                            <select
                              value={src.sourceKind}
                              onChange={(e) => {
                                const kind = e.target.value as GitOpsApplicationSourceItem['sourceKind'];
                                setMultiSources((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, sourceKind: kind } : item))
                                );
                              }}
                              className="w-full rounded border border-[#262C3D] bg-[#141822] px-2.5 py-1.5 text-xs text-white"
                            >
                              <option value="KubernetesYAML">Kubernetes YAML</option>
                              <option value="HelmGit">Helm from Git</option>
                              <option value="HelmRepo">Helm Repo</option>
                              <option value="OciHelm">OCI Helm</option>
                              <option value="Kustomize">Kustomize</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] text-[#8C96AA] mb-1">Repository</label>
                            <select
                              value={src.repoId}
                              onChange={(e) => {
                                const r = gitops.repositories.find((repo) => repo.id === e.target.value);
                                setMultiSources((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, repoId: e.target.value, repoUrl: r?.url || '' }
                                      : item
                                  )
                                );
                              }}
                              className="w-full rounded border border-[#262C3D] bg-[#141822] px-2.5 py-1.5 text-xs text-white"
                            >
                              {gitops.repositories.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name} ({r.type})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] text-[#8C96AA] mb-1">
                              Revision / Version
                            </label>
                            <input
                              type="text"
                              value={src.targetRevision}
                              onChange={(e) =>
                                setMultiSources((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, targetRevision: e.target.value } : item
                                  )
                                )
                              }
                              className="w-full rounded border border-[#262C3D] bg-[#141822] px-2.5 py-1.5 text-xs font-mono text-white"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] text-[#8C96AA] mb-1">
                              Ref Alias (e.g. values)
                            </label>
                            <input
                              type="text"
                              value={src.ref || ''}
                              onChange={(e) =>
                                setMultiSources((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, ref: e.target.value } : item))
                                )
                              }
                              placeholder="values"
                              className="w-full rounded border border-[#262C3D] bg-[#141822] px-2.5 py-1.5 text-xs font-mono text-white"
                            />
                          </div>

                          <div className="md:col-span-2">
                            <label className="block text-[11px] text-[#8C96AA] mb-1">
                              {src.sourceKind === 'HelmRepo' || src.sourceKind === 'OciHelm'
                                ? 'Chart Name'
                                : 'Repository Path'}
                            </label>
                            <input
                              type="text"
                              value={
                                src.sourceKind === 'HelmRepo' || src.sourceKind === 'OciHelm'
                                  ? src.chart || ''
                                  : src.path || ''
                              }
                              onChange={(e) =>
                                setMultiSources((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? src.sourceKind === 'HelmRepo' || src.sourceKind === 'OciHelm'
                                        ? { ...item, chart: e.target.value }
                                        : { ...item, path: e.target.value }
                                      : item
                                  )
                                )
                              }
                              className="w-full rounded border border-[#262C3D] bg-[#141822] px-2.5 py-1.5 text-xs font-mono text-white"
                            />
                          </div>

                          <div className="md:col-span-2">
                            <label className="block text-[11px] text-[#8C96AA] mb-1">
                              Values Files (supports $values/... cross-source refs)
                            </label>
                            <input
                              type="text"
                              value={(src.valueFiles || []).join(', ')}
                              onChange={(e) =>
                                setMultiSources((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          valueFiles: e.target.value
                                            .split(',')
                                            .map((v) => v.trim())
                                            .filter(Boolean),
                                        }
                                      : item
                                  )
                                )
                              }
                              placeholder="$values/environments/dev/values.yaml"
                              className="w-full rounded border border-[#262C3D] bg-[#141822] px-2.5 py-1.5 text-xs font-mono text-white"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Source G: Generate Deployment Configuration */}
              {sourceType === 'GeneratedConfig' && (
                <div className="rounded-lg border border-[#232836] bg-[#131722] p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-white">
                        Generate Production-Ready Kubernetes Manifests or Helm Chart
                      </div>
                      <div className="text-[11px] text-[#8C96AA]">
                        Secrets are referenced securely by Secret name & key only — plaintext secrets are never written into Git.
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {(['KubernetesYAML', 'HelmChart'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setGenSpec((p) => ({ ...p, outputFormat: fmt }))}
                          className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                            genSpec.outputFormat === fmt
                              ? 'bg-[#0278D5] text-white'
                              : 'border border-[#262C3D] bg-[#0D1017] text-[#9BA5BA]'
                          }`}
                        >
                          {fmt === 'KubernetesYAML' ? 'Kubernetes YAML' : 'Helm Chart'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div className="md:col-span-2">
                      <label className="block text-[11px] text-[#8C96AA] mb-1">Container Image Repository</label>
                      <input
                        type="text"
                        value={genSpec.imageRepository}
                        onChange={(e) => setGenSpec((p) => ({ ...p, imageRepository: e.target.value }))}
                        placeholder="ghcr.io/org/service"
                        className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8C96AA] mb-1">Image Tag</label>
                      <input
                        type="text"
                        value={genSpec.imageTag}
                        onChange={(e) => setGenSpec((p) => ({ ...p, imageTag: e.target.value }))}
                        className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8C96AA] mb-1">Replicas / Port</label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={1}
                          value={genSpec.replicas}
                          onChange={(e) => setGenSpec((p) => ({ ...p, replicas: Number(e.target.value) || 1 }))}
                          className="w-1/2 rounded border border-[#262C3D] bg-[#0D1017] px-2 py-1.5 text-xs font-mono text-white tabular-nums"
                        />
                        <input
                          type="number"
                          value={genSpec.containerPort}
                          onChange={(e) =>
                            setGenSpec((p) => ({ ...p, containerPort: Number(e.target.value) || 8080 }))
                          }
                          className="w-1/2 rounded border border-[#262C3D] bg-[#0D1017] px-2 py-1.5 text-xs font-mono text-white tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#8C96AA] mb-1">Target GitOps Repo</label>
                      <select
                        value={genSpec.targetRepoId}
                        onChange={(e) => setGenSpec((p) => ({ ...p, targetRepoId: e.target.value }))}
                        className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs text-white"
                      >
                        {gitops.repositories
                          .filter((r) => r.type === 'Git')
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8C96AA] mb-1">Target Path</label>
                      <input
                        type="text"
                        value={genSpec.targetPath}
                        onChange={(e) => setGenSpec((p) => ({ ...p, targetPath: e.target.value }))}
                        placeholder="apps/my-service"
                        className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8C96AA] mb-1">Secret Ref (Name)</label>
                      <input
                        type="text"
                        value={genSpec.secretRefs[0]?.secretName || ''}
                        onChange={(e) =>
                          setGenSpec((p) => ({
                            ...p,
                            secretRefs: e.target.value
                              ? [
                                  {
                                    secretName: e.target.value,
                                    envKey: p.secretRefs[0]?.envKey || 'DATABASE_URL',
                                    secretKey: p.secretRefs[0]?.secretKey || 'url',
                                  },
                                ]
                              : [],
                          }))
                        }
                        placeholder="existing-k8s-secret"
                        className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8C96AA] mb-1">Git Write Mode</label>
                      <select
                        value={genSpec.commitMode}
                        onChange={(e) =>
                          setGenSpec((p) => ({
                            ...p,
                            commitMode: e.target.value as 'DirectCommit' | 'PullRequest',
                          }))
                        }
                        className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="PullRequest">Open Pull Request</option>
                        <option value="DirectCommit">Commit Directly to Branch</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 text-xs text-[#C8D0E0]">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={genSpec.enableIngress}
                        onChange={(e) => setGenSpec((p) => ({ ...p, enableIngress: e.target.checked }))}
                      />
                      <span>Ingress + TLS</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={genSpec.enableProbes}
                        onChange={(e) => setGenSpec((p) => ({ ...p, enableProbes: e.target.checked }))}
                      />
                      <span>Liveness & Readiness Probes</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={genSpec.enablePvc}
                        onChange={(e) => setGenSpec((p) => ({ ...p, enablePvc: e.target.checked }))}
                      />
                      <span>PersistentVolumeClaim (PVC)</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={genSpec.enableHpa}
                        onChange={(e) => setGenSpec((p) => ({ ...p, enableHpa: e.target.checked }))}
                      />
                      <span>HorizontalPodAutoscaler (HPA)</span>
                    </label>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#38C6F4]">
                        Generated Manifest Preview ({generatedFilesPreview.length} files)
                      </span>
                      <button
                        type="button"
                        onClick={() => setGeneratedBundleCommitted(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs font-medium cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {generatedBundleCommitted
                            ? genSpec.commitMode === 'PullRequest'
                              ? 'Simulated PR Prepared'
                              : 'Simulated Commit Prepared'
                            : genSpec.commitMode === 'PullRequest'
                            ? 'Stage Pull Request to GitOps Repo'
                            : 'Stage Commit to GitOps Repo'}
                        </span>
                      </button>
                    </div>
                    <div className="max-h-52 overflow-y-auto rounded border border-[#232836] bg-[#0B0E14] p-3 space-y-3">
                      {generatedFilesPreview.map((file) => (
                        <div key={file.path}>
                          <div className="text-[11px] font-mono text-[#38C6F4] mb-1">{file.path}</div>
                          <pre className="text-[11px] font-mono text-[#CBD3E4] overflow-x-auto leading-4">
                            {file.content}
                          </pre>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              {/* Destination Selection */}
              <div className="rounded-lg border border-[#232836] bg-[#131722] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-white">Target Environment & Cluster</div>
                    <div className="text-[11px] text-[#8C96AA]">
                      Deploy to a single environment or fan out across multiple configured environments.
                    </div>
                  </div>
                  {gitops.environments.length > 1 && (
                    <label className="flex items-center gap-2 text-xs font-medium text-[#38C6F4] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={multiEnvEnabled}
                        onChange={(e) => setMultiEnvEnabled(e.target.checked)}
                      />
                      <span>Multi-Environment Creation</span>
                    </label>
                  )}
                </div>

                {!multiEnvEnabled ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Logical Environment
                      </label>
                      <select
                        value={selectedEnvId}
                        onChange={(e) => {
                          const env = gitops.environments.find((ev) => ev.id === e.target.value);
                          setSelectedEnvId(e.target.value);
                          if (env?.clusterBindings[0]) {
                            setSelectedClusterId(env.clusterBindings[0].clusterId);
                            setNamespace(
                              env.clusterBindings[0].namespace || env.defaultNamespace || 'default'
                            );
                          }
                        }}
                        className="w-full rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs text-white"
                      >
                        {gitops.environments.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name} ({e.type})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Customer Kubernetes Cluster
                      </label>
                      <select
                        value={selectedClusterId}
                        onChange={(e) => setSelectedClusterId(e.target.value)}
                        className="w-full rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs text-white"
                      >
                        {gitops.clusters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.distribution})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Target Namespace
                      </label>
                      <input
                        type="text"
                        value={namespace}
                        onChange={(e) => setNamespace(e.target.value)}
                        placeholder="default"
                        className="w-full rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs font-mono text-white"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {multiEnvTargets.map((row, idx) => {
                      const envObj = gitops.environments.find((e) => e.id === row.environmentId);
                      return (
                        <div
                          key={row.environmentId}
                          className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center rounded border border-[#252C3D] bg-[#0D1017] p-2.5"
                        >
                          <label className="md:col-span-3 flex items-center gap-2 text-xs font-medium text-white cursor-pointer">
                            <input
                              type="checkbox"
                              checked={row.enabled}
                              onChange={(e) =>
                                setMultiEnvTargets((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, enabled: e.target.checked } : item
                                  )
                                )
                              }
                            />
                            <span>{envObj?.name}</span>
                          </label>
                          <div className="md:col-span-5">
                            <select
                              disabled={!row.enabled}
                              value={row.clusterId}
                              onChange={(e) =>
                                setMultiEnvTargets((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, clusterId: e.target.value } : item
                                  )
                                )
                              }
                              className="w-full rounded border border-[#262C3D] bg-[#141822] px-2.5 py-1.5 text-xs text-white disabled:opacity-50"
                            >
                              {gitops.clusters.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} ({c.distribution})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="md:col-span-4">
                            <input
                              type="text"
                              disabled={!row.enabled}
                              value={row.namespace}
                              onChange={(e) =>
                                setMultiEnvTargets((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, namespace: e.target.value } : item
                                  )
                                )
                              }
                              placeholder="namespace"
                              className="w-full rounded border border-[#262C3D] bg-[#141822] px-2.5 py-1.5 text-xs font-mono text-white disabled:opacity-50"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Container Registry ImagePullSecret (Optional)
                  </label>
                  <select
                    value={containerRegistryId}
                    onChange={(e) => setContainerRegistryId(e.target.value)}
                    className="w-full md:w-1/2 rounded-md border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-xs text-white"
                  >
                    <option value="">None (Public Images)</option>
                    {gitops.containerRegistries.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} · Secret: {r.imagePullSecretName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Sync Policy */}
              <div className="rounded-lg border border-[#232836] bg-[#131722] p-4 space-y-4">
                <div className="text-xs font-semibold text-white">Sync Policy & Reconciliation Strategy</div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label
                    className={`flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer ${
                      syncPolicy.mode === 'Manual'
                        ? 'border-[#00ADE4] bg-[#131E30]'
                        : 'border-[#252C3D] bg-[#0D1017]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="syncMode"
                      checked={syncPolicy.mode === 'Manual'}
                      onChange={() =>
                        setSyncPolicy((prev) => ({
                          ...prev,
                          mode: 'Manual',
                          autoPrune: false,
                          selfHeal: false,
                        }))
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <div className="text-xs font-semibold text-white">Manual Sync</div>
                      <div className="text-[11px] text-[#8C96AA] mt-0.5">
                        Argo CD detects Git drift and flags OutOfSync; operator triggers sync explicitly.
                      </div>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer ${
                      syncPolicy.mode === 'Automatic'
                        ? 'border-[#00ADE4] bg-[#131E30]'
                        : 'border-[#252C3D] bg-[#0D1017]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="syncMode"
                      checked={syncPolicy.mode === 'Automatic'}
                      onChange={() =>
                        setSyncPolicy((prev) => ({
                          ...DEFAULT_AUTO_SYNC_POLICY,
                          syncOptions: prev.syncOptions,
                        }))
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <div className="text-xs font-semibold text-white">Automatic Sync</div>
                      <div className="text-[11px] text-[#8C96AA] mt-0.5">
                        Continuously reconciles Git changes into the customer Kubernetes cluster.
                      </div>
                    </div>
                  </label>
                </div>

                {syncPolicy.mode === 'Automatic' && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                    <label className="flex items-center gap-2 text-xs text-[#C8D0E0] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syncPolicy.autoPrune}
                        onChange={(e) => setSyncPolicy((p) => ({ ...p, autoPrune: e.target.checked }))}
                      />
                      <span>Auto Prune (delete removed resources)</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[#C8D0E0] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syncPolicy.selfHeal}
                        onChange={(e) => setSyncPolicy((p) => ({ ...p, selfHeal: e.target.checked }))}
                      />
                      <span>Self Heal (revert out-of-band drift)</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={syncPolicy.allowEmpty}
                        onChange={(e) => setSyncPolicy((p) => ({ ...p, allowEmpty: e.target.checked }))}
                      />
                      <span>Allow Empty (destructive risk)</span>
                    </label>
                  </div>
                )}

                {(syncPolicy.allowEmpty || syncPolicy.syncOptions.force || syncPolicy.syncOptions.replace) && (
                  <div className="rounded-md border border-amber-500/40 bg-amber-950/25 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Destructive Sync Option Enabled:</span> Enabling{' '}
                      <span className="font-mono">AllowEmpty</span>, <span className="font-mono">Force</span>, or{' '}
                      <span className="font-mono">Replace</span> can delete or recreate live Kubernetes workloads with downtime.
                    </div>
                  </div>
                )}

                <div>
                  <button
                    type="button"
                    onClick={() => setShowAdvancedSync((v) => !v)}
                    className="text-xs font-medium text-[#38C6F4] hover:underline cursor-pointer"
                  >
                    {showAdvancedSync ? 'Hide Advanced Sync Options' : 'Configure Advanced Sync Options'}
                  </button>

                  {showAdvancedSync && (
                    <div className="mt-3 pt-3 border-t border-[#232836] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs text-[#C8D0E0]">
                      {[
                        { key: 'createNamespace', label: 'Create Namespace' },
                        { key: 'serverSideApply', label: 'Server-Side Apply' },
                        { key: 'applyOutOfSyncOnly', label: 'Apply Out of Sync Only' },
                        { key: 'pruneLast', label: 'Prune Last' },
                        { key: 'respectIgnoreDifferences', label: 'Respect Ignore Differences' },
                        { key: 'skipDryRunOnMissingResource', label: 'Skip Dry Run on Missing Resource' },
                        { key: 'force', label: 'Force (--force delete/recreate)' },
                        { key: 'replace', label: 'Replace (kubectl replace)' },
                      ].map((opt) => (
                        <label key={opt.key} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={
                              syncPolicy.syncOptions[
                                opt.key as keyof typeof syncPolicy.syncOptions
                              ] as boolean
                            }
                            onChange={(e) =>
                              setSyncPolicy((prev) => ({
                                ...prev,
                                syncOptions: {
                                  ...prev.syncOptions,
                                  [opt.key]: e.target.checked,
                                },
                              }))
                            }
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}

                      <div>
                        <label className="block text-[11px] text-[#8C96AA] mb-1">
                          Prune Propagation Policy
                        </label>
                        <select
                          value={syncPolicy.syncOptions.prunePropagationPolicy}
                          onChange={(e) =>
                            setSyncPolicy((prev) => ({
                              ...prev,
                              syncOptions: {
                                ...prev.syncOptions,
                                prunePropagationPolicy: e.target.value as
                                  | 'foreground'
                                  | 'background'
                                  | 'orphan',
                              },
                            }))
                          }
                          className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1 text-xs text-white"
                        >
                          <option value="foreground">foreground</option>
                          <option value="background">background</option>
                          <option value="orphan">orphan</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 rounded-lg border border-[#232836] bg-[#131722] p-4 text-xs">
                <div>
                  <div className="text-[#8C96AA]">Application</div>
                  <div className="font-semibold text-white mt-0.5">
                    {multiEnvEnabled ? `${appName || 'app'}-<env>` : appName || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[#8C96AA]">AppProject</div>
                  <div className="font-semibold text-white mt-0.5">{activeProjectLabel}</div>
                </div>
                <div>
                  <div className="text-[#8C96AA]">Deployment Source</div>
                  <div className="font-semibold text-[#38C6F4] mt-0.5">{sourceType}</div>
                </div>
                <div>
                  <div className="text-[#8C96AA]">Sync Policy</div>
                  <div className="font-semibold text-white mt-0.5">
                    {syncPolicy.mode}
                    {syncPolicy.mode === 'Automatic' && syncPolicy.selfHeal ? ' · Self-Heal' : ''}
                  </div>
                </div>
              </div>

              {validationMessage && (
                <div
                  className={`rounded-lg border px-4 py-3 text-xs flex items-start gap-2.5 ${
                    validationMessage.ok
                      ? 'border-emerald-500/40 bg-emerald-950/20 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-950/20 text-rose-200'
                  }`}
                >
                  {validationMessage.ok ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    {validationMessage.lines.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-[#232836] bg-[#0D1017] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#232836] bg-[#141822] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-mono text-[#E6E9F0]">
                    argocd-application.yaml (argoproj.io/v1alpha1)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleValidateConfig}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2A3144] bg-[#181D29] text-xs text-[#38C6F4] cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Validate Configuration</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(generatedArgoYaml);
                        setCopiedYaml(true);
                        setTimeout(() => setCopiedYaml(false), 1600);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2A3144] bg-[#181D29] text-xs text-[#D5DAE6] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedYaml ? 'Copied' : 'Copy YAML'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(`${appName || 'application'}-argocd.yaml`, generatedArgoYaml, 'text/yaml')
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#2A3144] bg-[#181D29] text-xs text-[#D5DAE6] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download YAML</span>
                    </button>
                  </div>
                </div>
                <pre className="p-4 text-xs font-mono text-[#D5DAE6] overflow-x-auto max-h-72 leading-5">
                  {generatedArgoYaml}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#232836] bg-[#121620] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep((step - 1) as 1 | 2 | 3 | 4) : onClose())}
            className="px-3.5 py-2 rounded-md border border-[#283044] bg-[#161B26] text-xs font-medium text-[#C8D0E0] hover:text-white cursor-pointer"
          >
            {step > 1 ? 'Back' : 'Cancel'}
          </button>

          <div className="flex items-center gap-2.5">
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((step + 1) as 1 | 2 | 3 | 4)}
                className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCreate}
                className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
              >
                {multiEnvEnabled ? 'Create Multi-Env Applications' : 'Create Application'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
