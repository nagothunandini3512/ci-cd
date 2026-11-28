import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Cpu,
  Eye,
  EyeOff,
  FolderGit2,
  GitBranch,
  GitFork,
  Globe,
  KeyRound,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_PIPELINE_SETTINGS } from '../data/mockData';
import { APPLICATION_TYPE_META_LIST } from './workloadMeta';
import {
  ApplicationType,
  Connector,
  InfraProvider,
  MultibranchPipelineConfig,
  Pipeline,
  PipelineMode,
  SecretItem,
} from '../types/cicd';
import { createDefaultInfrastructureStages } from '../data/stepCatalog';
import { createId, slugifyIdentifier } from '../utils/formatters';
import {
  createDefaultContainerization,
  createDefaultGlobalSecurity,
} from '../services/jenkinsMultibranchService';
import { MultibranchWizardFlow } from './MultibranchWizardSteps';

function buildInitialMultibranchConfig(defaultConnectorId: string): MultibranchPipelineConfig {
  return {
    provider: 'GitHub',
    repoUrl: 'https://github.com/acme-cloud/orders-service.git',
    connectorId: defaultConnectorId,
    credentialsRef: '<+secrets.getValue("github_enterprise_pat")>',
    defaultJenkinsfilePath: 'Jenkinsfile',
    discoveredBranches: [],
    selectedBranches: [],
    includePattern: '*',
    excludePattern: '',
    futureBranchDiscovery: true,
    futureBranchPatterns: ['feature/*', 'release/*', 'hotfix/*'],
    globalSecurity: createDefaultGlobalSecurity('orders-service'),
    containerization: createDefaultContainerization('orders-service'),
    sharedStages: [],
    branchConfigs: {},
  };
}

export const CreatePipelineWizard: React.FC = () => {
  const {
    state,
    activeProject,
    isCreateWizardOpen,
    setCreateWizardOpen,
    createPipeline,
    upsertConnector,
    upsertSecret,
  } = useApp();
  const navigate = useNavigate();

  const gitConnectors = state.connectors.filter((c) =>
    ['GitHub', 'GitLab', 'Bitbucket'].includes(c.type)
  );
  const defaultGitConnectorId =
    gitConnectors[0]?.id || state.connectors[0]?.id || 'conn_github_ent';

  const [step, setStep] = useState<'pipelineType' | 'workload' | 'details' | 'multibranch'>(
    'pipelineType'
  );
  const [pipelineMode, setPipelineMode] = useState<PipelineMode>('SingleBranch');
  const [mbConfig, setMbConfig] = useState<MultibranchPipelineConfig>(() =>
    buildInitialMultibranchConfig(defaultGitConnectorId)
  );

  const awsConnectors = state.connectors.filter((c) => c.type === 'AWS');
  const defaultAwsConn = awsConnectors[0];

  const [applicationType, setApplicationType] = useState<ApplicationType>('WebApplication');
  const [infraProvider, setInfraProvider] = useState<InfraProvider>('Terraform');
  const [initInfraStages, setInitInfraStages] = useState(false);
  const [awsCredSource, setAwsCredSource] = useState<
    'access_key' | 'existing_connector' | 'iam_role'
  >('access_key');
  const [awsConnectorRef, setAwsConnectorRef] = useState(defaultAwsConn?.identifier || '');
  const [awsCredentialsId, setAwsCredentialsId] = useState(
    defaultAwsConn?.config?.jenkinsCredentialsId || 'aws-prod-credentials'
  );
  const [awsCredIdTouched, setAwsCredIdTouched] = useState(false);
  const [awsAccessKeyId, setAwsAccessKeyId] = useState('');
  const [awsSecretAccessKey, setAwsSecretAccessKey] = useState('');
  const [showAwsSecretKey, setShowAwsSecretKey] = useState(false);
  const [awsRegion, setAwsRegion] = useState(defaultAwsConn?.config?.region || 'us-east-1');

  const [tfWorkingDir, setTfWorkingDir] = useState('terraform/prod');
  const [tfVarFileMode, setTfVarFileMode] = useState<'none' | 'always' | 'if-available'>(
    'if-available'
  );
  const [tfVarFile, setTfVarFile] = useState('terraform.tfvars');
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [identifierTouched, setIdentifierTouched] = useState(false);
  const [description, setDescription] = useState('');

  // Single Branch Repository Configuration
  const [singleProvider, setSingleProvider] = useState<'GitHub' | 'GitLab' | 'Bitbucket'>('GitHub');
  const [gitConnectorId, setGitConnectorId] = useState(defaultGitConnectorId);
  const [repoUrl, setRepoUrl] = useState('https://github.com/acme-cloud/my-service.git');
  const [singleBranchChoice, setSingleBranchChoice] = useState('main');
  const [customSingleBranch, setCustomSingleBranch] = useState('');
  const [jenkinsfilePath, setJenkinsfilePath] = useState('Jenkinsfile');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!identifierTouched) {
      setIdentifier(name ? slugifyIdentifier(name) : '');
    }
    if (awsCredSource === 'access_key' && !awsCredIdTouched) {
      const slug = name.trim() ? slugifyIdentifier(name).replace(/_/g, '-') : '';
      setAwsCredentialsId(slug ? `${slug}-aws-creds` : 'aws-prod-credentials');
    }
  }, [name, identifierTouched, awsCredSource, awsCredIdTouched]);

  useEffect(() => {
    if (pipelineMode === 'Multibranch' && name.trim()) {
      const safe = slugifyIdentifier(name).replace(/_/g, '-');
      setMbConfig((prev) => ({
        ...prev,
        globalSecurity: {
          ...prev.globalSecurity,
          sonarQubeProjectKeyPrefix: safe,
        },
        containerization: {
          ...prev.containerization,
          imageName: safe,
          repository: `platform/${safe}`,
        },
      }));
    }
  }, [name, pipelineMode]);

  if (!isCreateWizardOpen) return null;

  const resetAndClose = () => {
    setStep('pipelineType');
    setPipelineMode('SingleBranch');
    setMbConfig(buildInitialMultibranchConfig(defaultGitConnectorId));
    setApplicationType('WebApplication');
    setInfraProvider('Terraform');
    setInitInfraStages(false);
    setAwsCredSource('access_key');
    setAwsConnectorRef(defaultAwsConn?.identifier || '');
    setAwsCredentialsId(defaultAwsConn?.config?.jenkinsCredentialsId || 'aws-prod-credentials');
    setAwsCredIdTouched(false);
    setAwsAccessKeyId('');
    setAwsSecretAccessKey('');
    setShowAwsSecretKey(false);
    setAwsRegion(defaultAwsConn?.config?.region || 'us-east-1');
    setTfWorkingDir('terraform/prod');
    setTfVarFileMode('if-available');
    setTfVarFile('terraform.tfvars');
    setName('');
    setIdentifier('');
    setIdentifierTouched(false);
    setDescription('');
    setSingleProvider('GitHub');
    setGitConnectorId(defaultGitConnectorId);
    setRepoUrl('https://github.com/acme-cloud/my-service.git');
    setSingleBranchChoice('main');
    setCustomSingleBranch('');
    setJenkinsfilePath('Jenkinsfile');
    setError('');
    setCreateWizardOpen(false);
  };

  const resolvedSingleBranch =
    singleBranchChoice === '__custom__' ? customSingleBranch.trim() : singleBranchChoice;

  const handleSelectSingleBranch = () => {
    setError('');
    setPipelineMode('SingleBranch');
    setStep('workload');
  };

  const handleSelectMultibranch = () => {
    setError('');
    setPipelineMode('Multibranch');
    setStep('multibranch');
  };

  const handleSelectWorkload = (type: ApplicationType) => {
    setApplicationType(type);
    setStep('details');
    setError('');
  };

  const handleCreateSingleBranch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Pipeline Name is required.');
      return;
    }
    if (!identifier.trim()) {
      setError('Pipeline Identifier is required.');
      return;
    }
    if (!repoUrl.trim()) {
      setError('Repository URL is required.');
      return;
    }
    if (!resolvedSingleBranch) {
      setError('Select or enter a target repository branch.');
      return;
    }

    if (applicationType === 'Infrastructure' && awsCredSource === 'access_key') {
      if (!awsAccessKeyId.trim() || !awsSecretAccessKey.trim()) {
        setError(
          'Enter your AWS Access Key ID and AWS Secret Access Key (or switch to Existing AWS Connector / IAM Role).'
        );
        return;
      }
      if (!awsCredentialsId.trim()) {
        setError('Jenkins AWS Credentials ID is required.');
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const conn = gitConnectors.find((c) => c.id === gitConnectorId);
    const credRef = conn
      ? `<+secrets.getValue("${conn.identifier}_token")>`
      : '<+secrets.getValue("github_enterprise_pat")>';
    const jfPath = jenkinsfilePath.trim() || 'Jenkinsfile';

    let effectiveAwsConnectorRef = awsConnectorRef;
    const effectiveAwsCredentialsId = awsCredentialsId.trim() || 'aws-prod-credentials';
    const effectiveAwsRegion = awsRegion.trim() || 'us-east-1';
    const effectiveAwsAuthMode: 'jenkins_aws_credentials' | 'iam_instance_role' =
      awsCredSource === 'iam_role' ? 'iam_instance_role' : 'jenkins_aws_credentials';

    if (applicationType === 'Infrastructure' && awsCredSource === 'access_key') {
      const secretIdentifier = `${slugifyIdentifier(effectiveAwsCredentialsId)}_aws_secret`;
      const connIdentifier = slugifyIdentifier(`${name.trim()}_aws`);
      const accessTail = awsAccessKeyId.trim().slice(-4);
      const secretItem: SecretItem = {
        id: createId('sec'),
        name: `${name.trim()} AWS Credentials`,
        identifier: secretIdentifier,
        type: 'Text',
        description: `Encrypted AWS IAM Access Key & Secret bound to Jenkins credential "${effectiveAwsCredentialsId}" (${effectiveAwsRegion}).`,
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
        description: `AWS Access Key credential bound in Jenkins as "${effectiveAwsCredentialsId}" (${effectiveAwsRegion}).`,
        status: 'Connected',
        lastTestedAt: nowIso,
        config: {
          authMethod: 'AccessKey',
          region: effectiveAwsRegion,
          jenkinsCredentialsId: effectiveAwsCredentialsId,
          accessKeyRef: `<+secrets.getValue("${secretIdentifier}_access_key")>`,
          secretKeyRef: `<+secrets.getValue("${secretIdentifier}")>`,
        },
        createdAt: nowIso,
      };
      upsertConnector(awsConn);
      effectiveAwsConnectorRef = awsConn.identifier;
    }

    const infraAwsDefaults =
      applicationType === 'Infrastructure'
        ? {
            awsAuthMode: effectiveAwsAuthMode,
            awsConnectorRef: effectiveAwsConnectorRef,
            awsCredentialsId: effectiveAwsCredentialsId,
            awsRegion: effectiveAwsRegion,
            workingDirectory: tfWorkingDir.trim() || 'terraform/prod',
            varFileMode: tfVarFileMode,
            varFile: tfVarFile.trim(),
          }
        : undefined;

    const initialStages =
      applicationType === 'Infrastructure' && initInfraStages
        ? createDefaultInfrastructureStages(
            infraProvider,
            repoUrl.trim(),
            resolvedSingleBranch,
            infraAwsDefaults
          )
        : [];

    const pipeline: Pipeline = {
      id: createId('pipe'),
      name: name.trim(),
      identifier: slugifyIdentifier(identifier),
      description: description.trim(),
      projectId: activeProject.id,
      orgId: activeProject.orgId,
      applicationType,
      ...(applicationType === 'Infrastructure' ? { infraProvider, infraAwsDefaults } : {}),
      pipelineMode: 'SingleBranch',
      singleBranch: resolvedSingleBranch,
      singleBranchRepo: {
        provider: singleProvider,
        repoUrl: repoUrl.trim(),
        connectorId: gitConnectorId,
        credentialsRef: credRef,
        branch: resolvedSingleBranch,
        jenkinsfilePath: jfPath,
      },
      store: 'Git',
      gitSource: {
        connectorId: gitConnectorId,
        repoUrl: repoUrl.trim(),
        branch: resolvedSingleBranch,
        yamlPath: jfPath,
      },
      tags: [
        'single-branch',
        singleProvider.toLowerCase(),
        ...(applicationType === 'Infrastructure' ? [infraProvider.toLowerCase()] : []),
      ],
      stages: initialStages,
      variables: [],
      settings: JSON.parse(JSON.stringify(DEFAULT_PIPELINE_SETTINGS)),
      createdAt: nowIso,
      updatedAt: nowIso,
      lastSavedAt: nowIso,
      createdBy: 'Elena Rostova',
    };

    createPipeline(pipeline);
    resetAndClose();
    navigate(`/studio/${pipeline.id}`);
  };

  const handleCreateMultibranchEmptyStudio = (overrideMbConfig?: MultibranchPipelineConfig) => {
    const nowIso = new Date().toISOString();
    const activeMb = overrideMbConfig || mbConfig;
    const effectiveInfraProvider =
      applicationType === 'Infrastructure'
        ? activeMb.infraProvider || 'Terraform'
        : undefined;
    const effectiveInfraAwsDefaults = effectiveInfraProvider
      ? activeMb.infraAwsDefaults || {
          awsAuthMode: 'jenkins_aws_credentials' as const,
          awsConnectorRef: defaultAwsConn?.identifier || 'aws_prod_iam',
          awsCredentialsId:
            defaultAwsConn?.config?.jenkinsCredentialsId || 'aws-prod-credentials',
          awsRegion: defaultAwsConn?.config?.region || 'us-east-1',
          workingDirectory: 'terraform/prod',
          varFileMode: 'if-available' as const,
          varFile: 'terraform.tfvars',
        }
      : undefined;
    const pipeline: Pipeline = {
      id: createId('pipe'),
      name: name.trim(),
      identifier: slugifyIdentifier(identifier),
      description:
        description.trim() ||
        `Multibranch pipeline across ${activeMb.selectedBranches.length} branch(es).`,
      projectId: activeProject.id,
      orgId: activeProject.orgId,
      applicationType,
      ...(effectiveInfraProvider
        ? {
            infraProvider: effectiveInfraProvider,
            infraAwsDefaults: effectiveInfraAwsDefaults,
          }
        : {}),
      pipelineMode: 'Multibranch',
      multibranchConfig: effectiveInfraProvider
        ? {
            ...activeMb,
            infraProvider: effectiveInfraProvider,
            infraAwsDefaults: effectiveInfraAwsDefaults,
          }
        : activeMb,
      store: 'Git',
      gitSource: {
        connectorId: activeMb.connectorId,
        repoUrl: activeMb.repoUrl.trim(),
        branch: activeMb.selectedBranches[0] || 'main',
        yamlPath: activeMb.defaultJenkinsfilePath || 'Jenkinsfile',
      },
      tags: [
        'multibranch',
        activeMb.provider.toLowerCase(),
        ...(effectiveInfraProvider ? [effectiveInfraProvider.toLowerCase()] : []),
      ],
      stages: [],
      variables: [],
      settings: JSON.parse(JSON.stringify(DEFAULT_PIPELINE_SETTINGS)),
      createdAt: nowIso,
      updatedAt: nowIso,
      lastSavedAt: nowIso,
      createdBy: 'Elena Rostova',
    };

    createPipeline(pipeline);
    resetAndClose();
    navigate(`/studio/${pipeline.id}`);
  };

  const iconForType = (type: ApplicationType) => {
    switch (type) {
      case 'WebApplication':
        return <Globe className="w-5 h-5 text-[#38C6F4]" />;
      case 'LLMApplication':
        return <Sparkles className="w-5 h-5 text-violet-400" />;
      case 'MLApplication':
        return <Brain className="w-5 h-5 text-amber-400" />;
      case 'Infrastructure':
        return <Cpu className="w-5 h-5 text-emerald-400" />;
    }
  };

  const selectedMeta = APPLICATION_TYPE_META_LIST.find((m) => m.type === applicationType)!;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4">
      {step === 'pipelineType' && (
        <div className="w-full max-w-2xl rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
          <div className="px-6 py-4 border-b border-[#222838] flex items-center justify-between bg-[#151A26]">
            <div>
              <h2 className="text-base font-semibold text-white">
                How do you want to create your pipeline?
              </h2>
              <p className="text-xs text-[#8C96AA] mt-0.5">
                Configure repository details, compose stages visually in Pipeline Studio, and automatically generate Jenkinsfiles.
              </p>
            </div>
            <button
              type="button"
              onClick={resetAndClose}
              className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1E2434] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div
              onClick={handleSelectSingleBranch}
              className="p-5 rounded-xl border border-[#252C3D] bg-[#0E121B] hover:border-[#00ADE4] hover:bg-[#121926] transition-all cursor-pointer flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-lg bg-[#151B29] border border-[#263047] flex items-center justify-center">
                  <GitBranch className="w-5 h-5 text-[#38C6F4]" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white group-hover:text-[#38C6F4] transition-colors">
                    Single Branch Pipeline
                  </h3>
                  <p className="text-xs text-[#8C96AA] mt-1 leading-relaxed">
                    Target one repository branch, build stages in Pipeline Studio, auto-generate and push the Jenkinsfile, and create a Jenkins Pipeline job.
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D5DAE6] group-hover:text-[#38C6F4]">
                <span>Select Single Branch</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>

            <div
              onClick={handleSelectMultibranch}
              className="p-5 rounded-xl border border-[#252C3D] bg-[#0E121B] hover:border-[#00ADE4] hover:bg-[#121926] transition-all cursor-pointer flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-lg bg-[#151B29] border border-[#263047] flex items-center justify-center">
                  <GitFork className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white group-hover:text-[#38C6F4] transition-colors">
                    Multibranch Pipeline
                  </h3>
                  <p className="text-xs text-[#8C96AA] mt-1 leading-relaxed">
                    Scan repository branches with automatic build detection, manage each branch workspace independently with Stage Templates, and auto-generate Jenkinsfiles per branch.
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D5DAE6] group-hover:text-[#38C6F4]">
                <span>Select Multibranch</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>

          <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex items-center justify-end">
            <button
              type="button"
              onClick={resetAndClose}
              className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {step === 'multibranch' && (
        <MultibranchWizardFlow
          onBackToModeSelect={() => setStep('pipelineType')}
          onCancel={resetAndClose}
          onOpenStudio={handleCreateMultibranchEmptyStudio}
          name={name}
          setName={setName}
          identifier={identifier}
          setIdentifier={setIdentifier}
          setIdentifierTouched={setIdentifierTouched}
          description={description}
          setDescription={setDescription}
          applicationType={applicationType}
          setApplicationType={setApplicationType}
          mbConfig={mbConfig}
          setMbConfig={setMbConfig}
          connectors={state.connectors}
          stageTemplates={state.stageTemplates || []}
          error={error}
          setError={setError}
        />
      )}

      {step === 'workload' && (
        <div className="w-full max-w-3xl rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
          <div className="px-6 py-4 border-b border-[#222838] flex items-center justify-between bg-[#151A26]">
            <div>
              <h2 className="text-base font-semibold text-white">
                What type of workload are you building?
              </h2>
              <p className="text-xs text-[#8C96AA] mt-0.5">
                Single Branch Pipeline · Select a workload type to scope the Pipeline Studio stage library.
              </p>
            </div>
            <button
              type="button"
              onClick={resetAndClose}
              className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1E2434] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
            {APPLICATION_TYPE_META_LIST.map((item) => (
              <div
                key={item.type}
                onClick={() => handleSelectWorkload(item.type)}
                className="p-5 rounded-xl border border-[#252C3D] bg-[#0E121B] hover:border-[#00ADE4] hover:bg-[#121926] transition-all flex flex-col justify-between gap-4 cursor-pointer group"
              >
                <div className="space-y-2.5">
                  <div className="w-10 h-10 rounded-lg bg-[#151B29] border border-[#263047] flex items-center justify-center">
                    {iconForType(item.type)}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-white group-hover:text-[#38C6F4] transition-colors">
                      {item.label}
                    </h3>
                    <p className="text-xs text-[#8C96AA] mt-1 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectWorkload(item.type);
                  }}
                  className="w-full py-2 px-3 rounded-md border border-[#2B354D] bg-[#161C2B] group-hover:bg-[#0278D5] group-hover:border-[#0278D5] text-xs font-semibold text-[#D5DAE6] group-hover:text-white transition-colors cursor-pointer"
                >
                  Select {item.label}
                </button>
              </div>
            ))}
          </div>

          <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep('pipelineType')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Change Pipeline Type</span>
            </button>
            <button
              type="button"
              onClick={resetAndClose}
              className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {step === 'details' && (
        <form
          onSubmit={handleCreateSingleBranch}
          className="w-full max-w-2xl rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          <div className="px-6 py-4 border-b border-[#222838] flex items-center justify-between bg-[#151A26]">
            <div>
              <h2 className="text-base font-semibold text-white">
                Configure Single Branch {selectedMeta.label} Pipeline
              </h2>
              <p className="text-xs text-[#8C96AA] mt-0.5">
                Starts with an empty Pipeline Studio canvas. Jenkinsfile is automatically generated from your stages on Save.
              </p>
            </div>
            <button
              type="button"
              onClick={resetAndClose}
              className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1E2434] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 overflow-y-auto space-y-4">
            {error && (
              <div className="px-3.5 py-2.5 rounded-md bg-rose-950/40 border border-rose-800/50 text-xs text-rose-300">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
                  Pipeline Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    applicationType === 'Infrastructure'
                      ? 'e.g., eks-vpc-provisioning'
                      : 'e.g., orders-api-pipeline'
                  }
                  className="w-full px-3 py-2 rounded-md bg-[#0C0F16] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
                  Pipeline Identifier <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifierTouched(true);
                    setIdentifier(e.target.value);
                  }}
                  placeholder="orders_api_pipeline"
                  className="w-full px-3 py-2 rounded-md bg-[#0C0F16] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional description of what this pipeline automates..."
                className="w-full px-3 py-2 rounded-md bg-[#0C0F16] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
              />
            </div>

            {applicationType === 'Infrastructure' && (
              <div className="p-4 rounded-lg border border-emerald-800/40 bg-[#0D1419] space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Infrastructure IaC Tool <span className="text-rose-400">*</span>
                  </span>
                  <span className="text-[11px] text-[#8C96AA]">
                    Scopes Pipeline Studio stages & inline commands
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setInfraProvider('Terraform')}
                    className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                      infraProvider === 'Terraform'
                        ? 'border-[#00ADE4] bg-[#00ADE4]/12'
                        : 'border-[#252C3D] bg-[#0B0E15] hover:border-[#343E57]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-white">Terraform (HCL)</div>
                    <div className="text-[11px] text-[#8C96AA] mt-1">
                      Checkout → Format → Validate → IaC Security → Plan → Approval → Apply
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInfraProvider('CloudFormation')}
                    className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
                      infraProvider === 'CloudFormation'
                        ? 'border-[#00ADE4] bg-[#00ADE4]/12'
                        : 'border-[#252C3D] bg-[#0B0E15] hover:border-[#343E57]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-white">AWS CloudFormation</div>
                    <div className="text-[11px] text-[#8C96AA] mt-1">
                      Checkout → Validate → Package → IaC Security → Change Set → Approval → Deploy Stack
                    </div>
                  </button>
                </div>

                {/* AWS Credentials & Region */}
                <div className="pt-2 border-t border-[#1C2832] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                      <span className="text-xs font-semibold text-amber-400">
                        AWS Account Credentials &amp; Region
                      </span>
                    </div>
                    <span className="text-[11px] text-[#8C96AA]">
                      Used by Jenkins when executing Terraform / CloudFormation commands
                    </span>
                  </div>

                  {/* Direct 3-mode selector */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setAwsCredSource('access_key')}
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
                      onClick={() => setAwsCredSource('existing_connector')}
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
                      onClick={() => setAwsCredSource('iam_role')}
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
                            value={awsCredentialsId}
                            onChange={(e) => {
                              setAwsCredIdTouched(true);
                              setAwsCredentialsId(e.target.value);
                            }}
                            placeholder="aws-prod-credentials"
                            className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-[#C8D0E0] mb-1">AWS Region</label>
                          <input
                            type="text"
                            value={awsRegion}
                            onChange={(e) => setAwsRegion(e.target.value)}
                            placeholder="us-east-1"
                            className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-[#8C96AA]">
                        Keys are encrypted in the Secrets Vault and mapped to Jenkins credential ID{' '}
                        <span className="font-mono text-amber-300">
                          {awsCredentialsId || 'aws-prod-credentials'}
                        </span>{' '}
                        via <span className="font-mono text-[#C8D0E0]">AmazonWebServicesCredentialsBinding</span> (never stored in plain text in Jenkinsfile).
                      </p>
                    </div>
                  )}

                  {awsCredSource === 'existing_connector' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-[#C8D0E0] mb-1">AWS Connector</label>
                        <select
                          value={awsConnectorRef}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAwsConnectorRef(val);
                            const found = awsConnectors.find((c) => c.identifier === val);
                            if (found?.config?.region) setAwsRegion(found.config.region);
                            if (val) {
                              setAwsCredIdTouched(true);
                              setAwsCredentialsId(found?.config?.jenkinsCredentialsId || val);
                            }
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
                          Jenkins AWS Credentials ID <span className="text-rose-400">*</span>
                        </label>
                        <input
                          type="text"
                          value={awsCredentialsId}
                          onChange={(e) => {
                            setAwsCredIdTouched(true);
                            setAwsCredentialsId(e.target.value);
                          }}
                          placeholder="aws-prod-credentials"
                          className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#C8D0E0] mb-1">AWS Region</label>
                        <input
                          type="text"
                          value={awsRegion}
                          onChange={(e) => setAwsRegion(e.target.value)}
                          placeholder="us-east-1"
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
                          value={awsRegion}
                          onChange={(e) => setAwsRegion(e.target.value)}
                          placeholder="us-east-1"
                          className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                        />
                      </div>
                      <div className="text-[11px] text-[#8C96AA] py-2">
                        Uses the Jenkins agent EC2 Instance Profile or EKS IRSA OIDC IAM Role without static keys.
                      </div>
                    </div>
                  )}

                  <div className="px-3 py-2 rounded bg-[#090D12] border border-[#1E2733] text-[11px] font-mono text-[#9BA5BA]">
                    {awsCredSource !== 'iam_role'
                      ? `Jenkins binding: AmazonWebServicesCredentialsBinding(credentialsId: "${awsCredentialsId || 'aws-prod-credentials'}") · AWS_DEFAULT_REGION="${awsRegion || 'us-east-1'}"`
                      : `Jenkins binding: Agent IAM Instance Role / OIDC · AWS_DEFAULT_REGION="${awsRegion || 'us-east-1'}"`}
                  </div>
                </div>

                {/* Terraform .tfvars Option */}
                {infraProvider === 'Terraform' && (
                  <div className="pt-2 border-t border-[#1C2832] space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-[#C8D0E0] mb-1">
                          Terraform Directory
                        </label>
                        <input
                          type="text"
                          value={tfWorkingDir}
                          onChange={(e) => setTfWorkingDir(e.target.value)}
                          placeholder="terraform/prod"
                          className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#C8D0E0] mb-1">
                          .tfvars Handling
                        </label>
                        <select
                          value={tfVarFileMode}
                          onChange={(e) =>
                            setTfVarFileMode(
                              e.target.value as 'none' | 'always' | 'if-available'
                            )
                          }
                          className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                        >
                          <option value="if-available">Use .tfvars if file exists</option>
                          <option value="always">Always pass -var-file</option>
                          <option value="none">No .tfvars file</option>
                        </select>
                      </div>
                      {tfVarFileMode !== 'none' && (
                        <div>
                          <label className="block text-xs text-[#C8D0E0] mb-1">
                            .tfvars File Name
                          </label>
                          <input
                            type="text"
                            value={tfVarFile}
                            onChange={(e) => setTfVarFile(e.target.value)}
                            placeholder="terraform.tfvars"
                            className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs text-[#C8D0E0] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={initInfraStages}
                    onChange={(e) => setInitInfraStages(e.target.checked)}
                    className="rounded border-[#343E57] bg-[#0B0D12] text-[#0278D5]"
                  />
                  <span>
                    Pre-populate all default {infraProvider} stages (leave unchecked to start empty and add stage by stage yourself, same as Web)
                  </span>
                </label>
              </div>
            )}

            {/* Repository Configuration */}
            <div className="p-4 rounded-lg border border-[#232939] bg-[#0E121B] space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <FolderGit2 className="w-4 h-4 text-[#38C6F4]" />
                <span>Repository Configuration</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#C8D0E0] mb-1">Git Provider</label>
                  <select
                    value={singleProvider}
                    onChange={(e) =>
                      setSingleProvider(e.target.value as 'GitHub' | 'GitLab' | 'Bitbucket')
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
                    value={gitConnectorId}
                    onChange={(e) => setGitConnectorId(e.target.value)}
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

              <div>
                <label className="block text-xs text-[#C8D0E0] mb-1">
                  Repository URL <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#C8D0E0] mb-1">
                    Target Branch <span className="text-rose-400">*</span>
                  </label>
                  <select
                    value={singleBranchChoice}
                    onChange={(e) => setSingleBranchChoice(e.target.value)}
                    className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                  >
                    <option value="main">main</option>
                    <option value="develop">develop</option>
                    <option value="release/1.0">release/1.0</option>
                    <option value="staging">staging</option>
                    <option value="__custom__">Custom branch...</option>
                  </select>
                  {singleBranchChoice === '__custom__' && (
                    <input
                      type="text"
                      value={customSingleBranch}
                      onChange={(e) => setCustomSingleBranch(e.target.value)}
                      placeholder="e.g., feature/payments-v2"
                      className="mt-2 w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs text-[#C8D0E0] mb-1">Jenkinsfile Path</label>
                  <input
                    type="text"
                    value={jenkinsfilePath}
                    onChange={(e) => setJenkinsfilePath(e.target.value)}
                    placeholder="Jenkinsfile"
                    className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setStep('workload')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Change Workload</span>
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={resetAndClose}
                className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Open Pipeline Studio</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
