import {
  ClusterValidationChecks,
  GitOpsAppProject,
  GitOpsApplication,
  GitOpsCluster,
  GitOpsDeploymentRecord,
  GitOpsRepository,
  GitOpsState,
} from '../../types/gitops';
import { DEMO_RECORD_IDS, getInitialGitOpsState } from './gitopsSeedData';

const GITOPS_STORAGE_KEY = 'cicd_paas_gitops_cd_v1';

// 1. Storage Isolation Service (separate from CI PlatformState)
export const gitopsStorageService = {
  load(): GitOpsState {
    try {
      const raw = localStorage.getItem(GITOPS_STORAGE_KEY);
      if (!raw) return getInitialGitOpsState();
      const parsed = JSON.parse(raw) as Partial<GitOpsState>;
      const defaults = getInitialGitOpsState();

      // Remove only identifiable previously-seeded demo records; preserve all genuine user-created items
      const cleaned: GitOpsState = {
        ...defaults,
        ...parsed,
        mode: 'simulated-control-plane',
        projects: (parsed.projects ?? []).filter((x) => !DEMO_RECORD_IDS.projects.has(x.id)),
        repositories: (parsed.repositories ?? []).filter(
          (x) => !DEMO_RECORD_IDS.repositories.has(x.id)
        ),
        clusters: (parsed.clusters ?? []).filter((x) => !DEMO_RECORD_IDS.clusters.has(x.id)),
        environments: (parsed.environments ?? []).filter(
          (x) => !DEMO_RECORD_IDS.environments.has(x.id)
        ),
        applications: (parsed.applications ?? []).filter(
          (x) => !DEMO_RECORD_IDS.applications.has(x.id)
        ),
        applicationSets: (parsed.applicationSets ?? []).filter(
          (x) => !DEMO_RECORD_IDS.applicationSets.has(x.id)
        ),
        containerRegistries: (parsed.containerRegistries ?? []).filter(
          (x) => !DEMO_RECORD_IDS.containerRegistries.has(x.id)
        ),
        ciToCdLinks: (parsed.ciToCdLinks ?? []).filter(
          (x) => !DEMO_RECORD_IDS.ciToCdLinks.has(x.id)
        ),
        deployments: (parsed.deployments ?? []).filter(
          (x) => !DEMO_RECORD_IDS.deployments.has(x.id)
        ),
        auditLogs: (parsed.auditLogs ?? []).filter(
          (x) => !DEMO_RECORD_IDS.auditLogs.has(x.id)
        ),
      };

      return cleaned;
    } catch {
      return getInitialGitOpsState();
    }
  },
  save(state: GitOpsState): void {
    try {
      localStorage.setItem(GITOPS_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors gracefully
    }
  },
  reset(): GitOpsState {
    const fresh = getInitialGitOpsState();
    this.save(fresh);
    return fresh;
  },
};

// 2. Credential Vault / Redaction Service (never expose plaintext secrets)
export const credentialVaultService = {
  maskSecret(raw: string | undefined, prefix = ''): string {
    const trimmed = (raw || '').trim();
    if (!trimmed) return '••••••••';
    const tail = trimmed.length > 4 ? trimmed.slice(-4) : '••••';
    return `${prefix}${'•'.repeat(12)}${tail}`;
  },
  redactYamlSecrets(yamlText: string): string {
    return yamlText.replace(
      /(token|password|privateKey|secret|apiKey)\s*:\s*["']?([^\s"']+)["']?/gi,
      '$1: "<REDACTED>"'
    );
  },
};

// 3. Tenant & AppProject Authorization Service
export const projectAuthService = {
  validateApplicationPlacement(params: {
    project: GitOpsAppProject | undefined;
    projectId?: string;
    cluster: GitOpsCluster | undefined;
    namespace: string;
    repoUrls: string[];
    repositories: GitOpsRepository[];
  }): { allowed: boolean; reasons: string[] } {
    const { project, projectId, cluster, namespace, repoUrls, repositories } = params;
    const reasons: string[] = [];

    const isInternalDefaultProject = !project && (!projectId || projectId === 'default');
    if (!project && !isInternalDefaultProject) {
      return { allowed: false, reasons: ['Target Argo CD AppProject was not found.'] };
    }
    if (!cluster) {
      return { allowed: false, reasons: ['Target Kubernetes cluster was not found.'] };
    }

    if (cluster.isProviderControlPlane || namespace.trim().toLowerCase() === 'argocd') {
      reasons.push(
        'Tenant isolation policy blocks deploying customer workloads into the provider control-plane cluster or the centralized "argocd" namespace.'
      );
    }

    if (
      cluster.allowedNamespaces.length > 0 &&
      !cluster.allowedNamespaces.includes('*') &&
      !cluster.allowedNamespaces.includes(namespace)
    ) {
      reasons.push(
        `Namespace "${namespace}" is outside cluster "${cluster.name}" allowed namespaces (${cluster.allowedNamespaces.join(', ')}).`
      );
    }

    if (project && project.enforceTenantIsolation) {
      const matchingDest = project.allowedDestinations.some((dest) => {
        if (dest.clusterId !== cluster.id) return false;
        const pattern = dest.namespacePattern.trim();
        if (pattern === '*') return true;
        if (pattern.endsWith('*')) {
          return namespace.startsWith(pattern.slice(0, -1));
        }
        return namespace === pattern;
      });

      if (!matchingDest) {
        reasons.push(
          `Destination "${cluster.name} / ${namespace}" is not permitted by AppProject "${project.name}" isolation rules.`
        );
      }

      const allowedUrls = new Set(
        (project.allowAllProjectRepos
          ? repositories.filter((r) => r.associatedProjectId === project.id || r.associatedProjectId === 'default')
          : repositories.filter((r) => project.allowedRepoIds.includes(r.id))
        ).map((r) => r.url.trim())
      );

      for (const url of repoUrls) {
        if (url && !allowedUrls.has(url.trim())) {
          reasons.push(
            `Repository "${url}" is not authorized in AppProject "${project.name}".`
          );
        }
      }
    }

    return { allowed: reasons.length === 0, reasons };
  },
};

// 4. Centralized Argo CD API Integration Adapter (Simulated Control Plane Mode)
export const argoCdApiService = {
  testRepositoryConnection(params: {
    url: string;
    type: GitOpsRepository['type'];
    authMethod: GitOpsRepository['authMethod'];
    credentialInput?: string;
    githubAppId?: string;
    githubInstallationId?: string;
    reusedCredentialId?: string;
  }): { ok: boolean; message: string; simulated: boolean } {
    const url = params.url.trim();
    if (!url) {
      return { ok: false, message: 'Repository URL is required.', simulated: true };
    }
    if (params.type === 'OCI' && !url.startsWith('oci://')) {
      return {
        ok: false,
        message: 'OCI Helm Registry URL must start with oci:// (e.g., oci://ghcr.io/org/charts).',
        simulated: true,
      };
    }
    if (params.type !== 'OCI' && !/^https?:\/\/|^git@|^ssh:\/\//i.test(url)) {
      return {
        ok: false,
        message: 'Invalid repository URL scheme. Use https://, ssh://, or git@.',
        simulated: true,
      };
    }
    if (/unreachable|invalid|denied|fail/i.test(url)) {
      return {
        ok: false,
        message:
          'Simulated check failed: Repository endpoint returned authentication error or could not be reached from centralized Argo CD repo-server.',
        simulated: true,
      };
    }
    if (params.authMethod === 'GitHubApp' && (!params.githubAppId?.trim() || !params.githubInstallationId?.trim())) {
      return {
        ok: false,
        message: 'GitHub App ID and Installation ID are required for GitHub App authentication.',
        simulated: true,
      };
    }
    if (params.authMethod === 'ExistingCredential' && !params.reusedCredentialId) {
      return {
        ok: false,
        message: 'Select an existing compatible CI credential to test.',
        simulated: true,
      };
    }
    if (
      (params.authMethod === 'PersonalAccessToken' ||
        params.authMethod === 'SSHKey' ||
        params.authMethod === 'UsernamePassword') &&
      !params.credentialInput?.trim()
    ) {
      return {
        ok: false,
        message: 'Credentials are required for the selected authentication method.',
        simulated: true,
      };
    }

    return {
      ok: true,
      message:
        'Simulated validation passed: Centralized Argo CD repo-server verified repository structure and authentication metadata (no live external network request was issued).',
      simulated: true,
    };
  },

  validateClusterEndpoint(params: {
    apiEndpoint: string;
    tlsVerify: boolean;
    hasCaCertificate: boolean;
    hasTokenOrAuth: boolean;
    allowedNamespaces: string[];
  }): {
    status: GitOpsCluster['connectionStatus'];
    checks: ClusterValidationChecks;
    error?: string;
    simulated: boolean;
  } {
    const endpoint = params.apiEndpoint.trim();
    const nowIso = new Date().toISOString();

    if (!endpoint || !/^https:\/\/.+/i.test(endpoint)) {
      return {
        status: 'Unreachable',
        error:
          'Kubernetes API endpoint must be a valid HTTPS URL. Centralized Argo CD requires secure HTTPS network connectivity to the customer Kubernetes API server.',
        checks: {
          connectivity: 'Failed',
          authentication: 'Pending',
          permissions: 'Pending',
          checkedAt: nowIso,
          message: 'Invalid or non-HTTPS Kubernetes API endpoint.',
        },
        simulated: true,
      };
    }

    if (/unreachable|timeout|127\.0\.0\.1|localhost|0\.0\.0\.0|invalid/i.test(endpoint)) {
      return {
        status: 'Unreachable',
        error:
          'Cluster API endpoint is unreachable from the centralized Argo CD control plane. Ensure PrivateLink/VPN/firewall allowlisting permits HTTPS (443/6443) from the provider cluster to this Kubernetes API endpoint.',
        checks: {
          connectivity: 'Failed',
          authentication: 'Pending',
          permissions: 'Pending',
          checkedAt: nowIso,
          message: 'Network handshake failed (simulated unreachable endpoint).',
        },
        simulated: true,
      };
    }

    if (!params.hasTokenOrAuth) {
      return {
        status: 'AuthFailed',
        error: 'Authentication credentials missing. Provide a scoped Service Account bearer token or valid kubeconfig context.',
        checks: {
          connectivity: 'Passed',
          authentication: 'Failed',
          permissions: 'Pending',
          checkedAt: nowIso,
          message: 'TLS reachable, but Kubernetes API rejected unauthenticated request (401).',
        },
        simulated: true,
      };
    }

    if (params.allowedNamespaces.length === 0) {
      return {
        status: 'PermissionDenied',
        error: 'Specify at least one allowed namespace so least-privilege RBAC boundaries can be validated.',
        checks: {
          connectivity: 'Passed',
          authentication: 'Passed',
          permissions: 'Failed',
          checkedAt: nowIso,
          message: 'RBAC scope requires one or more allowed namespaces.',
        },
        simulated: true,
      };
    }

    return {
      status: 'Connected',
      checks: {
        connectivity: 'Passed',
        authentication: 'Passed',
        permissions: 'Passed',
        checkedAt: nowIso,
        message: params.tlsVerify
          ? 'Simulated validation passed: TLS, scoped ServiceAccount auth, and namespace RBAC verified.'
          : 'Simulated validation passed with TLS verification disabled (not recommended for production).',
      },
      simulated: true,
    };
  },

  computeSyncResult(app: GitOpsApplication): {
    updatedApp: GitOpsApplication;
    deploymentRecord: Omit<GitOpsDeploymentRecord, 'environmentName' | 'clusterName'>;
  } {
    const nowIso = new Date().toISOString();
    const nextRev = Math.random().toString(16).slice(2, 9);
    const updatedResources = app.resources.map((r) => ({
      ...r,
      syncStatus: 'Synced' as const,
      healthStatus: 'Healthy' as const,
      liveManifest: r.desiredManifest,
      summary: r.summary.replace('CrashLoopBackOff (Restarts: 6)', 'Running · Ready 1/1'),
      podPhase: r.kind === 'Pod' ? 'Running' : r.podPhase,
    }));

    const syncEvent = {
      id: `evt-sync-${Date.now().toString(36)}`,
      type: 'Normal' as const,
      reason: 'SyncSucceeded',
      objectKind: 'Application',
      objectName: app.name,
      message: `Simulated Argo CD sync completed for revision ${nextRev} (control-plane adapter).`,
      count: 1,
      firstSeen: nowIso,
      lastSeen: nowIso,
    };

    const updatedApp: GitOpsApplication = {
      ...app,
      healthStatus: 'Healthy',
      syncStatus: 'Synced',
      currentRevision: nextRev,
      lastSyncedAt: nowIso,
      lastRefreshedAt: nowIso,
      updatedAt: nowIso,
      resources: updatedResources,
      events: [syncEvent, ...app.events].slice(0, 20),
      history: [
        {
          id: `hist-${Date.now().toString(36)}`,
          revision: `${nextRev}9a4b1`,
          shortRevision: nextRev,
          author: 'Elena Rostova',
          message: `Synced ${app.name} via Centralized Argo CD`,
          deployedAt: nowIso,
          status: 'Succeeded',
          triggeredBy: 'Manual Sync',
        },
        ...app.history,
      ],
    };

    return {
      updatedApp,
      deploymentRecord: {
        id: `dep-${Date.now().toString(36)}`,
        applicationId: app.id,
        applicationName: app.name,
        projectId: app.projectId,
        environmentId: app.environmentId,
        clusterId: app.clusterId,
        namespace: app.namespace,
        revision: nextRev,
        triggerSource: 'Manual Sync',
        actor: 'Elena Rostova',
        status: 'Succeeded',
        message: 'Simulated Argo CD reconciliation completed cleanly (mock adapter).',
        startedAt: nowIso,
        finishedAt: nowIso,
        durationMs: 24000,
      },
    };
  },
};
