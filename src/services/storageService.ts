import {
  INITIAL_ACTIVITIES,
  INITIAL_ARTIFACTS,
  INITIAL_CONNECTORS,
  INITIAL_DELEGATES,
  INITIAL_ENVIRONMENTS,
  INITIAL_EXECUTIONS,
  INITIAL_INFRASTRUCTURES,
  INITIAL_PIPELINES,
  INITIAL_PROJECTS,
  INITIAL_REPOSITORIES,
  INITIAL_SECRETS,
  INITIAL_TEMPLATES,
  INITIAL_TRIGGERS,
} from '../data/mockData';
import { INITIAL_STAGE_TEMPLATES } from '../data/stageTemplates';
import {
  ActivityEvent,
  ArtifactItem,
  Connector,
  DelegateItem,
  EnvironmentItem,
  InfrastructureItem,
  JenkinsMultibranchJob,
  Pipeline,
  PipelineExecution,
  PipelineTemplate,
  ProjectInfo,
  RepositoryItem,
  SecretItem,
  StageTemplate,
  TriggerItem,
} from '../types/cicd';

const STORAGE_KEY = 'harness_paas_state_v3';

export interface PlatformState {
  projects: ProjectInfo[];
  activeProjectId: string;
  pipelines: Pipeline[];
  executions: PipelineExecution[];
  connectors: Connector[];
  secrets: SecretItem[];
  triggers: TriggerItem[];
  environments: EnvironmentItem[];
  infrastructures: InfrastructureItem[];
  repositories: RepositoryItem[];
  artifacts: ArtifactItem[];
  templates: PipelineTemplate[];
  stageTemplates: StageTemplate[];
  delegates: DelegateItem[];
  activities: ActivityEvent[];
  jenkinsJobs: JenkinsMultibranchJob[];
}

export function getInitialState(): PlatformState {
  return {
    projects: INITIAL_PROJECTS,
    activeProjectId: INITIAL_PROJECTS[0].id,
    pipelines: INITIAL_PIPELINES,
    executions: INITIAL_EXECUTIONS,
    connectors: INITIAL_CONNECTORS,
    secrets: INITIAL_SECRETS,
    triggers: INITIAL_TRIGGERS,
    environments: INITIAL_ENVIRONMENTS,
    infrastructures: INITIAL_INFRASTRUCTURES,
    repositories: INITIAL_REPOSITORIES,
    artifacts: INITIAL_ARTIFACTS,
    templates: INITIAL_TEMPLATES,
    stageTemplates: INITIAL_STAGE_TEMPLATES,
    delegates: INITIAL_DELEGATES,
    activities: INITIAL_ACTIVITIES,
    jenkinsJobs: [],
  };
}

export function loadPlatformState(): PlatformState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getInitialState();
    const parsed = JSON.parse(raw) as Partial<PlatformState>;
    const defaults = getInitialState();

    const rawTemplates = Array.isArray(parsed.stageTemplates) ? parsed.stageTemplates : [];
    const folderTemplates = rawTemplates.filter((t: any) => Array.isArray(t?.stages));
    const defaultById = new Map(defaults.stageTemplates.map((d) => [d.id, d]));
    const enrichedExisting = folderTemplates.map((tpl: StageTemplate) => {
      const builtInMatch = defaultById.get(tpl.id);
      if (builtInMatch && !tpl.applicationType) {
        return {
          ...tpl,
          applicationType: builtInMatch.applicationType,
          ...(builtInMatch.infraProvider ? { infraProvider: builtInMatch.infraProvider } : {}),
        };
      }
      return tpl;
    });
    const existingIds = new Set(enrichedExisting.map((t: StageTemplate) => t.id));
    const missingBuiltIns = defaults.stageTemplates.filter((d) => !existingIds.has(d.id));
    const normalizedTemplates =
      enrichedExisting.length > 0
        ? [...enrichedExisting, ...missingBuiltIns]
        : defaults.stageTemplates;

    return {
      ...defaults,
      ...parsed,
      projects: parsed.projects?.length ? parsed.projects : defaults.projects,
      pipelines: parsed.pipelines?.length ? parsed.pipelines : defaults.pipelines,
      templates: parsed.templates?.length ? parsed.templates : defaults.templates,
      stageTemplates: normalizedTemplates,
      jenkinsJobs: parsed.jenkinsJobs || [],
    };
  } catch {
    return getInitialState();
  }
}

export function savePlatformState(state: PlatformState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetPlatformState(): PlatformState {
  const initial = getInitialState();
  savePlatformState(initial);
  return initial;
}
