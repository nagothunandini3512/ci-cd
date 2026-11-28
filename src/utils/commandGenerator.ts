import inlineCommandTemplates from '../../inline-commands.json';
import {
  BranchArtifactPublishConfig,
  Connector,
  PipelineStep,
} from '../types/cicd';

export interface CommandPreviewResult {
  command: string;
  jenkinsCommandBlock?: string;
  sharedLibraryCall?: string;
  sharedLibraryFile?: string;
  notes?: string;
  missingRequired: string[];
  requiresBackendNote?: string;
}

type TemplateMap = Record<string, string>;
const TEMPLATES: TemplateMap = inlineCommandTemplates as TemplateMap;

function cleanHost(url?: string): string {
  if (!url) return '';
  return url.replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

function renderTemplate(templateKey: string, vars: Record<string, string>): string {
  const raw = TEMPLATES[templateKey] || '';
  if (!raw) return '';
  return raw
    .replace(/\$\{([A-Za-z0-9_]+)\}/g, (match, key: string) =>
      Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : match
    )
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Resolves the final inline CLI command for a step by merging customer UI config
 * into the templates defined in `/inline-commands.json`.
 */
export function getInlineCommand(
  step: PipelineStep,
  connectors: Connector[] = [],
  branchArtifact?: BranchArtifactPublishConfig
): string {
  const c = step.config;

  switch (step.type) {
    // ========================
    // JAVA: MAVEN & GRADLE
    // ========================
    case 'MavenBuild': {
      const goals =
        c.mavenGoals && c.mavenGoals.length > 0 ? c.mavenGoals : ['clean', 'test', 'package'];
      return renderTemplate('MavenBuild', {
        POM_FLAG: c.pomPath?.trim() && c.pomPath.trim() !== 'pom.xml' ? `-f ${c.pomPath.trim()}` : '',
        SETTINGS_FLAG: c.mavenSettingsXml?.trim() ? `-s ${c.mavenSettingsXml.trim()}` : '',
        PROFILES_FLAG: c.mavenProfiles?.trim() ? `-P${c.mavenProfiles.trim()}` : '',
        TEST_FLAG: c.skipTests
          ? '-DskipTests'
          : c.testFailureHandling === 'IgnoreFailures'
          ? '-Dmaven.test.failure.ignore=true'
          : '',
        ADDITIONAL_ARGS: c.additionalArgs?.trim() || '',
        MAVEN_GOALS: goals.join(' '),
      });
    }

    case 'GradleBuild': {
      const baseTasks =
        c.gradleTasksList && c.gradleTasksList.length > 0 ? [...c.gradleTasksList] : [];
      if (c.customGradleTasks?.trim()) {
        baseTasks.push(...c.customGradleTasks.trim().split(/\s+/));
      }
      const props = c.gradleProperties?.trim()
        ? c.gradleProperties
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean)
            .map((p) => `-P${p}`)
            .join(' ')
        : '';
      return renderTemplate('GradleBuild', {
        BUILD_FILE_FLAG:
          c.buildGradlePath?.trim() && c.buildGradlePath.trim() !== 'build.gradle'
            ? `-b ${c.buildGradlePath.trim()}`
            : '',
        GRADLE_PROPERTIES_FLAGS: props,
        ADDITIONAL_ARGS: c.additionalArgs?.trim() || '',
        GRADLE_TASKS: (baseTasks.length > 0 ? baseTasks : ['clean', 'build']).join(' '),
      });
    }

    // ========================
    // PYTHON BUILD
    // ========================
    case 'PythonDependencyInstall': {
      if (c.buildCommand?.trim()) return c.buildCommand.trim();
      const mgr = c.dependencyManager || 'pip';
      if (mgr === 'Poetry') return renderTemplate('PythonDependencyInstall_Poetry', {});
      return renderTemplate('PythonDependencyInstall', {
        MANIFEST_FILE: c.manifestFile || 'requirements.txt',
      });
    }

    case 'PythonBuild':
      if (c.buildCommand?.trim()) return c.buildCommand.trim();
      return c.dependencyManager === 'Poetry'
        ? renderTemplate('PythonBuild_Poetry', {})
        : renderTemplate('PythonBuild', {});

    case 'PythonUnitTests':
      return (
        c.testCommand?.trim() ||
        c.buildCommand?.trim() ||
        renderTemplate('PythonUnitTests', {})
      );

    case 'PythonPackageCreation':
      return c.buildCommand?.trim() || renderTemplate('PythonPackageCreation', {});

    case 'PythonPublish': {
      if (c.buildCommand?.trim()) return c.buildCommand.trim();
      if (c.nexusRepoUrl || branchArtifact?.repositoryName) {
        const repoUrl = (c.nexusRepoUrl || 'https://nexus.acme-cloud.io/repository').replace(/\/+$/, '');
        const repoName = c.nexusRepo || branchArtifact?.repositoryName || 'pypi-internal';
        return renderTemplate('PythonPublish_Nexus', {
          NEXUS_REPO_URL: repoUrl,
          NEXUS_REPO: repoName,
        });
      }
      const mgr = c.dependencyManager || 'Poetry';
      if (mgr === 'Poetry') {
        return renderTemplate('PythonPublish_Poetry', {
          REPO_FLAG: c.publishRegistry ? `-r ${c.publishRegistry}` : '',
        });
      }
      return renderTemplate('PythonPublish', {
        REGISTRY_FLAG: c.publishRegistry ? `--repository ${c.publishRegistry}` : '',
      });
    }

    // ========================
    // NODE.JS BUILD
    // ========================
    case 'NpmInstall':
      return c.buildCommand?.trim() || renderTemplate('NpmInstall', {});

    case 'YarnInstall':
      return c.buildCommand?.trim() || renderTemplate('YarnInstall', {});

    case 'NodeBuild':
      if (c.buildCommand?.trim()) return c.buildCommand.trim();
      return c.packageManager === 'yarn'
        ? renderTemplate('NodeBuild_Yarn', {})
        : renderTemplate('NodeBuild', {});

    case 'NodeUnitTests':
      if (c.testCommand?.trim() || c.buildCommand?.trim()) {
        return (c.testCommand?.trim() || c.buildCommand?.trim())!;
      }
      return c.packageManager === 'yarn'
        ? renderTemplate('NodeUnitTests_Yarn', {})
        : renderTemplate('NodeUnitTests', {});

    case 'NodePackageCreation':
      if (c.buildCommand?.trim()) return c.buildCommand.trim();
      return c.packageManager === 'yarn'
        ? renderTemplate('NodePackageCreation_Yarn', {})
        : renderTemplate('NodePackageCreation', {});

    case 'NodePublish':
      return (
        c.buildCommand?.trim() ||
        renderTemplate('NodePublish', {
          NODE_PKG_MGR: c.packageManager === 'yarn' ? 'yarn' : 'npm',
          REGISTRY_FLAG: c.publishRegistry ? `--registry ${c.publishRegistry}` : '',
        })
      );

    // ========================
    // TRIVY & SONARQUBE & SAST
    // ========================
    case 'TrivyFSScan':
      return renderTemplate('TrivyFSScan', {
        SCAN_TYPE: c.scanType || 'fs',
        REPORT_NAME: c.reportName?.trim() || `trivy-${c.scanType || 'fs'}-report.html`,
        TARGET: c.target?.trim() || '.',
      });

    case 'TrivyImageScan':
      return renderTemplate('TrivyImageScan', {
        SCAN_TYPE: c.scanType || 'image',
        REPORT_NAME: c.reportName?.trim() || `trivy-${c.scanType || 'image'}-report.html`,
        TARGET: c.target?.trim() || 'myapp:1.0',
      });

    case 'SonarQubeScan': {
      const sonarConn = connectors.find((cn) => cn.identifier === c.connectorRef);
      const serverUrl = sonarConn?.config?.serverUrl;
      const runner = c.scannerConfig || 'sonar-scanner';
      const scannerBin =
        runner === 'maven' ? 'mvn sonar:sonar' : runner === 'gradle' ? './gradlew sonar' : 'sonar-scanner';
      return renderTemplate('SonarQubeScan', {
        SCANNER_BIN: scannerBin,
        PROJECT_KEY_FLAG: c.projectKey?.trim() ? `-Dsonar.projectKey=${c.projectKey.trim()}` : '',
        PROJECT_NAME_FLAG: c.projectName?.trim() ? `-Dsonar.projectName="${c.projectName.trim()}"` : '',
        SOURCES_FLAG: c.sourceDirectory?.trim() ? `-Dsonar.sources=${c.sourceDirectory.trim()}` : '',
        SERVER_URL_FLAG: serverUrl ? `-Dsonar.host.url=${serverUrl}` : '',
        ADDITIONAL_ARGS: c.additionalArgs?.trim() || '',
      });
    }

    case 'QualityGate':
      return renderTemplate('QualityGate', {
        PROJECT_KEY: c.projectKey?.trim() || '<projectKey>',
        TIMEOUT: c.qualityGateTimeout || '5m',
        NO_FAIL_FLAG: c.failOnQualityGateError === false ? '--no-fail' : '',
      });

    case 'SASTScan':
      return renderTemplate('SASTScan', {
        SAST_ENGINE: (c.sastEngine || 'Semgrep').toLowerCase(),
        RULESET_PATH: c.rulesetPath || 'p/security-audit',
        SOURCE_DIRECTORY: c.sourceDirectory || '.',
      });

    case 'SecretDetection':
      return renderTemplate('SecretDetection', {
        SOURCE_DIRECTORY: c.sourceDirectory || '.',
      });

    // ========================
    // NEXUS / ARTIFACT MANAGEMENT
    // ========================
    case 'MavenDeployNexus': {
      const goals = c.mavenGoals && c.mavenGoals.length > 0 ? c.mavenGoals : ['clean', 'deploy'];
      const repoId = c.nexusRepo?.trim() || 'nexus-releases';
      return renderTemplate('MavenDeployNexus', {
        POM_FLAG: c.pomPath?.trim() && c.pomPath.trim() !== 'pom.xml' ? `-f ${c.pomPath.trim()}` : '',
        SETTINGS_FLAG: c.mavenSettingsXml?.trim() ? `-s ${c.mavenSettingsXml.trim()}` : '',
        PROFILES_FLAG: c.mavenProfiles?.trim() ? `-P${c.mavenProfiles.trim()}` : '',
        REVISION_FLAG: c.versionOverride?.trim() ? `-Drevision=${c.versionOverride.trim()}` : '',
        ALT_REPO_FLAG: c.nexusRepoUrl?.trim()
          ? `-DaltDeploymentRepository=${repoId}::default::${c.nexusRepoUrl.trim()}`
          : '',
        ADDITIONAL_ARGS: c.additionalArgs?.trim() || '',
        MAVEN_GOALS: goals.join(' '),
      });
    }

    case 'GradlePublishNexus': {
      const repoName = c.nexusRepo?.trim() || branchArtifact?.repositoryName || '';
      const version = c.version?.trim() || branchArtifact?.version || '';
      return renderTemplate('GradlePublishNexus', {
        BUILD_FILE_FLAG:
          c.buildGradlePath?.trim() && c.buildGradlePath.trim() !== 'build.gradle'
            ? `-b ${c.buildGradlePath.trim()}`
            : '',
        NEXUS_REPO_FLAG: repoName ? `-PnexusRepo=${repoName}` : '',
        VERSION_FLAG: version ? `-Pversion=${version}` : '',
        NEXUS_URL_FLAG: c.nexusRepoUrl?.trim() ? `-PnexusUrl=${c.nexusRepoUrl.trim()}` : '',
        ADDITIONAL_ARGS: c.additionalArgs?.trim() || '',
        PUBLISH_TASK: c.publishTask?.trim() || 'publish',
      });
    }

    case 'UploadGenericArtifact': {
      const repoUrl = (c.nexusRepoUrl?.trim() || 'https://nexus.acme-internal.io/repository').replace(/\/+$/, '');
      const repo = c.nexusRepo?.trim() || 'raw-releases';
      const ver = c.version?.trim() || '1.0.0';
      const name = c.artifactName?.trim() || 'bundle';
      const ext = (c.packaging || 'ZIP').toLowerCase();
      return renderTemplate('UploadGenericArtifact', {
        FILE_PATH: c.filePath?.trim() || 'dist/bundle.zip',
        ARTIFACT_URL: `${repoUrl}/${repo}/${name}/${ver}/${name}-${ver}.${ext}`,
      });
    }

    case 'DownloadGenericArtifact': {
      const repoUrl = (c.nexusRepoUrl?.trim() || 'https://nexus.acme-internal.io/repository').replace(/\/+$/, '');
      const repo = c.nexusRepo?.trim() || 'raw-releases';
      const ver = c.version?.trim() || '1.0.0';
      const name = c.artifactName?.trim() || 'bundle';
      const ext = (c.packaging || 'ZIP').toLowerCase();
      return renderTemplate('DownloadGenericArtifact', {
        DOWNLOAD_PATH: `${c.downloadDestination || './artifacts/'}${name}-${ver}.${ext}`,
        ARTIFACT_URL: `${repoUrl}/${repo}/${name}/${ver}/${name}-${ver}.${ext}`,
      });
    }

    // ========================
    // DOCKER
    // ========================
    case 'DockerBuildAndTag': {
      const buildArgsFlags = c.buildArgs?.trim()
        ? c.buildArgs
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean)
            .map((a) => `--build-arg ${a}`)
            .join(' ')
        : '';
      const cacheFlag =
        c.buildCache === 'no-cache'
          ? '--no-cache'
          : c.buildCache === 'cache-from' && c.cacheRepo?.trim()
          ? `--cache-from ${c.cacheRepo.trim()}`
          : '';
      return renderTemplate('DockerBuildAndTag', {
        DOCKER_CMD: c.dockerEngineConfig === 'DockerBuildx' ? 'docker buildx build' : 'docker build',
        DOCKERFILE_FLAG:
          c.dockerfilePath?.trim() && c.dockerfilePath.trim() !== 'Dockerfile'
            ? `-f ${c.dockerfilePath.trim()}`
            : '',
        TARGET_STAGE_FLAG: c.targetStage?.trim() ? `--target ${c.targetStage.trim()}` : '',
        CACHE_FLAG: cacheFlag,
        BUILD_ARGS_FLAGS: buildArgsFlags,
        IMAGE_REF: `${c.imageName?.trim() || 'myapp'}:${c.imageTag?.trim() || '1.0'}`,
        BUILD_CONTEXT: c.buildContext?.trim() || '.',
      });
    }

    case 'DockerPush': {
      const conn = connectors.find((cn) => cn.identifier === c.registryConnector);
      const regHost = cleanHost(c.registryUrl?.trim() || conn?.config?.registryUrl) || 'docker.io';
      const customRepo =
        c.repository?.trim() && c.repository.trim() !== 'myapp' ? c.repository.trim() : '';
      const repoOrImage = customRepo || c.imageName?.trim() || c.repository?.trim() || 'myapp';
      const imgTag = c.imageTag?.trim() || '1.0';
      const fullPath =
        regHost && !repoOrImage.startsWith(regHost) ? `${regHost}/${repoOrImage}` : repoOrImage;
      return renderTemplate('DockerPush', {
        FULL_IMAGE_REF: `${fullPath}:${imgTag}`,
      });
    }

    // ========================
    // DEPLOYMENT
    // ========================
    case 'KubernetesDeploy':
      return renderTemplate('KubernetesDeploy', {
        MANIFEST_PATH: c.manifestPath || 'k8s/deployment.yaml',
        NAMESPACE: c.namespace || 'default',
        DEPLOYMENT_NAME: c.deploymentName || 'app',
        DEPLOYMENT_TIMEOUT: c.deploymentTimeout || '10m',
      });

    case 'HelmDeploy':
      return renderTemplate('HelmDeploy', {
        HELM_RELEASE: c.helmRelease || 'release',
        HELM_CHART: c.helmChart || 'chart',
        NAMESPACE: c.namespace || 'default',
        VALUES_FLAG: c.helmValuesFile?.trim() ? `-f ${c.helmValuesFile.trim()}` : '',
        DEPLOYMENT_TIMEOUT: c.deploymentTimeout || '10m',
      });

    case 'ArgoCDSync':
      return renderTemplate('ArgoCDSync', {
        ARGO_APP_NAME: c.argoAppName || 'app',
        TARGET_REVISION: c.targetRevision || 'main',
        PRUNE_FLAG: c.syncStrategy === 'AutomatedWithPrune' ? '--prune' : '',
      });

    case 'KubernetesApply':
      return renderTemplate('KubernetesApply', {
        MANIFEST_PATH: c.manifestPath || 'k8s/',
        NAMESPACE: c.namespace || 'default',
      });

    case 'KubernetesRollback':
      return renderTemplate('KubernetesRollback', {
        DEPLOYMENT_NAME: c.deploymentName || 'app',
        NAMESPACE: c.namespace || 'default',
        REVISION_FLAG:
          c.rollbackRevision && c.rollbackRevision !== '0'
            ? `--to-revision=${c.rollbackRevision}`
            : '',
      });

    case 'DeploymentVerification':
    case 'HealthCheck':
    case 'HTTPRequest':
      return renderTemplate(step.type, {
        HTTP_METHOD: c.httpMethod || 'GET',
        HTTP_URL: c.httpUrl || 'https://example.com/health',
      });

    // ========================
    // INFRASTRUCTURE
    // ========================
    case 'GitCheckout':
      return renderTemplate('GitCheckout', {
        BRANCH: c.branch || 'main',
        REPO_URL: c.repoUrl || '<repoUrl>',
      });

    case 'TerraformInit':
      return renderTemplate('TerraformInit', {
        WORKING_DIRECTORY: c.workingDirectory || '.',
        BACKEND_CONFIG_FLAG: c.backendConfig?.trim()
          ? `-backend-config=${c.backendConfig.trim()}`
          : '',
      });

    case 'TerraformFormat': {
      const flags: string[] = [];
      if (c.fmtCheckOnly !== false) flags.push('-check');
      if (c.fmtRecursive !== false) flags.push('-recursive');
      return renderTemplate('TerraformFormat', {
        WORKING_DIRECTORY: c.workingDirectory || '.',
        FMT_FLAGS: flags.join(' '),
      });
    }

    case 'TerraformValidate':
      return renderTemplate('TerraformValidate', {
        WORKING_DIRECTORY: c.workingDirectory || '.',
      });

    case 'TerraformPlan': {
      const workDir = (c.workingDirectory?.trim() || '.').replace(/\/+$/, '');
      const varFile = c.varFile?.trim() || '';
      const mode = c.varFileMode || (varFile ? 'always' : 'none');
      const planOutFile = c.planOutFile?.trim() || 'tfplan';
      if (mode === 'if-available' && varFile) {
        const varFilePath = workDir === '.' ? varFile : `${workDir}/${varFile}`;
        return renderTemplate('TerraformPlan_IfVarFile', {
          WORKING_DIRECTORY: workDir,
          VAR_FILE: varFile,
          VAR_FILE_PATH: varFilePath,
          PLAN_OUT_FILE: planOutFile,
        });
      }
      return renderTemplate('TerraformPlan', {
        WORKING_DIRECTORY: workDir,
        VAR_FILE_FLAG: mode !== 'none' && varFile ? `-var-file=${varFile}` : '',
        PLAN_OUT_FILE: planOutFile,
      });
    }

    case 'TerraformApply': {
      const workDir = (c.workingDirectory?.trim() || '.').replace(/\/+$/, '');
      const autoApproveFlag = c.autoApprove !== false ? '-auto-approve' : '';
      const usePlan = c.usePlanFile !== false;
      const varFile = c.varFile?.trim() || '';
      const mode = c.varFileMode || (varFile ? 'always' : 'none');
      if (!usePlan && mode === 'if-available' && varFile) {
        const varFilePath = workDir === '.' ? varFile : `${workDir}/${varFile}`;
        return renderTemplate('TerraformApply_IfVarFile', {
          WORKING_DIRECTORY: workDir,
          AUTO_APPROVE_FLAG: autoApproveFlag,
          VAR_FILE: varFile,
          VAR_FILE_PATH: varFilePath,
        });
      }
      const applyTarget = usePlan
        ? c.planOutFile?.trim() || 'tfplan'
        : mode !== 'none' && varFile
        ? `-var-file=${varFile}`
        : '';
      return renderTemplate('TerraformApply', {
        WORKING_DIRECTORY: workDir,
        AUTO_APPROVE_FLAG: autoApproveFlag,
        APPLY_TARGET: applyTarget,
      });
    }

    case 'TerraformDestroy': {
      const workDir = (c.workingDirectory?.trim() || '.').replace(/\/+$/, '');
      const autoApproveFlag = c.autoApprove ? '-auto-approve' : '';
      const varFile = c.varFile?.trim() || '';
      const mode = c.varFileMode || (varFile ? 'always' : 'none');
      if (mode === 'if-available' && varFile) {
        const varFilePath = workDir === '.' ? varFile : `${workDir}/${varFile}`;
        return renderTemplate('TerraformDestroy_IfVarFile', {
          WORKING_DIRECTORY: workDir,
          AUTO_APPROVE_FLAG: autoApproveFlag,
          VAR_FILE: varFile,
          VAR_FILE_PATH: varFilePath,
        });
      }
      return renderTemplate('TerraformDestroy', {
        WORKING_DIRECTORY: workDir,
        AUTO_APPROVE_FLAG: autoApproveFlag,
        VAR_FILE_FLAG: mode !== 'none' && varFile ? `-var-file=${varFile}` : '',
      });
    }

    case 'CloudFormationValidate':
      return renderTemplate('CloudFormationValidate', {
        TEMPLATE_FILE: c.cfnTemplateFile?.trim() || 'infra/template.yaml',
        AWS_REGION: c.cfnRegion?.trim() || 'us-east-1',
      });

    case 'CloudFormationLint':
      return renderTemplate('CloudFormationLint', {
        TEMPLATE_FILE: c.cfnTemplateFile?.trim() || 'infra/template.yaml',
      });

    case 'CloudFormationPackage':
      return renderTemplate('CloudFormationPackage', {
        TEMPLATE_FILE: c.cfnTemplateFile?.trim() || 'infra/template.yaml',
        S3_BUCKET: c.cfnS3Bucket?.trim() || 'acme-cfn-artifacts',
        OUTPUT_TEMPLATE_FILE: c.cfnOutputTemplateFile?.trim() || 'packaged-template.yaml',
        AWS_REGION: c.cfnRegion?.trim() || 'us-east-1',
      });

    case 'CloudFormationChangeSet':
      return renderTemplate('CloudFormationChangeSet', {
        TEMPLATE_FILE: c.cfnTemplateFile?.trim() || 'packaged-template.yaml',
        STACK_NAME: c.cfnStackName?.trim() || 'acme-infra-prod',
        CAPABILITIES_FLAG: c.cfnCapabilities?.trim()
          ? `--capabilities ${c.cfnCapabilities.trim()}`
          : '',
        PARAMETER_OVERRIDES_FLAG: c.cfnParameterOverrides?.trim()
          ? `--parameter-overrides ${c.cfnParameterOverrides.trim()}`
          : '',
        AWS_REGION: c.cfnRegion?.trim() || 'us-east-1',
      });

    case 'CloudFormationDeploy':
      return renderTemplate('CloudFormationDeploy', {
        TEMPLATE_FILE: c.cfnTemplateFile?.trim() || 'packaged-template.yaml',
        STACK_NAME: c.cfnStackName?.trim() || 'acme-infra-prod',
        CAPABILITIES_FLAG: c.cfnCapabilities?.trim()
          ? `--capabilities ${c.cfnCapabilities.trim()}`
          : '',
        PARAMETER_OVERRIDES_FLAG: c.cfnParameterOverrides?.trim()
          ? `--parameter-overrides ${c.cfnParameterOverrides.trim()}`
          : '',
        AWS_REGION: c.cfnRegion?.trim() || 'us-east-1',
      });

    case 'CloudFormationDelete':
      return renderTemplate('CloudFormationDelete', {
        STACK_NAME: c.cfnStackName?.trim() || 'acme-infra-prod',
        AWS_REGION: c.cfnRegion?.trim() || 'us-east-1',
      });

    case 'AnsiblePlaybook':
      return renderTemplate('AnsiblePlaybook', {
        ANSIBLE_INVENTORY: c.ansibleInventoryPath || 'inventory/hosts.ini',
        ANSIBLE_PLAYBOOK: c.ansiblePlaybookPath || 'site.yml',
        LIMIT_FLAG: c.ansibleLimit?.trim() ? `--limit ${c.ansibleLimit.trim()}` : '',
        CHECK_FLAG: c.ansibleCheckMode ? '--check' : '',
      });

    case 'AnsibleInventory':
      return renderTemplate('AnsibleInventory', {
        ANSIBLE_INVENTORY: c.ansibleInventoryPath || 'inventory/hosts.ini',
      });

    case 'AnsibleValidation':
      return renderTemplate('AnsibleValidation', {
        ANSIBLE_INVENTORY: c.ansibleInventoryPath || 'inventory/hosts.ini',
        ANSIBLE_PLAYBOOK: c.ansiblePlaybookPath || 'site.yml',
      });

    case 'ClusterConfiguration':
      return renderTemplate('ClusterConfiguration', {
        CLUSTER: c.cluster || 'eks-prod',
      });

    case 'NamespaceManagement':
      return renderTemplate('NamespaceManagement', {
        NAMESPACE: c.namespace || 'app-ns',
      });

    case 'KubernetesResourceDeployment':
      return renderTemplate('KubernetesResourceDeployment', {
        MANIFEST_PATH: c.manifestPath || 'infra/k8s/',
        NAMESPACE: c.namespace || 'kube-system',
      });

    case 'IaCSecurityScanning':
      return renderTemplate('IaCSecurityScanning', {
        IAC_SCANNER: c.iacScanner || 'tfsec',
        SOURCE_DIRECTORY: c.sourceDirectory || '.',
      });

    case 'ConfigurationValidation':
      return (
        c.command?.trim() ||
        renderTemplate('ConfigurationValidation', {
          SOURCE_DIRECTORY: c.sourceDirectory || 'infra/',
        })
      );

    // ========================
    // LLM & ML
    // ========================
    case 'ModelDownload':
      return (
        c.command?.trim() ||
        renderTemplate('ModelDownload', {
          MODEL_NAME: c.modelName || 'meta-llama/Llama-3.1-8B-Instruct',
        })
      );

    case 'ModelPackaging':
    case 'MLModelPackaging':
      return c.buildCommand?.trim() || renderTemplate(step.type, {});

    case 'ModelValidation':
      return (
        c.command?.trim() ||
        renderTemplate('ModelValidation', {
          EVAL_BENCHMARK: c.evalBenchmark || 'mmlu',
        })
      );

    case 'ContainerImageBuild':
      return renderTemplate('ContainerImageBuild', {
        DOCKERFILE_PATH: c.dockerfilePath || 'Dockerfile',
        IMAGE_NAME: c.imageName || 'llm-serving',
        IMAGE_TAG: c.imageTag || '1.0.0',
        BUILD_CONTEXT: c.buildContext || '.',
      });

    case 'ModelServingDeployment':
      return renderTemplate('ModelServingDeployment', {
        HELM_RELEASE: c.helmRelease || 'llm-serve',
        SERVING_RUNTIME: (c.servingRuntime || 'vLLM').toLowerCase(),
        NAMESPACE: c.namespace || 'llm-prod',
      });

    case 'InferenceTesting':
      return renderTemplate('InferenceTesting', {
        INFERENCE_ENDPOINT: c.inferenceEndpoint || 'https://llm.internal/v1/completions',
      });

    case 'DatasetPreparation':
      return (
        c.command?.trim() ||
        renderTemplate('DatasetPreparation', {
          DATASET_URI: c.datasetUri || 's3://ml-datasets/v1',
        })
      );

    case 'ModelTraining':
      return (
        c.trainingScript?.trim() ||
        renderTemplate('ModelTraining', {
          HYPERPARAMETERS: c.hyperparameters || '--epochs 10 --lr 3e-4',
        })
      );

    case 'ModelEvaluation':
      return (
        c.command?.trim() ||
        renderTemplate('ModelEvaluation', {
          EVAL_THRESHOLD: c.evalThreshold || 'f1>=0.90',
        })
      );

    case 'ModelRegistry':
      return (
        c.command?.trim() ||
        renderTemplate('ModelRegistry', {
          MODEL_NAME: c.modelName || 'fraud-xgboost',
        })
      );

    case 'ModelDeployment':
      return renderTemplate('ModelDeployment', {
        MANIFEST_PATH: c.manifestPath || 'kserve/inferenceservice.yaml',
        NAMESPACE: c.namespace || 'ml-serving',
      });

    // ========================
    // APPROVAL & CUSTOM
    // ========================
    case 'ManualApproval':
    case 'EnvironmentApproval':
    case 'DeploymentApproval':
      return renderTemplate(step.type, {
        APPROVERS: (c.approvers || ['Release Manager']).join(', '),
        MIN_APPROVALS: String(c.minApprovals ?? 1),
      });

    case 'Wait':
      return renderTemplate('Wait', {
        WAIT_DURATION: c.waitDuration || '30s',
      });

    case 'ConditionalExecutionStep':
      return renderTemplate('ConditionalExecutionStep', {
        CONDITION_EXPRESSION: c.conditionExpression || '<+pipeline.branch> == "main"',
      });

    default:
      if (TEMPLATES[step.type]) {
        return renderTemplate(step.type, {});
      }
      return (
        c.command?.trim() ||
        (c.script
          ? c.script.split('\n').filter((l) => !l.startsWith('#!'))[0] || step.name
          : step.name)
      );
  }
}

/**
 * Generates step command preview + Jenkins-shared-Library call metadata.
 * All inline command templates are read from `/inline-commands.json`.
 */
export function generateStepCommandPreview(
  step: PipelineStep,
  connectors: Connector[] = []
): CommandPreviewResult {
  const c = step.config;
  const command = getInlineCommand(step, connectors);
  const missing: string[] = [];

  switch (step.type) {
    case 'MavenBuild': {
      const goals =
        c.mavenGoals && c.mavenGoals.length > 0 ? c.mavenGoals : ['clean', 'test', 'package'];
      if (!c.mavenGoals || c.mavenGoals.length === 0) {
        missing.push('At least one Maven goal is required');
      }
      const hasOnlyTest = goals.length > 0 && goals.every((g) => g === 'test');
      const isCompileOnly =
        goals.length > 0 &&
        goals.every((g) => g === 'clean' || g === 'validate' || g === 'compile') &&
        goals.includes('compile');
      return {
        command,
        sharedLibraryCall: hasOnlyTest
          ? `testApp('maven')`
          : isCompileOnly
          ? `compileApp('maven')`
          : `buildApp('maven')`,
        sharedLibraryFile: hasOnlyTest
          ? 'vars/testApp.groovy'
          : isCompileOnly
          ? 'vars/compileApp.groovy'
          : 'vars/buildApp.groovy',
        notes: c.repoCredentialsRef
          ? `Repository credentials (${c.repoCredentialsRef}) are injected via Maven settings.xml server binding, never printed on CLI.`
          : undefined,
        missingRequired: missing,
      };
    }

    case 'GradleBuild': {
      const hasList = Boolean(c.gradleTasksList && c.gradleTasksList.length > 0);
      const hasCustom = Boolean(c.customGradleTasks && c.customGradleTasks.trim());
      if (!hasList && !hasCustom) {
        missing.push('Select or enter at least one Gradle task');
      }
      return { command, missingRequired: missing };
    }

    case 'PythonDependencyInstall':
      return {
        command,
        sharedLibraryCall: `compileApp('python')`,
        sharedLibraryFile: 'vars/compileApp.groovy',
        missingRequired: missing,
      };
    case 'PythonBuild':
    case 'PythonPackageCreation':
      return {
        command,
        sharedLibraryCall: `buildApp('python')`,
        sharedLibraryFile: 'vars/buildApp.groovy',
        missingRequired: missing,
      };
    case 'PythonUnitTests':
      return {
        command,
        sharedLibraryCall: `testApp('python')`,
        sharedLibraryFile: 'vars/testApp.groovy',
        missingRequired: missing,
      };
    case 'PythonPublish':
      return {
        command,
        notes: c.repoCredentialsRef
          ? `Publish credentials (${c.repoCredentialsRef}) are passed via TWINE_USERNAME / TWINE_PASSWORD or POETRY_HTTP_BASIC env vars.`
          : undefined,
        missingRequired: missing,
      };

    case 'NpmInstall':
      return {
        command,
        sharedLibraryCall: `compileApp('nodejs')`,
        sharedLibraryFile: 'vars/compileApp.groovy',
        missingRequired: missing,
      };
    case 'NodeBuild':
    case 'NodePackageCreation':
      return {
        command,
        sharedLibraryCall: `buildApp('nodejs')`,
        sharedLibraryFile: 'vars/buildApp.groovy',
        missingRequired: missing,
      };
    case 'NodeUnitTests':
      return {
        command,
        sharedLibraryCall: `testApp('nodejs')`,
        sharedLibraryFile: 'vars/testApp.groovy',
        missingRequired: missing,
      };
    case 'NodePublish': {
      const regUrl = c.publishRegistry || c.nexusRepoUrl || 'http://localhost:8081';
      const baseHost = regUrl.replace(/\/repository.*$/, '');
      const credId = (
        c.repoCredentialsRef ||
        c.uploadCredentialsRef ||
        'nexus-credentials-id'
      ).replace(/^<\+secrets\.getValue\("([^"]+)"\)>$/, '$1');
      return {
        command,
        sharedLibraryCall: `nexusAuthSetup(nexusUrl: '${baseHost}', credentialsId: '${credId}')`,
        sharedLibraryFile: 'vars/nexusAuthSetup.groovy',
        notes: c.repoCredentialsRef
          ? `Auth token (${c.repoCredentialsRef}) is bound via .npmrc / NPM_TOKEN secret injection.`
          : undefined,
        missingRequired: missing,
      };
    }

    case 'TrivyFSScan':
    case 'TrivyImageScan': {
      const scanType = c.scanType || (step.type === 'TrivyImageScan' ? 'image' : 'fs');
      const target = (c.target || '').trim();
      const reportName = (c.reportName || '').trim() || `trivy-${scanType}-report.html`;
      if (!target) {
        missing.push('Target is required (e.g., "." for fs or "myapp:1.0" for image)');
      }
      const displayTarget = target || (scanType === 'image' ? 'myapp:1.0' : '.');
      return {
        command,
        sharedLibraryCall: `trivyScan(scanType: '${scanType}', target: '${displayTarget}', reportName: '${reportName}')`,
        sharedLibraryFile: 'vars/trivyScan.groovy',
        notes:
          'Mapped directly to Jenkins shared library vars/trivyScan.groovy (scanType, target, reportName).',
        missingRequired: missing,
      };
    }

    case 'SonarQubeScan': {
      if (!c.projectKey?.trim()) missing.push('Project Key is required');
      const pName = c.projectName?.trim() || c.projectKey?.trim() || 'my-service';
      const pKey = c.projectKey?.trim() || 'my-service-key';
      return {
        command,
        sharedLibraryCall: `SonarAnalysis(projectName: '${pName}', projectKey: '${pKey}')`,
        sharedLibraryFile: 'vars/SonarAnalysis.groovy',
        notes:
          "Mapped to vars/SonarAnalysis.groovy using withSonarQubeEnv('sonar-server') and SonarScanner.",
        missingRequired: missing,
      };
    }

    case 'QualityGate': {
      if (!c.projectKey?.trim()) missing.push('Project Key is required');
      const abortPipeline = c.failOnQualityGateError !== false;
      const credId = (c.credentialsRef || c.connectorRef || 'sonar-creds').replace(
        /^<\+secrets\.getValue\("([^"]+)"\)>$/,
        '$1'
      );
      return {
        command,
        sharedLibraryCall: `QualityGate(abortPipeline: ${abortPipeline}, credentialsId: '${credId}')`,
        sharedLibraryFile: 'vars/QualityGate.groovy',
        requiresBackendNote:
          'Mapped to vars/QualityGate.groovy (waitForQualityGate with abortPipeline & credentialsId).',
        missingRequired: missing,
      };
    }

    case 'MavenDeployNexus': {
      if (!c.nexusRepo?.trim()) missing.push('Nexus Repository is required');
      const settingsCfg = c.mavenSettingsXml?.trim() || 'nexus-config';
      return {
        command,
        sharedLibraryCall: `PublishToNexus(mavenSettingsConfig: '${settingsCfg}', maven: 'maven3')`,
        sharedLibraryFile: 'vars/PublishToNexus.groovy',
        notes: `Mapped to vars/PublishToNexus.groovy using withMaven(globalMavenSettingsConfig: '${settingsCfg}', maven: 'maven3').`,
        missingRequired: missing,
      };
    }

    case 'GradlePublishNexus':
      if (!c.nexusRepo?.trim()) missing.push('Nexus Repository is required');
      return {
        command,
        notes: `Credentials (${c.uploadCredentialsRef || c.repoCredentialsRef || 'Nexus connector secret'}) are injected via Gradle env variables.`,
        missingRequired: missing,
      };

    case 'UploadGenericArtifact':
      if (!c.filePath?.trim()) missing.push('File Path is required');
      if (!c.artifactName?.trim()) missing.push('Artifact Name is required');
      return {
        command,
        notes: `Uses masked credentials from ${c.uploadCredentialsRef || 'Nexus connector'}.`,
        missingRequired: missing,
      };

    case 'DockerBuildAndTag':
      if (!c.imageName?.trim()) missing.push('Image Name is required');
      if (!c.imageTag?.trim()) missing.push('Image Tag is required');
      return {
        command,
        sharedLibraryCall: `dockerBuild('${c.imageName?.trim() || 'myapp'}', '${c.imageTag?.trim() || '1.0'}')`,
        sharedLibraryFile: 'vars/dockerBuild.groovy',
        missingRequired: missing,
      };

    case 'DockerPush': {
      if (!c.imageName?.trim()) missing.push('Image Name is required');
      if (!c.imageTag?.trim()) missing.push('Image Tag is required');
      const conn = connectors.find((cn) => cn.identifier === c.registryConnector);
      const regHost =
        cleanHost(c.registryUrl?.trim() || conn?.config?.registryUrl) || 'docker.io';
      const customRepo =
        c.repository?.trim() && c.repository.trim() !== 'myapp' ? c.repository.trim() : '';
      const repoOrImage = customRepo || c.imageName?.trim() || c.repository?.trim() || 'myapp';
      const imgTag = c.imageTag?.trim() || '1.0';
      const credId = (
        c.credentialsRef ||
        c.registryConnector ||
        'dockerhub-credentials'
      ).replace(/^<\+secrets\.getValue\("([^"]+)"\)>$/, '$1');
      return {
        command,
        sharedLibraryCall: `pushImage('${repoOrImage}', '${imgTag}', '${regHost}', '${credId}')`,
        sharedLibraryFile: 'vars/pushImage.groovy',
        notes: `Mapped to vars/pushImage.groovy using registry login with credentialsId '${credId}'.`,
        missingRequired: missing,
      };
    }

    case 'KubernetesDeploy':
      if (!c.manifestPath?.trim()) missing.push('Manifest Path is required');
      return {
        command,
        requiresBackendNote: 'Executed via Kubernetes delegate/connector in backend runtime.',
        missingRequired: missing,
      };

    case 'HelmDeploy':
      if (!c.helmChart?.trim()) missing.push('Helm Chart is required');
      return { command, missingRequired: missing };

    case 'ArgoCDSync':
      if (!c.argoAppName?.trim()) missing.push('Argo CD Application Name is required');
      return {
        command,
        requiresBackendNote: 'Requires Argo CD API/CLI integration on runner or backend.',
        missingRequired: missing,
      };

    case 'DeploymentVerification':
    case 'HealthCheck':
    case 'HTTPRequest':
      if (!c.httpUrl?.trim()) missing.push('URL is required');
      return { command, missingRequired: missing };

    case 'GitCheckout': {
      const credId = (c.credentialsRef || 'github-creds').replace(
        /^<\+secrets\.getValue\("([^"]+)"\)>$/,
        '$1'
      );
      return {
        command,
        sharedLibraryCall: `gitCheckout('${c.branch || 'main'}', '${c.repoUrl || '<repoUrl>'}', '${credId}')`,
        sharedLibraryFile: 'vars/gitCheckout.groovy',
        missingRequired: missing,
      };
    }

    case 'AnsiblePlaybook':
      if (!c.ansiblePlaybookPath?.trim()) missing.push('Playbook path is required');
      return { command, missingRequired: missing };

    case 'TerraformInit':
    case 'TerraformPlan':
    case 'TerraformApply':
    case 'TerraformDestroy': {
      const authMode = c.awsAuthMode || 'jenkins_aws_credentials';
      const credId = (c.awsCredentialsId || c.credentialsRef || c.awsConnectorRef || '')
        .trim()
        .replace(/^<\+secrets\.getValue\("([^"]+)"\)>$/, '$1');
      const region = c.awsRegion?.trim() || 'us-east-1';
      if (authMode === 'jenkins_aws_credentials' && !credId) {
        missing.push('Jenkins AWS Credentials ID or AWS Connector is required to provision AWS resources');
      }
      if (
        (step.type === 'TerraformPlan' ||
          step.type === 'TerraformDestroy' ||
          (step.type === 'TerraformApply' && c.usePlanFile === false)) &&
        c.varFileMode &&
        c.varFileMode !== 'none' &&
        !c.varFile?.trim()
      ) {
        missing.push('Enter a .tfvars file name or set Variable File Handling to None');
      }
      const noteParts: string[] = [];
      let jenkinsCommandBlock: string;
      if (authMode === 'iam_instance_role') {
        noteParts.push(`Uses Jenkins agent IAM Instance Role / OIDC profile in AWS region ${region}.`);
        jenkinsCommandBlock = `withEnv(['AWS_DEFAULT_REGION=${region}', 'AWS_REGION=${region}']) {\n  sh '${command}'\n}`;
      } else {
        const effectiveCredId = credId || 'aws-prod-credentials';
        noteParts.push(
          `Jenkins injects AWS_ACCESS_KEY_ID & AWS_SECRET_ACCESS_KEY from "${effectiveCredId}" (Region: ${region}).`
        );
        jenkinsCommandBlock = `withCredentials([[$class: 'AmazonWebServicesCredentialsBinding', credentialsId: '${effectiveCredId}', accessKeyVariable: 'AWS_ACCESS_KEY_ID', secretKeyVariable: 'AWS_SECRET_ACCESS_KEY']]) {\n  sh '${command}'\n}`;
      }
      if (
        (step.type === 'TerraformPlan' ||
          step.type === 'TerraformDestroy' ||
          (step.type === 'TerraformApply' && c.usePlanFile === false)) &&
        c.varFileMode === 'if-available' &&
        c.varFile?.trim()
      ) {
        noteParts.push(`Checks if "${c.varFile.trim()}" exists in working directory before applying -var-file.`);
      }
      return {
        command,
        jenkinsCommandBlock,
        notes: noteParts.join(' '),
        missingRequired: missing,
      };
    }

    case 'CloudFormationValidate': {
      if (!c.cfnTemplateFile?.trim()) missing.push('CloudFormation template file is required');
      const authMode = c.awsAuthMode || 'jenkins_aws_credentials';
      const credId = (c.awsCredentialsId || c.awsConnectorRef || '')
        .trim()
        .replace(/^<\+secrets\.getValue\("([^"]+)"\)>$/, '$1');
      if (authMode !== 'iam_instance_role' && !credId) {
        missing.push('Jenkins AWS Credentials ID or AWS Connector is recommended');
      }
      const effectiveCredId = credId || 'aws-prod-credentials';
      const region = c.cfnRegion || c.awsRegion || 'us-east-1';
      return {
        command,
        jenkinsCommandBlock:
          authMode === 'iam_instance_role'
            ? `withEnv(['AWS_DEFAULT_REGION=${region}']) {\n  sh '${command}'\n}`
            : `withCredentials([[$class: 'AmazonWebServicesCredentialsBinding', credentialsId: '${effectiveCredId}', accessKeyVariable: 'AWS_ACCESS_KEY_ID', secretKeyVariable: 'AWS_SECRET_ACCESS_KEY']]) {\n  sh '${command}'\n}`,
        notes:
          authMode === 'iam_instance_role'
            ? `Uses agent IAM Role in ${region}.`
            : `Runs with Jenkins AWS credentials (${effectiveCredId}) in ${region}.`,
        missingRequired: missing,
      };
    }

    case 'CloudFormationLint':
      if (!c.cfnTemplateFile?.trim()) missing.push('CloudFormation template file is required');
      return { command, missingRequired: missing };

    case 'CloudFormationPackage': {
      if (!c.cfnTemplateFile?.trim()) missing.push('CloudFormation template file is required');
      if (!c.cfnS3Bucket?.trim()) missing.push('S3 artifacts bucket is required');
      const authMode = c.awsAuthMode || 'jenkins_aws_credentials';
      const credId = (c.awsCredentialsId || c.awsConnectorRef || '')
        .trim()
        .replace(/^<\+secrets\.getValue\("([^"]+)"\)>$/, '$1');
      if (authMode !== 'iam_instance_role' && !credId) {
        missing.push('Jenkins AWS Credentials ID or AWS Connector is recommended');
      }
      const effectiveCredId = credId || 'aws-prod-credentials';
      const region = c.cfnRegion || c.awsRegion || 'us-east-1';
      return {
        command,
        jenkinsCommandBlock:
          authMode === 'iam_instance_role'
            ? `withEnv(['AWS_DEFAULT_REGION=${region}']) {\n  sh '${command}'\n}`
            : `withCredentials([[$class: 'AmazonWebServicesCredentialsBinding', credentialsId: '${effectiveCredId}', accessKeyVariable: 'AWS_ACCESS_KEY_ID', secretKeyVariable: 'AWS_SECRET_ACCESS_KEY']]) {\n  sh '${command}'\n}`,
        notes:
          authMode === 'iam_instance_role'
            ? `Uses agent IAM Role in ${region}.`
            : `Runs with Jenkins AWS credentials (${effectiveCredId}) in ${region}.`,
        missingRequired: missing,
      };
    }

    case 'CloudFormationChangeSet':
    case 'CloudFormationDeploy': {
      if (!c.cfnTemplateFile?.trim()) missing.push('CloudFormation template file is required');
      if (!c.cfnStackName?.trim()) missing.push('Stack name is required');
      const authMode = c.awsAuthMode || 'jenkins_aws_credentials';
      const credId = (c.awsCredentialsId || c.awsConnectorRef || '')
        .trim()
        .replace(/^<\+secrets\.getValue\("([^"]+)"\)>$/, '$1');
      if (authMode !== 'iam_instance_role' && !credId) {
        missing.push('Jenkins AWS Credentials ID or AWS Connector is recommended');
      }
      const effectiveCredId = credId || 'aws-prod-credentials';
      const region = c.cfnRegion || c.awsRegion || 'us-east-1';
      return {
        command,
        jenkinsCommandBlock:
          authMode === 'iam_instance_role'
            ? `withEnv(['AWS_DEFAULT_REGION=${region}']) {\n  sh '${command}'\n}`
            : `withCredentials([[$class: 'AmazonWebServicesCredentialsBinding', credentialsId: '${effectiveCredId}', accessKeyVariable: 'AWS_ACCESS_KEY_ID', secretKeyVariable: 'AWS_SECRET_ACCESS_KEY']]) {\n  sh '${command}'\n}`,
        notes:
          authMode === 'iam_instance_role'
            ? `Uses agent IAM Role in ${region}.`
            : `Runs with Jenkins AWS credentials (${effectiveCredId}) in ${region}.`,
        missingRequired: missing,
      };
    }

    case 'CloudFormationDelete': {
      if (!c.cfnStackName?.trim()) missing.push('Stack name is required');
      const authMode = c.awsAuthMode || 'jenkins_aws_credentials';
      const credId = (c.awsCredentialsId || c.awsConnectorRef || '')
        .trim()
        .replace(/^<\+secrets\.getValue\("([^"]+)"\)>$/, '$1');
      if (authMode !== 'iam_instance_role' && !credId) {
        missing.push('Jenkins AWS Credentials ID or AWS Connector is recommended');
      }
      const effectiveCredId = credId || 'aws-prod-credentials';
      const region = c.cfnRegion || c.awsRegion || 'us-east-1';
      return {
        command,
        jenkinsCommandBlock:
          authMode === 'iam_instance_role'
            ? `withEnv(['AWS_DEFAULT_REGION=${region}']) {\n  sh '${command}'\n}`
            : `withCredentials([[$class: 'AmazonWebServicesCredentialsBinding', credentialsId: '${effectiveCredId}', accessKeyVariable: 'AWS_ACCESS_KEY_ID', secretKeyVariable: 'AWS_SECRET_ACCESS_KEY']]) {\n  sh '${command}'\n}`,
        notes:
          authMode === 'iam_instance_role'
            ? `Uses agent IAM Role in ${region}.`
            : `Runs with Jenkins AWS credentials (${effectiveCredId}) in ${region}.`,
        missingRequired: missing,
      };
    }

    case 'ContainerImageBuild':
      return {
        command,
        sharedLibraryCall: `dockerBuild('${c.imageName || 'llm-serving'}', '${c.imageTag || '1.0.0'}')`,
        sharedLibraryFile: 'vars/dockerBuild.groovy',
        missingRequired: missing,
      };

    case 'ModelServingDeployment':
      return {
        command,
        requiresBackendNote: 'Model serving orchestration runs via Kubernetes GPU cluster connector.',
        missingRequired: missing,
      };

    default:
      return { command, missingRequired: missing };
  }
}
