import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  CiToCdLink,
  GitOpsAppProject,
  GitOpsApplication,
  GitOpsApplicationSet,
  GitOpsAuditCategory,
  GitOpsAuditLog,
  GitOpsCluster,
  GitOpsContainerRegistry,
  GitOpsDeploymentRecord,
  GitOpsEnvironment,
  GitOpsRepository,
  GitOpsState,
} from '../types/gitops';
import {
  argoCdApiService,
  credentialVaultService,
  gitopsStorageService,
  projectAuthService,
} from '../services/gitops/gitopsServices';
import { buildApplicationResourceGraph } from '../services/gitops/gitopsSeedData';
import { useApp } from './AppContext';
import { createId } from '../utils/formatters';

interface GitOpsContextValue {
  gitops: GitOpsState;
  // Repositories
  upsertRepository: (
    repo: Omit<GitOpsRepository, 'createdAt' | 'updatedAt'> & {
      rawSecretInput?: string;
    }
  ) => GitOpsRepository;
  testRepositoryConnection: typeof argoCdApiService.testRepositoryConnection;
  refreshRepository: (repoId: string) => void;
  deleteRepository: (repoId: string) => void;

  // Clusters
  upsertCluster: (
    cluster: Omit<GitOpsCluster, 'createdAt' | 'updatedAt'>
  ) => GitOpsCluster;
  validateClusterChecks: typeof argoCdApiService.validateClusterEndpoint;
  recheckCluster: (clusterId: string) => void;
  deleteCluster: (clusterId: string) => void;

  // Environments
  upsertEnvironment: (
    env: Omit<GitOpsEnvironment, 'createdAt' | 'updatedAt'>
  ) => GitOpsEnvironment;
  deleteEnvironment: (envId: string) => void;

  // Applications
  createApplications: (apps: GitOpsApplication[]) => { created: GitOpsApplication[]; blockedReasons: string[] };
  updateApplication: (app: GitOpsApplication) => void;
  syncApplication: (
    appId: string,
    opts?: { prune?: boolean; dryRun?: boolean; revision?: string }
  ) => void;
  refreshApplication: (appId: string, hard?: boolean) => void;
  rollbackApplication: (appId: string, historyId: string) => void;
  deleteApplication: (appId: string, cascade: boolean) => void;

  // ApplicationSets
  upsertApplicationSet: (appSet: GitOpsApplicationSet, generateChildApps?: boolean) => void;
  deleteApplicationSet: (appSetId: string, cascadeApps?: boolean) => void;

  // Projects & Tenant Isolation
  upsertProject: (project: GitOpsAppProject) => void;
  deleteProject: (projectId: string) => void;

  // Container Registries (separate from Git/Helm/Cluster creds)
  upsertContainerRegistry: (
    reg: GitOpsContainerRegistry & { rawSecretInput?: string }
  ) => void;
  deleteContainerRegistry: (regId: string) => void;

  // Additive CI-to-CD Linking
  upsertCiToCdLink: (link: CiToCdLink) => void;
  deleteCiToCdLink: (linkId: string) => void;
  triggerCiToCdPromotion: (linkId: string, newTag?: string) => void;

  // Audit & Reset
  recordBlockedSecurityAudit: (action: string, target: string, details: string, projectId?: string) => void;
  resetGitOpsState: () => void;
}

const GitOpsContext = createContext<GitOpsContextValue | null>(null);

export const GitOpsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [gitops, setGitops] = useState<GitOpsState>(() => gitopsStorageService.load());
  const { addToast } = useApp();

  useEffect(() => {
    gitopsStorageService.save(gitops);
  }, [gitops]);

  const makeAudit = (
    category: GitOpsAuditCategory,
    action: string,
    target: string,
    details: string,
    outcome: GitOpsAuditLog['outcome'] = 'Allowed',
    projectId?: string
  ): GitOpsAuditLog => ({
    id: createId('aud'),
    timestamp: new Date().toISOString(),
    actor: 'Elena Rostova',
    category,
    action,
    target,
    projectId,
    outcome,
    details,
  });

  const recordBlockedSecurityAudit = useCallback(
    (action: string, target: string, details: string, projectId?: string) => {
      const entry = makeAudit('Security', action, target, details, 'Blocked', projectId);
      setGitops((prev) => ({
        ...prev,
        auditLogs: [entry, ...prev.auditLogs].slice(0, 100),
      }));
    },
    []
  );

  // Repositories
  const upsertRepository = useCallback(
    (
      repoInput: Omit<GitOpsRepository, 'createdAt' | 'updatedAt'> & {
        rawSecretInput?: string;
      }
    ): GitOpsRepository => {
      const nowIso = new Date().toISOString();
      const { rawSecretInput, ...rest } = repoInput;
      const existing = gitops.repositories.find((r) => r.id === rest.id);
      const masked =
        rest.authMethod === 'Public'
          ? undefined
          : rawSecretInput?.trim()
          ? credentialVaultService.maskSecret(
              rawSecretInput,
              rest.authMethod === 'GitHubApp'
                ? `App #${rest.githubAppMeta?.appId || 'app'} · `
                : rest.authMethod === 'SSHKey'
                ? 'ssh-key '
                : ''
            )
          : rest.maskedSecretPreview || existing?.maskedSecretPreview || '••••••••';

      const saved: GitOpsRepository = {
        ...rest,
        maskedSecretPreview: masked,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      const audit = makeAudit(
        'Repository',
        existing ? 'Updated GitOps repository' : 'Connected GitOps repository',
        saved.name,
        `${saved.type} · ${saved.url} (${saved.authMethod})`,
        'Allowed',
        saved.associatedProjectId
      );

      setGitops((prev) => ({
        ...prev,
        repositories: existing
          ? prev.repositories.map((r) => (r.id === saved.id ? saved : r))
          : [saved, ...prev.repositories],
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));

      addToast({
        type: 'success',
        title: existing ? 'Repository Updated' : 'Repository Connected',
        description: `${saved.name} (${saved.type}) registered with centralized Argo CD.`,
      });
      return saved;
    },
    [addToast, gitops.repositories]
  );

  const refreshRepository = useCallback(
    (repoId: string) => {
      const repo = gitops.repositories.find((r) => r.id === repoId);
      if (!repo) return;
      const check = argoCdApiService.testRepositoryConnection({
        url: repo.url,
        type: repo.type,
        authMethod: repo.authMethod,
        credentialInput: 'existing-vault-ref',
        githubAppId: repo.githubAppMeta?.appId,
        githubInstallationId: repo.githubAppMeta?.installationId,
        reusedCredentialId: repo.credentialRefId,
      });
      const nowIso = new Date().toISOString();
      setGitops((prev) => ({
        ...prev,
        repositories: prev.repositories.map((r) =>
          r.id === repoId
            ? {
                ...r,
                connectionStatus: check.ok ? 'Connected' : 'Failed',
                lastCheckedAt: nowIso,
                lastCheckMessage: check.message,
                updatedAt: nowIso,
              }
            : r
        ),
      }));
      addToast({
        type: check.ok ? 'info' : 'error',
        title: check.ok ? 'Repository Refreshed' : 'Repository Check Failed',
        description: `${repo.name}: ${check.message}`,
      });
    },
    [addToast, gitops.repositories]
  );

  const deleteRepository = useCallback(
    (repoId: string) => {
      const target = gitops.repositories.find((r) => r.id === repoId);
      if (!target) return;
      const inUse = gitops.applications.filter((a) =>
        a.sources.some((s) => s.repoId === repoId)
      );
      if (inUse.length > 0) {
        addToast({
          type: 'warning',
          title: 'Repository In Use',
          description: `${target.name} is referenced by ${inUse.length} active application(s). Update or remove them first.`,
        });
        return;
      }
      const audit = makeAudit(
        'Repository',
        'Removed repository',
        target.name,
        target.url,
        'Allowed',
        target.associatedProjectId
      );
      setGitops((prev) => ({
        ...prev,
        repositories: prev.repositories.filter((r) => r.id !== repoId),
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));
      addToast({ type: 'info', title: 'Repository Removed', description: target.name });
    },
    [addToast, gitops.applications, gitops.repositories]
  );

  // Clusters
  const upsertCluster = useCallback(
    (clusterInput: Omit<GitOpsCluster, 'createdAt' | 'updatedAt'>): GitOpsCluster => {
      const nowIso = new Date().toISOString();
      const existing = gitops.clusters.find((c) => c.id === clusterInput.id);
      const saved: GitOpsCluster = {
        ...clusterInput,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      const audit = makeAudit(
        'Cluster',
        existing ? 'Updated external cluster' : 'Registered external cluster',
        saved.name,
        `${saved.distribution} · ${saved.apiEndpoint} · Method: ${saved.connectionMethod}`,
        saved.connectionStatus === 'Connected' ? 'Allowed' : 'Failed'
      );
      setGitops((prev) => ({
        ...prev,
        clusters: existing
          ? prev.clusters.map((c) => (c.id === saved.id ? saved : c))
          : [saved, ...prev.clusters],
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));
      addToast({
        type: saved.connectionStatus === 'Connected' ? 'success' : 'warning',
        title: existing ? 'Cluster Updated' : 'Cluster Registered',
        description: `${saved.name} (${saved.distribution}) registered in centralized Argo CD.`,
      });
      return saved;
    },
    [addToast, gitops.clusters]
  );

  const recheckCluster = useCallback(
    (clusterId: string) => {
      const cl = gitops.clusters.find((c) => c.id === clusterId);
      if (!cl) return;
      const res = argoCdApiService.validateClusterEndpoint({
        apiEndpoint: cl.apiEndpoint,
        tlsVerify: cl.tlsVerify,
        hasCaCertificate: cl.hasCaCertificate,
        hasTokenOrAuth: true,
        allowedNamespaces: cl.allowedNamespaces,
      });
      const nowIso = new Date().toISOString();
      setGitops((prev) => ({
        ...prev,
        clusters: prev.clusters.map((c) =>
          c.id === clusterId
            ? {
                ...c,
                connectionStatus: res.status,
                lastError: res.error,
                lastCheckedAt: nowIso,
                validationChecks: res.checks,
                updatedAt: nowIso,
              }
            : c
        ),
      }));
      addToast({
        type: res.status === 'Connected' ? 'success' : 'error',
        title: res.status === 'Connected' ? 'Cluster Connectivity Verified' : 'Cluster Unreachable',
        description: res.error || `${cl.name}: ${res.checks.message}`,
      });
    },
    [addToast, gitops.clusters]
  );

  const deleteCluster = useCallback(
    (clusterId: string) => {
      const target = gitops.clusters.find((c) => c.id === clusterId);
      if (!target) return;
      const inUse = gitops.applications.filter((a) => a.clusterId === clusterId);
      if (inUse.length > 0) {
        addToast({
          type: 'warning',
          title: 'Cluster Has Active Applications',
          description: `${target.name} hosts ${inUse.length} GitOps application(s). Remove applications before deregistering.`,
        });
        return;
      }
      const audit = makeAudit('Cluster', 'Deregistered external cluster', target.name, target.apiEndpoint);
      setGitops((prev) => ({
        ...prev,
        clusters: prev.clusters.filter((c) => c.id !== clusterId),
        environments: prev.environments.map((env) => ({
          ...env,
          clusterBindings: env.clusterBindings.filter((b) => b.clusterId !== clusterId),
        })),
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));
      addToast({ type: 'info', title: 'Cluster Deregistered', description: target.name });
    },
    [addToast, gitops.applications, gitops.clusters]
  );

  // Environments
  const upsertEnvironment = useCallback(
    (envInput: Omit<GitOpsEnvironment, 'createdAt' | 'updatedAt'>): GitOpsEnvironment => {
      const nowIso = new Date().toISOString();
      const existing = gitops.environments.find((e) => e.id === envInput.id);
      const saved: GitOpsEnvironment = {
        ...envInput,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      const audit = makeAudit(
        'Environment',
        existing ? 'Updated logical environment' : 'Created logical environment',
        saved.name,
        `Type: ${saved.type} · ${saved.clusterBindings.length} cluster binding(s)`,
        'Allowed',
        saved.projectId
      );
      setGitops((prev) => ({
        ...prev,
        environments: existing
          ? prev.environments.map((e) => (e.id === saved.id ? saved : e))
          : [...prev.environments, saved],
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));
      addToast({
        type: 'success',
        title: existing ? 'Environment Updated' : 'Environment Created',
        description: `${saved.name} (${saved.clusterBindings.length} cluster binding${saved.clusterBindings.length === 1 ? '' : 's'})`,
      });
      return saved;
    },
    [addToast, gitops.environments]
  );

  const deleteEnvironment = useCallback(
    (envId: string) => {
      const target = gitops.environments.find((e) => e.id === envId);
      if (!target) return;
      const inUse = gitops.applications.filter((a) => a.environmentId === envId);
      if (inUse.length > 0) {
        addToast({
          type: 'warning',
          title: 'Environment Has Applications',
          description: `Delete or reassign the ${inUse.length} application(s) in ${target.name} first.`,
        });
        return;
      }
      const audit = makeAudit('Environment', 'Deleted logical environment', target.name, target.type, 'Allowed', target.projectId);
      setGitops((prev) => ({
        ...prev,
        environments: prev.environments.filter((e) => e.id !== envId),
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));
      addToast({ type: 'info', title: 'Environment Deleted', description: target.name });
    },
    [addToast, gitops.applications, gitops.environments]
  );

  // Applications
  const createApplications = useCallback(
    (apps: GitOpsApplication[]) => {
      const blockedReasons: string[] = [];
      for (const app of apps) {
        const proj = gitops.projects.find((p) => p.id === app.projectId);
        const cluster = gitops.clusters.find((c) => c.id === app.clusterId);
        const check = projectAuthService.validateApplicationPlacement({
          project: proj,
          projectId: app.projectId,
          cluster,
          namespace: app.namespace,
          repoUrls: app.sources.map((s) => s.repoUrl),
          repositories: gitops.repositories,
        });
        if (!check.allowed) {
          blockedReasons.push(...check.reasons);
        }
      }

      if (blockedReasons.length > 0) {
        recordBlockedSecurityAudit(
          'Blocked GitOps Application creation',
          apps.map((a) => a.name).join(', '),
          blockedReasons.join(' '),
          apps[0]?.projectId
        );
        addToast({
          type: 'error',
          title: 'Tenant Isolation / AppProject Policy Violation',
          description: blockedReasons[0],
        });
        return { created: [], blockedReasons };
      }

      const newAudits = apps.map((app) =>
        makeAudit(
          'Application',
          'Created GitOps Application',
          app.name,
          `Source: ${app.sourceType} · Namespace: ${app.namespace} · Sync: ${app.syncPolicy.mode}`,
          'Allowed',
          app.projectId
        )
      );

      setGitops((prev) => ({
        ...prev,
        applications: [...apps, ...prev.applications],
        auditLogs: [...newAudits, ...prev.auditLogs].slice(0, 100),
      }));

      addToast({
        type: 'success',
        title: apps.length > 1 ? `Created ${apps.length} Environment Applications` : 'GitOps Application Created',
        description: apps.map((a) => a.name).join(', '),
      });

      return { created: apps, blockedReasons: [] };
    },
    [addToast, gitops.clusters, gitops.projects, gitops.repositories, recordBlockedSecurityAudit]
  );

  const updateApplication = useCallback(
    (updated: GitOpsApplication) => {
      const nowIso = new Date().toISOString();
      const audit = makeAudit(
        'Application',
        'Updated Application configuration',
        updated.name,
        `SyncPolicy: ${updated.syncPolicy.mode} · Sources: ${updated.sources.length}`,
        'Allowed',
        updated.projectId
      );
      setGitops((prev) => ({
        ...prev,
        applications: prev.applications.map((a) =>
          a.id === updated.id ? { ...updated, updatedAt: nowIso } : a
        ),
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));
      addToast({ type: 'success', title: 'Application Updated', description: updated.name });
    },
    [addToast]
  );

  const syncApplication = useCallback(
    (appId: string, opts?: { prune?: boolean; dryRun?: boolean; revision?: string }) => {
      const app = gitops.applications.find((a) => a.id === appId);
      if (!app) return;

      if (opts?.dryRun) {
        addToast({
          type: 'info',
          title: 'Dry-Run Validation Passed',
          description: `Simulated dry-run sync for ${app.name} verified ${app.resources.length} resource manifests without mutating cluster state.`,
        });
        return;
      }

      const env = gitops.environments.find((e) => e.id === app.environmentId);
      const cluster = gitops.clusters.find((c) => c.id === app.clusterId);
      const { updatedApp, deploymentRecord } = argoCdApiService.computeSyncResult(app);

      const fullDeployment: GitOpsDeploymentRecord = {
        ...deploymentRecord,
        environmentName: env?.name || 'Unknown',
        clusterName: cluster?.name || 'Unknown',
      };

      const audit = makeAudit(
        'Application',
        'Synced GitOps Application (Simulated)',
        app.name,
        `Cluster: ${fullDeployment.clusterName} · Namespace: ${app.namespace}${opts?.prune ? ' · Prune=true' : ''}`,
        'Allowed',
        app.projectId
      );

      setGitops((prev) => ({
        ...prev,
        applications: prev.applications.map((a) => (a.id === appId ? updatedApp : a)),
        deployments: [fullDeployment, ...prev.deployments].slice(0, 100),
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));

      addToast({
        type: 'success',
        title: 'Simulated Argo CD Sync Completed',
        description: `${app.name} reconciled in ${fullDeployment.clusterName} (${fullDeployment.namespace}).`,
      });
    },
    [addToast, gitops.applications, gitops.clusters, gitops.environments]
  );

  const refreshApplication = useCallback(
    (appId: string, hard = false) => {
      const app = gitops.applications.find((a) => a.id === appId);
      if (!app) return;
      const nowIso = new Date().toISOString();
      setGitops((prev) => ({
        ...prev,
        applications: prev.applications.map((a) =>
          a.id === appId ? { ...a, lastRefreshedAt: nowIso } : a
        ),
      }));
      addToast({
        type: 'info',
        title: hard ? 'Hard Refresh Completed' : 'Application Refreshed',
        description: hard
          ? `Cleared manifest cache and re-compared ${app.name} live vs desired state.`
          : `Re-compared ${app.name} Git revision against live cluster state.`,
      });
    },
    [addToast, gitops.applications]
  );

  const rollbackApplication = useCallback(
    (appId: string, historyId: string) => {
      const app = gitops.applications.find((a) => a.id === appId);
      if (!app) return;
      const rev = app.history.find((h) => h.id === historyId);
      if (!rev) return;

      const nowIso = new Date().toISOString();
      const env = gitops.environments.find((e) => e.id === app.environmentId);
      const cluster = gitops.clusters.find((c) => c.id === app.clusterId);

      const updatedPolicy =
        app.syncPolicy.mode === 'Automatic' && app.syncPolicy.selfHeal
          ? { ...app.syncPolicy, mode: 'Manual' as const, selfHeal: false }
          : app.syncPolicy;

      const rollbackRecord: GitOpsDeploymentRecord = {
        id: createId('dep'),
        applicationId: app.id,
        applicationName: app.name,
        projectId: app.projectId,
        environmentId: app.environmentId,
        environmentName: env?.name || 'Unknown',
        clusterId: app.clusterId,
        clusterName: cluster?.name || 'Unknown',
        namespace: app.namespace,
        revision: rev.shortRevision,
        imageTag: rev.imageTag,
        triggerSource: 'Rollback',
        actor: 'Elena Rostova',
        status: 'Succeeded',
        message: `Rolled back live cluster state to revision ${rev.shortRevision} (${rev.message}).`,
        startedAt: nowIso,
        finishedAt: nowIso,
        durationMs: 19000,
      };

      const audit = makeAudit(
        'Application',
        'Executed GitOps Rollback',
        app.name,
        `Reverted to ${rev.shortRevision}${
          app.syncPolicy.mode === 'Automatic'
            ? ' · Auto-sync temporarily paused to prevent immediate re-sync to HEAD'
            : ''
        }`,
        'Allowed',
        app.projectId
      );

      setGitops((prev) => ({
        ...prev,
        applications: prev.applications.map((a) =>
          a.id === appId
            ? {
                ...a,
                currentRevision: rev.shortRevision,
                syncStatus: 'OutOfSync',
                healthStatus: 'Healthy',
                syncPolicy: updatedPolicy,
                lastSyncedAt: nowIso,
                updatedAt: nowIso,
                history: [
                  {
                    id: createId('hist'),
                    revision: rev.revision,
                    shortRevision: rev.shortRevision,
                    author: 'Elena Rostova',
                    message: `Rollback to ${rev.shortRevision}: ${rev.message}`,
                    deployedAt: nowIso,
                    status: 'Succeeded',
                    triggeredBy: 'Rollback',
                    imageTag: rev.imageTag,
                  },
                  ...a.history,
                ],
              }
            : a
        ),
        deployments: [rollbackRecord, ...prev.deployments].slice(0, 100),
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));

      addToast({
        type: 'warning',
        title: `Rolled Back to ${rev.shortRevision}`,
        description:
          app.syncPolicy.mode === 'Automatic'
            ? 'Auto-sync was paused so Argo CD does not re-apply HEAD. Revert the Git commit for permanent GitOps alignment.'
            : 'App now shows OutOfSync relative to Git HEAD. Revert the Git commit to align GitOps state.',
      });
    },
    [addToast, gitops.applications, gitops.clusters, gitops.environments]
  );

  const deleteApplication = useCallback(
    (appId: string, cascade: boolean) => {
      const target = gitops.applications.find((a) => a.id === appId);
      if (!target) return;
      const audit = makeAudit(
        'Application',
        cascade ? 'Deleted Application (Cascade K8s resources)' : 'Removed Application from Argo CD (Non-cascade)',
        target.name,
        `Namespace: ${target.namespace} · Cascade=${cascade}`,
        'Allowed',
        target.projectId
      );
      setGitops((prev) => ({
        ...prev,
        applications: prev.applications.filter((a) => a.id !== appId),
        applicationSets: prev.applicationSets.map((as) => ({
          ...as,
          generatedApplicationIds: as.generatedApplicationIds.filter((id) => id !== appId),
        })),
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));
      addToast({
        type: 'info',
        title: 'Application Deleted',
        description: cascade
          ? `${target.name} and its managed Kubernetes resources were removed.`
          : `${target.name} removed from Argo CD; live Kubernetes workloads were retained.`,
      });
    },
    [addToast, gitops.applications]
  );

  // ApplicationSets
  const upsertApplicationSet = useCallback(
    (appSet: GitOpsApplicationSet, generateChildApps = true) => {
      const nowIso = new Date().toISOString();
      const existing = gitops.applicationSets.find((s) => s.id === appSet.id);
      const generatedApps: GitOpsApplication[] = [];

      if (generateChildApps && !existing && appSet.generatorType === 'List') {
        const repo = gitops.repositories.find((r) => r.id === appSet.templateRepoId);
        for (const el of appSet.listElements) {
          const childName = `${appSet.name}-${el.envName}`;
          const graph = buildApplicationResourceGraph({
            appName: childName,
            namespace: el.namespace,
            imageRepo: 'ghcr.io/fintech-core/' + appSet.name,
            desiredTag: 'v1.0.0',
            liveTag: 'v1.0.0',
            replicas: el.envName === 'prod' ? 3 : 2,
            health: 'Healthy',
            sync: 'Synced',
          });
          generatedApps.push({
            id: createId('app'),
            name: childName,
            microserviceGroup: appSet.name,
            description: `Generated by ApplicationSet ${appSet.name} (${el.envName})`,
            projectId: appSet.projectId,
            environmentId: el.environmentId,
            clusterId: el.clusterId,
            namespace: el.namespace,
            labels: [
              { key: 'argocd.argoproj.io/application-set', value: appSet.name },
              { key: 'env', value: el.envName },
            ],
            annotations: [],
            sourceType: appSet.templateSourceType,
            sources: [
              {
                id: createId('src'),
                sourceKind: appSet.templateSourceType,
                repoId: appSet.templateRepoId,
                repoUrl: repo?.url || 'https://github.com/fintech-core/gitops-manifests.git',
                targetRevision: appSet.templateRevision,
                path: appSet.templateSourceType !== 'HelmRepo' ? appSet.templatePathOrChart : undefined,
                chart: appSet.templateSourceType === 'HelmRepo' ? appSet.templatePathOrChart : undefined,
                valueFiles: el.valuesFile ? [el.valuesFile] : undefined,
              },
            ],
            syncPolicy: appSet.syncPolicy,
            healthStatus: 'Healthy',
            syncStatus: 'Synced',
            currentRevision: 'main',
            targetRevision: appSet.templateRevision,
            lastSyncedAt: nowIso,
            lastRefreshedAt: nowIso,
            managedByApplicationSetId: appSet.id,
            managedByApplicationSetName: appSet.name,
            resources: graph.resources,
            events: graph.events,
            podLogs: graph.podLogs,
            history: [
              {
                id: createId('hist'),
                revision: 'init001',
                shortRevision: 'init001',
                author: 'ApplicationSet Controller',
                message: `Generated by ApplicationSet ${appSet.name}`,
                deployedAt: nowIso,
                status: 'Succeeded',
                triggeredBy: 'ApplicationSet',
              },
            ],
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }

      const finalAppSet: GitOpsApplicationSet = {
        ...appSet,
        generatedApplicationIds: existing
          ? appSet.generatedApplicationIds
          : generatedApps.map((g) => g.id),
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      const audit = makeAudit(
        'ApplicationSet',
        existing ? 'Updated ApplicationSet' : 'Created ApplicationSet',
        finalAppSet.name,
        `Generator: ${finalAppSet.generatorType} · Generated apps: ${finalAppSet.generatedApplicationIds.length}`,
        'Allowed',
        finalAppSet.projectId
      );

      setGitops((prev) => ({
        ...prev,
        applicationSets: existing
          ? prev.applicationSets.map((s) => (s.id === finalAppSet.id ? finalAppSet : s))
          : [finalAppSet, ...prev.applicationSets],
        applications: generatedApps.length > 0 ? [...generatedApps, ...prev.applications] : prev.applications,
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));

      addToast({
        type: 'success',
        title: existing ? 'ApplicationSet Updated' : 'ApplicationSet Created',
        description:
          generatedApps.length > 0
            ? `${finalAppSet.name} generated ${generatedApps.length} managed child application(s).`
            : finalAppSet.name,
      });
    },
    [addToast, gitops.applicationSets, gitops.repositories]
  );

  const deleteApplicationSet = useCallback(
    (appSetId: string, cascadeApps = false) => {
      const target = gitops.applicationSets.find((s) => s.id === appSetId);
      if (!target) return;
      const audit = makeAudit(
        'ApplicationSet',
        'Deleted ApplicationSet',
        target.name,
        `Cascade child apps: ${cascadeApps}`,
        'Allowed',
        target.projectId
      );
      setGitops((prev) => ({
        ...prev,
        applicationSets: prev.applicationSets.filter((s) => s.id !== appSetId),
        applications: cascadeApps
          ? prev.applications.filter((a) => a.managedByApplicationSetId !== appSetId)
          : prev.applications.map((a) =>
              a.managedByApplicationSetId === appSetId
                ? { ...a, managedByApplicationSetId: undefined, managedByApplicationSetName: undefined }
                : a
            ),
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));
      addToast({ type: 'info', title: 'ApplicationSet Deleted', description: target.name });
    },
    [addToast, gitops.applicationSets]
  );

  // Projects
  const upsertProject = useCallback(
    (project: GitOpsAppProject) => {
      const nowIso = new Date().toISOString();
      const existing = gitops.projects.find((p) => p.id === project.id);
      const saved: GitOpsAppProject = {
        ...project,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      const audit = makeAudit(
        'Project',
        existing ? 'Updated AppProject RBAC & boundaries' : 'Created AppProject',
        saved.name,
        `Destinations: ${saved.allowedDestinations.length} · Isolation=${saved.enforceTenantIsolation}`,
        'Allowed',
        saved.id
      );
      setGitops((prev) => ({
        ...prev,
        projects: existing
          ? prev.projects.map((p) => (p.id === saved.id ? saved : p))
          : [...prev.projects, saved],
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));
      addToast({
        type: 'success',
        title: existing ? 'AppProject Saved' : 'AppProject Created',
        description: saved.name,
      });
    },
    [addToast, gitops.projects]
  );

  const deleteProject = useCallback(
    (projectId: string) => {
      const target = gitops.projects.find((p) => p.id === projectId);
      if (!target) return;
      const inUse = gitops.applications.filter((a) => a.projectId === projectId);
      if (inUse.length > 0) {
        addToast({
          type: 'warning',
          title: 'Project Contains Active Applications',
          description: `${target.name} still contains ${inUse.length} application(s).`,
        });
        return;
      }
      const audit = makeAudit('Project', 'Deleted AppProject', target.name, target.tenantOrg, 'Allowed', projectId);
      setGitops((prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== projectId),
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));
      addToast({ type: 'info', title: 'AppProject Deleted', description: target.name });
    },
    [addToast, gitops.applications, gitops.projects]
  );

  // Container Registries
  const upsertContainerRegistry = useCallback(
    (regInput: GitOpsContainerRegistry & { rawSecretInput?: string }) => {
      const { rawSecretInput, ...reg } = regInput;
      const existing = gitops.containerRegistries.find((r) => r.id === reg.id);
      const saved: GitOpsContainerRegistry = {
        ...reg,
        maskedSecretPreview: rawSecretInput?.trim()
          ? credentialVaultService.maskSecret(rawSecretInput)
          : reg.maskedSecretPreview || existing?.maskedSecretPreview || '••••••••',
        lastVerifiedAt: new Date().toISOString(),
      };
      const audit = makeAudit(
        'Registry',
        existing ? 'Updated Container Registry credential' : 'Added Container Registry credential',
        saved.name,
        `${saved.registryUrl} · ImagePullSecret: ${saved.imagePullSecretName}`,
        'Allowed',
        saved.projectId
      );
      setGitops((prev) => ({
        ...prev,
        containerRegistries: existing
          ? prev.containerRegistries.map((r) => (r.id === saved.id ? saved : r))
          : [saved, ...prev.containerRegistries],
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));
      addToast({
        type: 'success',
        title: 'Container Registry Saved',
        description: `${saved.name} (${saved.imagePullSecretName})`,
      });
    },
    [addToast, gitops.containerRegistries]
  );

  const deleteContainerRegistry = useCallback(
    (regId: string) => {
      const target = gitops.containerRegistries.find((r) => r.id === regId);
      if (!target) return;
      setGitops((prev) => ({
        ...prev,
        containerRegistries: prev.containerRegistries.filter((r) => r.id !== regId),
      }));
      addToast({ type: 'info', title: 'Container Registry Removed', description: target.name });
    },
    [addToast, gitops.containerRegistries]
  );

  // Additive CI-to-CD Linking
  const upsertCiToCdLink = useCallback(
    (link: CiToCdLink) => {
      const existing = gitops.ciToCdLinks.find((l) => l.id === link.id);
      const audit = makeAudit(
        'CI-to-CD',
        existing ? 'Updated CI-to-CD GitOps link' : 'Linked CI pipeline to GitOps Application',
        link.name,
        `CI: ${link.ciPipelineName} -> GitOps App: ${link.gitopsApplicationName} (${link.updateMethod})`
      );
      setGitops((prev) => ({
        ...prev,
        ciToCdLinks: existing
          ? prev.ciToCdLinks.map((l) => (l.id === link.id ? link : l))
          : [link, ...prev.ciToCdLinks],
        applications: prev.applications.map((a) =>
          a.id === link.gitopsApplicationId ? { ...a, ciToCdLinkId: link.id } : a
        ),
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));
      addToast({
        type: 'success',
        title: 'CI-to-CD Integration Saved',
        description: `${link.ciPipelineName} -> ${link.gitopsApplicationName} (${link.updateMethod})`,
      });
    },
    [addToast, gitops.ciToCdLinks]
  );

  const deleteCiToCdLink = useCallback(
    (linkId: string) => {
      setGitops((prev) => ({
        ...prev,
        ciToCdLinks: prev.ciToCdLinks.filter((l) => l.id !== linkId),
      }));
      addToast({ type: 'info', title: 'CI-to-CD Link Removed' });
    },
    [addToast]
  );

  const triggerCiToCdPromotion = useCallback(
    (linkId: string, newTag?: string) => {
      const link = gitops.ciToCdLinks.find((l) => l.id === linkId);
      if (!link) return;
      const app = gitops.applications.find((a) => a.id === link.gitopsApplicationId);
      if (!app) return;
      const env = gitops.environments.find((e) => e.id === app.environmentId);
      const cluster = gitops.clusters.find((c) => c.id === app.clusterId);

      const nowIso = new Date().toISOString();
      const shortSha = Math.random().toString(16).slice(2, 9);
      const tag = newTag?.trim() || `v2.5.${Math.floor(Math.random() * 40 + 10)}-${shortSha.slice(0, 5)}`;
      const commitOrPr =
        link.updateMethod === 'PullRequest' ? `PR #${Math.floor(Math.random() * 500 + 420)}` : shortSha;

      const shouldAutoSync = app.syncPolicy.mode === 'Automatic' && !link.requireApproval;

      const depRecord: GitOpsDeploymentRecord = {
        id: createId('dep'),
        applicationId: app.id,
        applicationName: app.name,
        projectId: app.projectId,
        environmentId: app.environmentId,
        environmentName: env?.name || 'Unknown',
        clusterId: app.clusterId,
        clusterName: cluster?.name || 'Unknown',
        namespace: app.namespace,
        revision: shortSha,
        imageTag: tag,
        triggerSource: 'CI-to-CD Trigger',
        actor: 'ci-bot@fintech.io',
        status: shouldAutoSync ? 'Succeeded' : 'InProgress',
        message:
          link.updateMethod === 'PullRequest'
            ? `Opened ${commitOrPr} updating ${link.manifestOrValuesKey}=${tag} in ${link.targetFilePath}`
            : `Committed ${shortSha} updating ${link.manifestOrValuesKey}=${tag} (${shouldAutoSync ? 'auto-synced' : 'awaiting sync'})`,
        startedAt: nowIso,
        finishedAt: shouldAutoSync ? nowIso : undefined,
        durationMs: shouldAutoSync ? 22000 : 0,
      };

      const audit = makeAudit(
        'CI-to-CD',
        link.updateMethod === 'PullRequest' ? `Opened GitOps PR ${commitOrPr}` : `Committed tag ${tag} to GitOps repo`,
        app.name,
        `CI Pipeline "${link.ciPipelineName}" promoted ${link.imageRepository}:${tag} via ${link.targetFilePath}`,
        'Allowed',
        app.projectId
      );

      setGitops((prev) => ({
        ...prev,
        ciToCdLinks: prev.ciToCdLinks.map((l) =>
          l.id === linkId
            ? { ...l, lastTriggeredAt: nowIso, lastImageTag: tag, lastCommitOrPr: commitOrPr }
            : l
        ),
        applications: prev.applications.map((a) =>
          a.id === app.id
            ? {
                ...a,
                syncStatus: shouldAutoSync ? 'Synced' : 'OutOfSync',
                currentRevision: shouldAutoSync ? shortSha : a.currentRevision,
                lastSyncedAt: shouldAutoSync ? nowIso : a.lastSyncedAt,
                lastRefreshedAt: nowIso,
                updatedAt: nowIso,
                history: [
                  {
                    id: createId('hist'),
                    revision: `${shortSha}aa12`,
                    shortRevision: shortSha,
                    author: 'ci-bot@fintech.io',
                    message: `CI promotion (${link.ciPipelineName}): ${link.manifestOrValuesKey}=${tag}`,
                    deployedAt: nowIso,
                    status: shouldAutoSync ? 'Succeeded' : 'Running',
                    triggeredBy: 'CI-to-CD Trigger',
                    imageTag: tag,
                  },
                  ...a.history,
                ],
              }
            : a
        ),
        deployments: [depRecord, ...prev.deployments].slice(0, 100),
        auditLogs: [audit, ...prev.auditLogs].slice(0, 100),
      }));

      addToast({
        type: 'success',
        title: `CI-to-CD Promotion: ${tag}`,
        description:
          link.updateMethod === 'PullRequest'
            ? `Created ${commitOrPr} for ${app.name}. Merge PR to reconcile via centralized Argo CD.`
            : shouldAutoSync
            ? `Committed ${shortSha} and auto-synced ${app.name} to ${cluster?.name}.`
            : `Committed ${shortSha} — ${app.name} is now OutOfSync awaiting manual approval/sync.`,
      });
    },
    [addToast, gitops.applications, gitops.ciToCdLinks, gitops.clusters, gitops.environments]
  );

  const resetGitOpsState = useCallback(() => {
    setGitops(gitopsStorageService.reset());
    addToast({ type: 'info', title: 'GitOps CD Reset', description: 'Restored default centralized Argo CD workspace state.' });
  }, [addToast]);

  return (
    <GitOpsContext.Provider
      value={{
        gitops,
        upsertRepository,
        testRepositoryConnection: argoCdApiService.testRepositoryConnection,
        refreshRepository,
        deleteRepository,
        upsertCluster,
        validateClusterChecks: argoCdApiService.validateClusterEndpoint,
        recheckCluster,
        deleteCluster,
        upsertEnvironment,
        deleteEnvironment,
        createApplications,
        updateApplication,
        syncApplication,
        refreshApplication,
        rollbackApplication,
        deleteApplication,
        upsertApplicationSet,
        deleteApplicationSet,
        upsertProject,
        deleteProject,
        upsertContainerRegistry,
        deleteContainerRegistry,
        upsertCiToCdLink,
        deleteCiToCdLink,
        triggerCiToCdPromotion,
        recordBlockedSecurityAudit,
        resetGitOpsState,
      }}
    >
      {children}
    </GitOpsContext.Provider>
  );
};

export function useGitOps(): GitOpsContextValue {
  const ctx = useContext(GitOpsContext);
  if (!ctx) throw new Error('useGitOps must be used within GitOpsProvider');
  return ctx;
}
