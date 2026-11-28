import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  FolderGit2,
  GitBranch,
  KeyRound,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  ApplicationType,
  BranchBuildConfig,
  Connector,
  DiscoveredBranch,
  InfraProvider,
  MultibranchPipelineConfig,
  SecretItem,
  StageTemplate,
} from '../types/cicd';
import { useApp } from '../context/AppContext';
import { createId, slugifyIdentifier } from '../utils/formatters';
import { createDefaultInfrastructureStages } from '../data/stepCatalog';
import {
  createBranchBuildConfigFromDiscovered,
  filterBranchesByPatterns,
  getBuildFileForTool,
  scanRepositoryBranches,
} from '../services/jenkinsMultibranchService';

interface MultibranchWizardProps {
  onBackToModeSelect: () => void;
  onCancel: () => void;
  onOpenStudio: (overrideMbConfig?: MultibranchPipelineConfig) => void;
  name: string;
  setName: (v: string) => void;
  identifier: string;
  setIdentifier: (v: string) => void;
  setIdentifierTouched: (v: boolean) => void;
  description: string;
  setDescription: (v: string) => void;
  applicationType: ApplicationType;
  setApplicationType: (v: ApplicationType) => void;
  mbConfig: MultibranchPipelineConfig;
  setMbConfig: React.Dispatch<React.SetStateAction<MultibranchPipelineConfig>>;
  connectors: Connector[];
  stageTemplates?: StageTemplate[];
  error: string;
  setError: (v: string) => void;
}

export const MultibranchWizardFlow: React.FC<MultibranchWizardProps> = ({
  onBackToModeSelect,
  onCancel,
  onOpenStudio,
  name,
  setName,
  identifier,
  setIdentifier,
  setIdentifierTouched,
  description,
  setDescription,
  applicationType,
  setApplicationType,
  mbConfig,
  setMbConfig,
  connectors,
  stageTemplates = [],
  error,
  setError,
}) => {
  const { upsertConnector, upsertSecret } = useApp();
  const [scanning, setScanning] = useState(false);
  const [futurePatternInput, setFuturePatternInput] = useState('');
  const [prepopulateInfraStages, setPrepopulateInfraStages] = useState(false);
  const [awsCredSource, setAwsCredSource] = useState<
    'access_key' | 'existing_connector' | 'iam_role'
  >('access_key');
  const [awsAccessKeyId, setAwsAccessKeyId] = useState('');
  const [awsSecretAccessKey, setAwsSecretAccessKey] = useState('');
  const [showAwsSecretKey, setShowAwsSecretKey] = useState(false);
  const [awsCredIdTouched, setAwsCredIdTouched] = useState(false);

  const gitConnectors = useMemo(
    () => connectors.filter((c) => ['GitHub', 'GitLab', 'Bitbucket'].includes(c.type)),
    [connectors]
  );

  const awsConnectors = useMemo(
    () => connectors.filter((c) => c.type === 'AWS'),
    [connectors]
  );

  const activeInfraProvider: InfraProvider = mbConfig.infraProvider || 'Terraform';
  const activeAwsDefaults = mbConfig.infraAwsDefaults || {
    awsAuthMode: 'jenkins_aws_credentials',
    awsConnectorRef: awsConnectors[0]?.identifier || 'aws_prod_iam',
    awsCredentialsId: awsConnectors[0]?.config?.jenkinsCredentialsId || 'aws-prod-credentials',
    awsRegion: awsConnectors[0]?.config?.region || 'us-east-1',
    workingDirectory: 'terraform/prod',
    varFileMode: 'if-available',
    varFile: 'terraform.tfvars',
  };

  const syncBranchConfigs = (
    discovered: DiscoveredBranch[],
    selected: string[],
    defaultJfPath: string,
    existing: Record<string, BranchBuildConfig>,
    overrideInfraProvider?: InfraProvider,
    overridePrepopulate?: boolean
  ): Record<string, BranchBuildConfig> => {
    const providerToUse = overrideInfraProvider || activeInfraProvider;
    const shouldPrepopulate =
      overridePrepopulate !== undefined ? overridePrepopulate : prepopulateInfraStages;
    const next: Record<string, BranchBuildConfig> = {};
    for (const branchName of selected) {
      if (existing[branchName]) {
        next[branchName] = existing[branchName];
      } else {
        const disc = discovered.find((d) => d.name === branchName) || {
          name: branchName,
          lastCommit: 'a1b2c3d4',
          lastAuthor: 'Elena Rostova',
          updatedAt: new Date().toISOString(),
          jenkinsfilePath: defaultJfPath || 'Jenkinsfile',
          detectedLanguage: 'Java' as const,
          detectedBuildTool: 'Maven' as const,
        };
        const cfg = createBranchBuildConfigFromDiscovered(
          disc,
          defaultJfPath,
          name || 'service-app',
          mbConfig.globalSecurity,
          mbConfig.containerization,
          {
            applicationType,
            infraProvider: providerToUse,
            awsDefaults: activeAwsDefaults,
          }
        );
        if (applicationType === 'Infrastructure' && shouldPrepopulate) {
          cfg.stages = createDefaultInfrastructureStages(
            providerToUse,
            mbConfig.repoUrl,
            branchName,
            activeAwsDefaults
          );
        }
        next[branchName] = cfg;
      }
    }
    return next;
  };

  const updateInfraAwsDefaults = (patch: Partial<typeof activeAwsDefaults>) => {
    setMbConfig((prev) => {
      const nextAws = {
        ...activeAwsDefaults,
        ...(prev.infraAwsDefaults || {}),
        ...patch,
      };
      const prov = prev.infraProvider || 'Terraform';
      const updatedBranches: Record<string, BranchBuildConfig> = {};
      Object.entries(prev.branchConfigs).forEach(([bName, bCfg]) => {
        updatedBranches[bName] = {
          ...bCfg,
          infraProvider: prov,
          awsAuthMode: nextAws.awsAuthMode,
          awsConnectorRef: nextAws.awsConnectorRef,
          awsCredentialsId: nextAws.awsCredentialsId,
          awsRegion: nextAws.awsRegion,
          workingDirectory: nextAws.workingDirectory || bCfg.workingDirectory,
          varFileMode: nextAws.varFileMode || bCfg.varFileMode,
          varFile: nextAws.varFile !== undefined ? nextAws.varFile : bCfg.varFile,
          stages:
            bCfg.stages.length > 0
              ? createDefaultInfrastructureStages(prov, prev.repoUrl, bName, nextAws)
              : bCfg.stages,
        };
      });
      return {
        ...prev,
        infraAwsDefaults: nextAws,
        branchConfigs: updatedBranches,
      };
    });
  };

  const handleScanRepository = () => {
    if (!mbConfig.repoUrl.trim()) {
      setError('Enter a Repository URL before scanning.');
      return;
    }
    setError('');
    setScanning(true);
    window.setTimeout(() => {
      const discovered = scanRepositoryBranches(
        mbConfig.provider,
        mbConfig.repoUrl,
        mbConfig.defaultJenkinsfilePath,
        {
          applicationType,
          infraProvider: activeInfraProvider,
          workingDirectory: activeAwsDefaults.workingDirectory,
          varFile: activeAwsDefaults.varFile,
        }
      );
      const filtered = filterBranchesByPatterns(
        discovered,
        mbConfig.includePattern,
        mbConfig.excludePattern
      );
      const selectedNames = filtered.map((b) => b.name);
      setMbConfig((prev) => ({
        ...prev,
        lastScannedAt: new Date().toISOString(),
        discoveredBranches: discovered,
        selectedBranches: selectedNames,
        branchConfigs: syncBranchConfigs(
          discovered,
          selectedNames,
          prev.defaultJenkinsfilePath,
          applicationType === 'Infrastructure' ? {} : prev.branchConfigs
        ),
      }));
      setScanning(false);
    }, 280);
  };

  const toggleBranchSelection = (branchName: string) => {
    setMbConfig((prev) => {
      const exists = prev.selectedBranches.includes(branchName);
      const nextSelected = exists
        ? prev.selectedBranches.filter((b) => b !== branchName)
        : [...prev.selectedBranches, branchName];
      return {
        ...prev,
        selectedBranches: nextSelected,
        branchConfigs: syncBranchConfigs(
          prev.discoveredBranches,
          nextSelected,
          prev.defaultJenkinsfilePath,
          prev.branchConfigs
        ),
      };
    });
  };

  const handleSelectAll = () => {
    const filtered = filterBranchesByPatterns(
      mbConfig.discoveredBranches,
      mbConfig.includePattern,
      mbConfig.excludePattern
    ).map((b) => b.name);
    setMbConfig((prev) => ({
      ...prev,
      selectedBranches: filtered,
      branchConfigs: syncBranchConfigs(
        prev.discoveredBranches,
        filtered,
        prev.defaultJenkinsfilePath,
        prev.branchConfigs
      ),
    }));
  };

  const handleDeselectAll = () => {
    setMbConfig((prev) => ({
      ...prev,
      selectedBranches: [],
      branchConfigs: {},
    }));
  };

  const handleApplyPatterns = (includePattern: string, excludePattern: string) => {
    setMbConfig((prev) => {
      const matching = filterBranchesByPatterns(
        prev.discoveredBranches,
        includePattern,
        excludePattern
      ).map((b) => b.name);
      const nextSelected = prev.discoveredBranches.length > 0 ? matching : prev.selectedBranches;
      return {
        ...prev,
        includePattern,
        excludePattern,
        selectedBranches: nextSelected,
        branchConfigs: syncBranchConfigs(
          prev.discoveredBranches,
          nextSelected,
          prev.defaultJenkinsfilePath,
          prev.branchConfigs
        ),
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Pipeline Name is required.');
      return;
    }
    if (!identifier.trim()) {
      setError('Pipeline Identifier is required.');
      return;
    }
    if (!mbConfig.repoUrl.trim()) {
      setError('Repository URL is required.');
      return;
    }
    if (mbConfig.discoveredBranches.length === 0) {
      setError('Click "Scan Repository" to discover and select branches.');
      return;
    }
    if (mbConfig.selectedBranches.length === 0) {
      setError('Select at least one branch.');
      return;
    }

    if (applicationType === 'Infrastructure') {
      const effectiveCredId =
        awsCredSource === 'access_key' && !awsCredIdTouched && name.trim()
          ? `${slugifyIdentifier(name).replace(/_/g, '-')}-aws-creds`
          : (activeAwsDefaults.awsCredentialsId || '').trim() || 'aws-prod-credentials';
      const effectiveRegion = (activeAwsDefaults.awsRegion || '').trim() || 'us-east-1';
      let effectiveConnectorRef = activeAwsDefaults.awsConnectorRef || '';

      if (awsCredSource === 'access_key') {
        if (!awsAccessKeyId.trim() || !awsSecretAccessKey.trim()) {
          setError(
            'Enter your AWS Access Key ID and AWS Secret Access Key (or switch to Existing AWS Connector / IAM Role).'
          );
          return;
        }
        const nowIso = new Date().toISOString();
        const secretIdentifier = `${slugifyIdentifier(effectiveCredId)}_aws_secret`;
        const connIdentifier = slugifyIdentifier(`${name.trim()}_aws`);
        const accessTail = awsAccessKeyId.trim().slice(-4);
        const secretItem: SecretItem = {
          id: createId('sec'),
          name: `${name.trim()} AWS Credentials`,
          identifier: secretIdentifier,
          type: 'Text',
          description: `Encrypted AWS IAM Access Key & Secret bound to Jenkins credential "${effectiveCredId}" (${effectiveRegion}).`,
          scope: 'Project',
          maskedPreview: `AKIA••••••••${accessTail} / ••••••••••••••••`,
          referencedByCount: 1,
          allowedPipelines: [name.trim()],
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: 'Elena Rostova',
        };
        upsertSecret(secretItem);

        const awsConn: Connector = {
          id: createId('conn'),
          name: `${name.trim()} AWS`,
          identifier: connIdentifier,
          type: 'AWS',
          description: `AWS Access Key credential bound in Jenkins as "${effectiveCredId}" (${effectiveRegion}).`,
          status: 'Connected',
          lastTestedAt: nowIso,
          config: {
            authMethod: 'AccessKey',
            region: effectiveRegion,
            jenkinsCredentialsId: effectiveCredId,
            accessKeyRef: `<+secrets.getValue("${secretIdentifier}_access_key")>`,
            secretKeyRef: `<+secrets.getValue("${secretIdentifier}")>`,
          },
          createdAt: nowIso,
        };
        upsertConnector(awsConn);
        effectiveConnectorRef = awsConn.identifier;
      }

      const nextAws = {
        ...activeAwsDefaults,
        awsAuthMode:
          awsCredSource === 'iam_role'
            ? ('iam_instance_role' as const)
            : ('jenkins_aws_credentials' as const),
        awsConnectorRef: effectiveConnectorRef,
        awsCredentialsId: effectiveCredId,
        awsRegion: effectiveRegion,
      };
      const syncedBranchConfigs: Record<string, BranchBuildConfig> = {};
      Object.entries(mbConfig.branchConfigs).forEach(([bName, bCfg]) => {
        syncedBranchConfigs[bName] = {
          ...bCfg,
          infraProvider: activeInfraProvider,
          awsAuthMode: nextAws.awsAuthMode,
          awsConnectorRef: nextAws.awsConnectorRef,
          awsCredentialsId: nextAws.awsCredentialsId,
          awsRegion: nextAws.awsRegion,
        };
      });
      const nextMbConfig: MultibranchPipelineConfig = {
        ...mbConfig,
        infraProvider: activeInfraProvider,
        infraAwsDefaults: nextAws,
        branchConfigs: syncedBranchConfigs,
      };
      setMbConfig(nextMbConfig);
      onOpenStudio(nextMbConfig);
      return;
    }

    onOpenStudio();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-4xl rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#38C6F4]" />
            <h2 className="text-base font-semibold text-white">
              Configure Multibranch Repository & Branches
            </h2>
          </div>
          <p className="text-xs text-[#8C96AA] mt-0.5">
            Scan repository branches with automatic build detection, then manage each branch pipeline independently with Stage Templates.
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1E2434] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-6 overflow-y-auto space-y-5 flex-1">
        {error && (
          <div className="px-3.5 py-2.5 rounded-md bg-rose-950/40 border border-rose-800/50 text-xs text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
              Pipeline Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., core-orders-multibranch"
              className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
              Pipeline Identifier <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              value={identifier}
              onChange={(e) => {
                setIdentifierTouched(true);
                setIdentifier(e.target.value);
              }}
              placeholder="core_orders_multibranch"
              className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
              Workload Type
            </label>
            <select
              value={applicationType}
              onChange={(e) => {
                const nextType = e.target.value as ApplicationType;
                setApplicationType(nextType);
                if (mbConfig.discoveredBranches.length > 0 && mbConfig.repoUrl.trim()) {
                  const reDiscovered = scanRepositoryBranches(
                    mbConfig.provider,
                    mbConfig.repoUrl,
                    mbConfig.defaultJenkinsfilePath,
                    {
                      applicationType: nextType,
                      infraProvider: activeInfraProvider,
                      workingDirectory: activeAwsDefaults.workingDirectory,
                      varFile: activeAwsDefaults.varFile,
                    }
                  );
                  const filtered = filterBranchesByPatterns(
                    reDiscovered,
                    mbConfig.includePattern,
                    mbConfig.excludePattern
                  );
                  const selectedNames = filtered.map((b) => b.name);
                  const nextConfigs: Record<string, BranchBuildConfig> = {};
                  for (const bName of selectedNames) {
                    const disc =
                      reDiscovered.find((d) => d.name === bName) || reDiscovered[0];
                    const cfg = createBranchBuildConfigFromDiscovered(
                      disc,
                      mbConfig.defaultJenkinsfilePath,
                      name || 'service-app',
                      mbConfig.globalSecurity,
                      mbConfig.containerization,
                      {
                        applicationType: nextType,
                        infraProvider: activeInfraProvider,
                        awsDefaults: activeAwsDefaults,
                      }
                    );
                    if (nextType === 'Infrastructure' && prepopulateInfraStages) {
                      cfg.stages = createDefaultInfrastructureStages(
                        activeInfraProvider,
                        mbConfig.repoUrl,
                        bName,
                        activeAwsDefaults
                      );
                    }
                    nextConfigs[bName] = cfg;
                  }
                  setMbConfig((prev) => ({
                    ...prev,
                    discoveredBranches: reDiscovered,
                    selectedBranches: selectedNames,
                    branchConfigs: nextConfigs,
                  }));
                }
              }}
              className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
            >
              <option value="WebApplication">Web Application</option>
              <option value="LLMApplication">LLM Application</option>
              <option value="MLApplication">ML Application</option>
              <option value="Infrastructure">Infrastructure</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#C8D0E0] mb-1">Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description of this multibranch pipeline..."
            className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
          />
        </div>

        {applicationType === 'Infrastructure' && (
          <div className="rounded-lg border border-emerald-800/40 bg-[#0D1419] p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">
                Infrastructure IaC Engine
              </span>
              <span className="text-[11px] text-[#8C96AA]">
                Scopes Pipeline Studio stage options &amp; inline commands
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(['Terraform', 'CloudFormation'] as InfraProvider[]).map((prov) => (
                <button
                  key={prov}
                  type="button"
                  onClick={() => {
                    setMbConfig((prev) => {
                      const nextWorkDir =
                        prov === 'CloudFormation' ? 'infra/prod' : 'terraform/prod';
                      const nextAws = {
                        ...activeAwsDefaults,
                        ...(prev.infraAwsDefaults || {}),
                        workingDirectory:
                          prev.infraAwsDefaults?.workingDirectory === 'terraform/prod' ||
                          prev.infraAwsDefaults?.workingDirectory === 'infra/prod' ||
                          !prev.infraAwsDefaults?.workingDirectory
                            ? nextWorkDir
                            : prev.infraAwsDefaults.workingDirectory,
                      };
                      const nextDiscovered =
                        prev.discoveredBranches.length > 0 && prev.repoUrl.trim()
                          ? scanRepositoryBranches(
                              prev.provider,
                              prev.repoUrl,
                              prev.defaultJenkinsfilePath,
                              {
                                applicationType: 'Infrastructure',
                                infraProvider: prov,
                                workingDirectory: nextAws.workingDirectory,
                                varFile: nextAws.varFile,
                              }
                            )
                          : prev.discoveredBranches;
                      const updatedBranches: Record<string, BranchBuildConfig> = {};
                      Object.entries(prev.branchConfigs).forEach(([bName, bCfg]) => {
                        updatedBranches[bName] = {
                          ...bCfg,
                          infraProvider: prov,
                          stages:
                            bCfg.stages.length > 0
                              ? createDefaultInfrastructureStages(
                                  prov,
                                  prev.repoUrl,
                                  bName,
                                  nextAws
                                )
                              : bCfg.stages,
                        };
                      });
                      return {
                        ...prev,
                        infraProvider: prov,
                        infraAwsDefaults: nextAws,
                        discoveredBranches: nextDiscovered,
                        branchConfigs: updatedBranches,
                      };
                    });
                  }}
                  className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                    activeInfraProvider === prov
                      ? 'border-[#00ADE4] bg-[#00ADE4]/12'
                      : 'border-[#252C3D] bg-[#0B0E15] hover:border-[#343E57]'
                  }`}
                >
                  <div className="text-xs font-semibold text-white">
                    {prov === 'Terraform' ? 'Terraform (HCL)' : 'AWS CloudFormation'}
                  </div>
                  <div className="text-[11px] text-[#8C96AA] mt-0.5">
                    {prov === 'Terraform'
                      ? 'Checkout → Format → Validate → IaC Security → Plan → Approval → Apply'
                      : 'Checkout → Validate → Package → IaC Security → Change Set → Approval → Deploy'}
                  </div>
                </button>
              ))}
            </div>

            <div className="pt-2 border-t border-[#1C2832] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-xs font-semibold text-amber-400">
                    AWS Account Credentials &amp; Region
                  </span>
                </div>
                <span className="text-[11px] text-[#8C96AA]">
                  Bound via Jenkins AWS Credentials in generated Jenkinsfiles
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAwsCredSource('access_key');
                    updateInfraAwsDefaults({ awsAuthMode: 'jenkins_aws_credentials' });
                  }}
                  className={`px-3 py-2 rounded-md border text-left text-[11px] font-semibold transition-colors cursor-pointer ${
                    awsCredSource === 'access_key'
                      ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                      : 'border-[#252C3D] bg-[#0B0E15] text-[#9BA5BA] hover:text-white'
                  }`}
                >
                  AWS Access Key &amp; Secret
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAwsCredSource('existing_connector');
                    updateInfraAwsDefaults({ awsAuthMode: 'jenkins_aws_credentials' });
                  }}
                  className={`px-3 py-2 rounded-md border text-left text-[11px] font-semibold transition-colors cursor-pointer ${
                    awsCredSource === 'existing_connector'
                      ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                      : 'border-[#252C3D] bg-[#0B0E15] text-[#9BA5BA] hover:text-white'
                  }`}
                >
                  Existing AWS Connector / ID
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAwsCredSource('iam_role');
                    updateInfraAwsDefaults({ awsAuthMode: 'iam_instance_role' });
                  }}
                  className={`px-3 py-2 rounded-md border text-left text-[11px] font-semibold transition-colors cursor-pointer ${
                    awsCredSource === 'iam_role'
                      ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                      : 'border-[#252C3D] bg-[#0B0E15] text-[#9BA5BA] hover:text-white'
                  }`}
                >
                  Jenkins IAM Role / OIDC
                </button>
              </div>

              {awsCredSource === 'access_key' && (
                <div className="space-y-3 p-3.5 rounded-lg border border-amber-700/35 bg-[#0A0F14]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#C8D0E0] mb-1">
                        AWS Access Key ID <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={awsAccessKeyId}
                        onChange={(e) => setAwsAccessKeyId(e.target.value)}
                        placeholder="AKIAIOSFODNN7EXAMPLE"
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#C8D0E0] mb-1">
                        AWS Secret Access Key <span className="text-rose-400">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showAwsSecretKey ? 'text' : 'password'}
                          value={awsSecretAccessKey}
                          onChange={(e) => setAwsSecretAccessKey(e.target.value)}
                          placeholder="wJalrXUtnFEMI/K7MDENG/bPxRfiCY..."
                          className="w-full pl-3 pr-9 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAwsSecretKey((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7B859C] hover:text-white cursor-pointer"
                          aria-label={showAwsSecretKey ? 'Hide secret key' : 'Show secret key'}
                        >
                          {showAwsSecretKey ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#C8D0E0] mb-1">
                        Jenkins AWS Credentials ID <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={
                          awsCredIdTouched
                            ? activeAwsDefaults.awsCredentialsId || ''
                            : name.trim()
                            ? `${slugifyIdentifier(name).replace(/_/g, '-')}-aws-creds`
                            : activeAwsDefaults.awsCredentialsId || 'aws-prod-credentials'
                        }
                        onChange={(e) => {
                          setAwsCredIdTouched(true);
                          updateInfraAwsDefaults({ awsCredentialsId: e.target.value });
                        }}
                        placeholder="aws-prod-credentials"
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#C8D0E0] mb-1">AWS Region</label>
                      <input
                        type="text"
                        value={activeAwsDefaults.awsRegion || 'us-east-1'}
                        onChange={(e) => updateInfraAwsDefaults({ awsRegion: e.target.value })}
                        placeholder="us-east-1"
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {awsCredSource === 'existing_connector' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-[#C8D0E0] mb-1">AWS Connector</label>
                    <select
                      value={activeAwsDefaults.awsConnectorRef || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        const found = awsConnectors.find((c) => c.identifier === val);
                        setAwsCredIdTouched(true);
                        updateInfraAwsDefaults({
                          awsConnectorRef: val,
                          ...(found?.config?.region ? { awsRegion: found.config.region } : {}),
                          ...(val
                            ? { awsCredentialsId: found?.config?.jenkinsCredentialsId || val }
                            : {}),
                        });
                      }}
                      className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                    >
                      <option value="">Custom Jenkins Credential ID</option>
                      {awsConnectors.map((c) => (
                        <option key={c.id} value={c.identifier}>
                          {c.name} ({c.config?.region || 'us-east-1'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#C8D0E0] mb-1">
                      Jenkins AWS Credentials ID
                    </label>
                    <input
                      type="text"
                      value={activeAwsDefaults.awsCredentialsId || ''}
                      onChange={(e) => {
                        setAwsCredIdTouched(true);
                        updateInfraAwsDefaults({ awsCredentialsId: e.target.value });
                      }}
                      placeholder="aws-prod-credentials"
                      className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#C8D0E0] mb-1">AWS Region</label>
                    <input
                      type="text"
                      value={activeAwsDefaults.awsRegion || 'us-east-1'}
                      onChange={(e) => updateInfraAwsDefaults({ awsRegion: e.target.value })}
                      className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                    />
                  </div>
                </div>
              )}

              {awsCredSource === 'iam_role' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-xs text-[#C8D0E0] mb-1">AWS Region</label>
                    <input
                      type="text"
                      value={activeAwsDefaults.awsRegion || 'us-east-1'}
                      onChange={(e) => updateInfraAwsDefaults({ awsRegion: e.target.value })}
                      className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                    />
                  </div>
                  <div className="text-[11px] text-[#8C96AA] py-2">
                    Uses the Jenkins agent EC2 Instance Profile or EKS IRSA OIDC IAM Role.
                  </div>
                </div>
              )}

              <div className="px-3 py-2 rounded bg-[#090D12] border border-[#1E2733] text-[11px] font-mono text-[#9BA5BA]">
                {awsCredSource !== 'iam_role'
                  ? `Jenkins binding: AmazonWebServicesCredentialsBinding(credentialsId: "${
                      awsCredSource === 'access_key' && !awsCredIdTouched && name.trim()
                        ? `${slugifyIdentifier(name).replace(/_/g, '-')}-aws-creds`
                        : activeAwsDefaults.awsCredentialsId || 'aws-prod-credentials'
                    }") · AWS_DEFAULT_REGION="${activeAwsDefaults.awsRegion || 'us-east-1'}"`
                  : `Jenkins binding: Agent IAM Instance Role / OIDC · AWS_DEFAULT_REGION="${activeAwsDefaults.awsRegion || 'us-east-1'}"`}
              </div>
            </div>

            {activeInfraProvider === 'Terraform' && (
              <div className="pt-2 border-t border-[#1C2832] grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-[#C8D0E0] mb-1">
                    Terraform Directory
                  </label>
                  <input
                    type="text"
                    value={activeAwsDefaults.workingDirectory || 'terraform/prod'}
                    onChange={(e) =>
                      updateInfraAwsDefaults({ workingDirectory: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#C8D0E0] mb-1">.tfvars Handling</label>
                  <select
                    value={activeAwsDefaults.varFileMode || 'if-available'}
                    onChange={(e) =>
                      updateInfraAwsDefaults({
                        varFileMode: e.target.value as 'none' | 'always' | 'if-available',
                      })
                    }
                    className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                  >
                    <option value="if-available">Use .tfvars if file exists</option>
                    <option value="always">Always pass -var-file</option>
                    <option value="none">No .tfvars file</option>
                  </select>
                </div>
                {(activeAwsDefaults.varFileMode || 'if-available') !== 'none' && (
                  <div>
                    <label className="block text-xs text-[#C8D0E0] mb-1">.tfvars File Name</label>
                    <input
                      type="text"
                      value={activeAwsDefaults.varFile ?? 'terraform.tfvars'}
                      onChange={(e) => updateInfraAwsDefaults({ varFile: e.target.value })}
                      className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                    />
                  </div>
                )}
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-[#C8D0E0] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={prepopulateInfraStages}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setPrepopulateInfraStages(checked);
                  setMbConfig((prev) => {
                    const prov = prev.infraProvider || 'Terraform';
                    const updated: Record<string, BranchBuildConfig> = {};
                    Object.entries(prev.branchConfigs).forEach(([bName, bCfg]) => {
                      updated[bName] = {
                        ...bCfg,
                        stages: checked
                          ? createDefaultInfrastructureStages(
                              prov,
                              prev.repoUrl,
                              bName,
                              activeAwsDefaults
                            )
                          : [],
                      };
                    });
                    return { ...prev, branchConfigs: updated };
                  });
                }}
                className="rounded border-[#343E57] bg-[#0B0D12] text-[#0278D5]"
              />
              <span>
                Pre-populate all default {activeInfraProvider} stages on scanned branches (leave unchecked to start empty and add stage by stage yourself, same as Web)
              </span>
            </label>
          </div>
        )}

        {/* Repository Configuration */}
        <div className="rounded-lg border border-[#232836] bg-[#0E121B] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <FolderGit2 className="w-4 h-4 text-[#38C6F4]" />
              <span>Repository Configuration</span>
            </div>
            <span className="text-[11px] text-[#7B859C]">
              Jenkinsfiles will be generated and pushed to selected branches on Save
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#C8D0E0] mb-1">Git Provider</label>
              <select
                value={mbConfig.provider}
                onChange={(e) =>
                  setMbConfig((prev) => ({
                    ...prev,
                    provider: e.target.value as 'GitHub' | 'GitLab' | 'Bitbucket',
                  }))
                }
                className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
              >
                <option value="GitHub">GitHub</option>
                <option value="GitLab">GitLab</option>
                <option value="Bitbucket">Bitbucket</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#C8D0E0] mb-1">
                Git Credentials / Connector
              </label>
              <select
                value={mbConfig.connectorId}
                onChange={(e) => {
                  const conn = gitConnectors.find((c) => c.id === e.target.value);
                  setMbConfig((prev) => ({
                    ...prev,
                    connectorId: e.target.value,
                    credentialsRef: conn
                      ? `<+secrets.getValue("${conn.identifier}_token")>`
                      : prev.credentialsRef,
                  }));
                }}
                className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
              >
                {gitConnectors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.type})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div className="md:col-span-2">
              <label className="block text-xs text-[#C8D0E0] mb-1">
                Repository URL <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                value={mbConfig.repoUrl}
                onChange={(e) =>
                  setMbConfig((prev) => ({ ...prev, repoUrl: e.target.value }))
                }
                placeholder="https://github.com/acme-cloud/payment-service.git"
                className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-xs text-[#C8D0E0] mb-1">
                Jenkinsfile Path
              </label>
              <input
                type="text"
                value={mbConfig.defaultJenkinsfilePath}
                onChange={(e) =>
                  setMbConfig((prev) => ({
                    ...prev,
                    defaultJenkinsfilePath: e.target.value,
                  }))
                }
                placeholder="Jenkinsfile"
                className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-[11px] text-[#8C96AA] font-mono">
              Credential Ref: <span className="text-[#C8D0E0]">{mbConfig.credentialsRef}</span>
            </div>
            <button
              type="button"
              onClick={handleScanRepository}
              disabled={scanning}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] disabled:opacity-60 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
              <span>{scanning ? 'Scanning Repository...' : 'Scan Repository'}</span>
            </button>
          </div>
        </div>

        {/* Discovered Branches & Future Branch Auto-Onboarding */}
        {mbConfig.discoveredBranches.length > 0 && (
          <div className="rounded-lg border border-[#232836] bg-[#0E121B] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-semibold text-white">
                  Discovered Branches ({mbConfig.selectedBranches.length} / {mbConfig.discoveredBranches.length} selected)
                </h4>
                <p className="text-[11px] text-[#8C96AA] mt-0.5">
                  Select branches to include. Branch-specific build & artifact settings can be customized per branch in Pipeline Studio.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="px-2.5 py-1 rounded border border-[#2B3347] bg-[#161B26] hover:bg-[#1E2534] text-[11px] text-[#D5DAE6] cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={handleDeselectAll}
                  className="px-2.5 py-1 rounded border border-[#2B3347] bg-[#161B26] hover:bg-[#1E2534] text-[11px] text-[#D5DAE6] cursor-pointer"
                >
                  Deselect All
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-[#9BA5BA] mb-1">
                  Include Pattern (comma or space separated globs)
                </label>
                <input
                  type="text"
                  value={mbConfig.includePattern}
                  onChange={(e) =>
                    handleApplyPatterns(e.target.value, mbConfig.excludePattern)
                  }
                  placeholder="*, main, develop, feature/*, release/*"
                  className="w-full px-3 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#9BA5BA] mb-1">
                  Exclude Pattern
                </label>
                <input
                  type="text"
                  value={mbConfig.excludePattern}
                  onChange={(e) =>
                    handleApplyPatterns(mbConfig.includePattern, e.target.value)
                  }
                  placeholder="e.g., archive/*, wip/*"
                  className="w-full px-3 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                />
              </div>
            </div>

            <div className="divide-y divide-[#1D2332] rounded-md border border-[#222838] bg-[#0B0E15]">
              {mbConfig.discoveredBranches.map((b) => {
                const checked = mbConfig.selectedBranches.includes(b.name);
                return (
                  <label
                    key={b.name}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[#131823] cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBranchSelection(b.name)}
                        className="rounded border-[#343E57] bg-[#0B0D12] text-[#0278D5]"
                      />
                      <div>
                        <div className="text-xs font-mono font-semibold text-white">
                          {b.name}
                        </div>
                        <div className="text-[11px] text-[#7B859C] font-mono">
                          {b.lastCommit.slice(0, 8)} · {b.lastAuthor}
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] font-mono text-[#8C96AA] flex items-center gap-2">
                      {applicationType === 'Infrastructure' ? (
                        <>
                          <span className="px-1.5 py-0.5 rounded bg-[#141A27] border border-[#252E44] text-[#C8D0E0]">
                            {b.detectedIacFiles ||
                              b.detectedBuildFile ||
                              (activeInfraProvider === 'CloudFormation'
                                ? 'template.yaml'
                                : 'main.tf')}
                          </span>
                          <span className="text-emerald-400">
                            {b.detectedInfraProvider || activeInfraProvider}
                            {b.detectedRuntime ? ` · ${b.detectedRuntime}` : ''}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="px-1.5 py-0.5 rounded bg-[#141A27] border border-[#252E44] text-[#C8D0E0]">
                            {b.detectedBuildFile ||
                              getBuildFileForTool(b.detectedLanguage, b.detectedBuildTool)}
                          </span>
                          <span>
                            {b.detectedLanguage} / {b.detectedBuildTool}
                            {b.detectedRuntime
                              ? ` / ${
                                  b.detectedLanguage === 'Java'
                                    ? `JDK ${b.detectedRuntime}`
                                    : `${b.detectedLanguage} ${b.detectedRuntime}`
                                }`
                              : ''}
                          </span>
                        </>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>

            {/* Future Branch Discovery */}
            <div className="pt-2 border-t border-[#1E2332] space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mbConfig.futureBranchDiscovery}
                  onChange={(e) =>
                    setMbConfig((prev) => ({
                      ...prev,
                      futureBranchDiscovery: e.target.checked,
                    }))
                  }
                  className="mt-0.5 rounded border-[#343E57] bg-[#0B0D12] text-[#0278D5]"
                />
                <div>
                  <div className="text-xs font-semibold text-white">
                    Automatically onboard future matching branches
                  </div>
                  <p className="text-[11px] text-[#8C96AA] mt-0.5">
                    When a new matching branch is created, the platform generates its Jenkinsfile, commits & pushes it, then triggers Jenkins branch indexing.
                  </p>
                </div>
              </label>

              {mbConfig.futureBranchDiscovery && (
                <div className="pl-7 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {mbConfig.futureBranchPatterns.map((pat) => (
                      <span
                        key={pat}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#161D2B] border border-[#28344B] text-xs font-mono text-[#38C6F4]"
                      >
                        <span>{pat}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setMbConfig((prev) => ({
                              ...prev,
                              futureBranchPatterns: prev.futureBranchPatterns.filter(
                                (p) => p !== pat
                              ),
                            }))
                          }
                          className="text-[#7B859C] hover:text-rose-400 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={futurePatternInput}
                      onChange={(e) => setFuturePatternInput(e.target.value)}
                      placeholder="Add pattern (e.g. feature/*, release/*, hotfix/*)"
                      className="flex-1 max-w-xs px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = futurePatternInput.trim();
                        if (!val) return;
                        if (!mbConfig.futureBranchPatterns.includes(val)) {
                          setMbConfig((prev) => ({
                            ...prev,
                            futureBranchPatterns: [...prev.futureBranchPatterns, val],
                          }));
                        }
                        setFuturePatternInput('');
                      }}
                      className="px-3 py-1.5 rounded border border-[#2B3347] bg-[#161B26] hover:bg-[#1E2534] text-xs text-white cursor-pointer"
                    >
                      <span>Add Pattern</span>
                    </button>
                  </div>

                  {stageTemplates.length > 0 && (
                    <div className="pt-2 space-y-1.5">
                      <div className="text-[11px] text-[#9BA5BA]">
                        Optional Default Stage Templates for Future Auto-Onboarded Branches:
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(applicationType === 'Infrastructure'
                          ? stageTemplates.filter(
                              (t) => (t.applicationType || 'WebApplication') === 'Infrastructure'
                            ).length > 0
                            ? stageTemplates.filter(
                                (t) =>
                                  (t.applicationType || 'WebApplication') === 'Infrastructure'
                              )
                            : stageTemplates
                          : stageTemplates
                        ).map((tpl) => {
                          const checked = (mbConfig.defaultTemplateIds || []).includes(tpl.id);
                          return (
                            <label
                              key={tpl.id}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] cursor-pointer transition-colors ${
                                checked
                                  ? 'border-[#00ADE4] bg-[#00ADE4]/15 text-white'
                                  : 'border-[#283044] bg-[#0B0D12] text-[#9BA5BA] hover:text-white'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setMbConfig((prev) => {
                                    const cur = prev.defaultTemplateIds || [];
                                    return {
                                      ...prev,
                                      defaultTemplateIds: cur.includes(tpl.id)
                                        ? cur.filter((id) => id !== tpl.id)
                                        : [...cur, tpl.id],
                                    };
                                  })
                                }
                              />
                              <span>{tpl.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToModeSelect}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Change Pipeline Type</span>
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Pipeline</span>
          </button>
        </div>
      </div>
    </form>
  );
};
