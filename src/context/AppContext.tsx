import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ActivityEvent,
  ApplicationType,
  ArtifactItem,
  Connector,
  EnvironmentItem,
  InfraProvider,
  InfrastructureItem,
  KeyValuePair,
  Pipeline,
  PipelineExecution,
  PipelineTemplate,
  RepositoryItem,
  SecretItem,
  StageTemplate,
  TriggerItem,
} from '../types/cicd';
import {
  loadPlatformState,
  PlatformState,
  resetPlatformState,
  savePlatformState,
} from '../services/storageService';
import {
  buildInitialExecution,
  generateBranchArtifactFromStep,
  generateBranchSonarResult,
  generateStepLogs,
} from '../services/executionSimulator';
import {
  generateCommitAndProvisionJenkins,
  getEffectiveBranchStages,
  ProvisioningPipelineResult,
  triggerJenkinsReindex,
} from '../services/jenkinsMultibranchService';
import { cloneStagesForImport, createEmptyStageTemplate } from '../data/stageTemplates';
import { createId, slugifyIdentifier } from '../utils/formatters';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

export interface RunPipelinePayload {
  branch: string;
  commitId: string;
  environment: string;
  namespace: string;
  dryRun: boolean;
  runtimeVariables: KeyValuePair[];
  triggerType?: PipelineExecution['triggerType'];
}

interface AppContextValue {
  state: PlatformState;
  activeProject: PlatformState['projects'][number];
  setActiveProjectId: (projectId: string) => void;
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Global modals
  isCreateWizardOpen: boolean;
  setCreateWizardOpen: (open: boolean) => void;
  runModalPipeline: Pipeline | null;
  runModalBranch: string | null;
  openRunModal: (pipeline: Pipeline, branch?: string) => void;
  closeRunModal: () => void;

  // Pipeline CRUD
  createPipeline: (pipeline: Pipeline) => void;
  updatePipeline: (pipeline: Pipeline) => void;
  saveAndProvisionPipeline: (
    pipeline: Pipeline,
    confirmedOverwriteBranches?: string[],
    targetBranch?: string
  ) => ProvisioningPipelineResult;
  deletePipeline: (pipelineId: string) => void;
  clonePipeline: (pipelineId: string) => Pipeline | null;
  savePipelineAsTemplate: (pipeline: Pipeline, category: PipelineTemplate['category']) => void;
  createStageTemplate: (params: {
    name: string;
    description: string;
    applicationType?: ApplicationType;
    infraProvider?: InfraProvider;
  }) => StageTemplate;
  upsertStageTemplate: (template: StageTemplate) => StageTemplate;
  renameStageTemplate: (templateId: string, name: string, description?: string) => StageTemplate | null;
  duplicateStageTemplate: (templateId: string) => StageTemplate | null;
  deleteStageTemplate: (templateId: string) => void;
  reindexMultibranchPipeline: (pipelineId: string, simulatedNewBranch?: string) => void;

  // Execution engine
  startExecution: (pipeline: Pipeline, payload: RunPipelinePayload) => PipelineExecution;
  abortExecution: (executionId: string) => void;
  approveExecutionStep: (executionId: string, approved: boolean, comment?: string) => void;

  // Resources CRUD
  upsertConnector: (connector: Connector) => void;
  deleteConnector: (connectorId: string) => void;
  upsertSecret: (secret: SecretItem) => void;
  deleteSecret: (secretId: string) => void;
  upsertTrigger: (trigger: TriggerItem) => void;
  deleteTrigger: (triggerId: string) => void;
  upsertEnvironment: (env: EnvironmentItem) => void;
  upsertInfrastructure: (infra: InfrastructureItem) => void;
  deleteInfrastructure: (infraId: string) => void;
  addRepository: (repo: RepositoryItem) => void;
  updateProjectSettings: (projectId: string, patch: Partial<PlatformState['projects'][number]>) => void;
  resetAllData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PlatformState>(() => loadPlatformState());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isCreateWizardOpen, setCreateWizardOpen] = useState(false);
  const [runModalPipeline, setRunModalPipeline] = useState<Pipeline | null>(null);
  const [runModalBranch, setRunModalBranch] = useState<string | null>(null);
  const activeTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    savePlatformState(state);
  }, [state]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = createId('toast');
      setToasts((prev) => [...prev, { ...toast, id }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4200);
    },
    [dismissToast]
  );

  const logActivity = useCallback(
    (action: string, target: string, targetType: ActivityEvent['targetType']) => {
      const event: ActivityEvent = {
        id: createId('act'),
        actor: 'Elena Rostova',
        action,
        target,
        targetType,
        timestamp: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        activities: [event, ...prev.activities].slice(0, 30),
      }));
    },
    []
  );

  const activeProject =
    state.projects.find((p) => p.id === state.activeProjectId) || state.projects[0];

  const setActiveProjectId = useCallback((projectId: string) => {
    setState((prev) => ({ ...prev, activeProjectId: projectId }));
  }, []);

  const createPipeline = useCallback(
    (pipeline: Pipeline) => {
      setState((prev) => ({
        ...prev,
        pipelines: [pipeline, ...prev.pipelines],
      }));
      logActivity(
        pipeline.multibranchConfig ? 'created multibranch pipeline' : 'created pipeline',
        pipeline.name,
        'Pipeline'
      );
      addToast({
        type: 'success',
        title: 'Pipeline Created',
        description: pipeline.multibranchConfig
          ? `Discovered ${pipeline.multibranchConfig.selectedBranches.length} branch job(s). Open any branch to configure its pipeline.`
          : `Compose stages and steps for ${pipeline.name} in Pipeline Studio, then Save to generate Jenkinsfile & Jenkins job.`,
      });
    },
    [addToast, logActivity]
  );

  const updatePipeline = useCallback(
    (pipeline: Pipeline) => {
      const updated = {
        ...pipeline,
        updatedAt: new Date().toISOString(),
        lastSavedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        pipelines: prev.pipelines.map((p) => (p.id === updated.id ? updated : p)),
      }));
      logActivity('saved changes to', updated.name, 'Pipeline');
    },
    [logActivity]
  );

  const saveAndProvisionPipeline = useCallback(
    (
      pipeline: Pipeline,
      confirmedOverwriteBranches: string[] = [],
      targetBranch?: string
    ): ProvisioningPipelineResult => {
      const existingJob = (state.jenkinsJobs || []).find((j) => j.pipelineId === pipeline.id);
      const result = generateCommitAndProvisionJenkins(
        pipeline,
        existingJob,
        confirmedOverwriteBranches,
        targetBranch
      );

      setState((prev) => {
        const nextJobs = (prev.jenkinsJobs || []).some((j) => j.id === result.updatedJob.id)
          ? (prev.jenkinsJobs || []).map((j) =>
              j.id === result.updatedJob.id ? result.updatedJob : j
            )
          : [result.updatedJob, ...(prev.jenkinsJobs || [])];
        return {
          ...prev,
          pipelines: prev.pipelines.map((p) =>
            p.id === result.updatedPipeline.id ? result.updatedPipeline : p
          ),
          jenkinsJobs: nextJobs,
        };
      });

      logActivity(
        targetBranch
          ? `saved v${result.versionCreated} (${targetBranch}) & synced Jenkinsfile for`
          : `saved v${result.versionCreated} & generated Jenkinsfile(s) for`,
        result.updatedPipeline.name,
        'Pipeline'
      );

      if (result.conflicts.length > 0) {
        addToast({
          type: 'warning',
          title: 'Existing Jenkinsfile Conflict Detected',
          description: `Confirmation required before overwriting Jenkinsfile on ${result.conflicts
            .map((c) => c.branch)
            .join(', ')}.`,
        });
      } else {
        addToast({
          type: 'success',
          title: targetBranch
            ? `Saved "${targetBranch}" (v${result.versionCreated}) & Synced Jenkins`
            : `Saved v${result.versionCreated} & Synced Jenkins`,
          description: targetBranch
            ? `Committed Jenkinsfile for ${targetBranch} and indexed under ${result.updatedJob.parentJobName}.`
            : `${result.committedCount} Jenkinsfile(s) committed, ${result.updatedJob.parentJobName} (${result.updatedJob.jobKind}) ready.`,
        });
      }

      return result;
    },
    [addToast, logActivity, state.jenkinsJobs]
  );

  const deletePipeline = useCallback(
    (pipelineId: string) => {
      const target = state.pipelines.find((p) => p.id === pipelineId);
      setState((prev) => ({
        ...prev,
        pipelines: prev.pipelines.filter((p) => p.id !== pipelineId),
        jenkinsJobs: (prev.jenkinsJobs || []).filter((j) => j.pipelineId !== pipelineId),
      }));
      if (target) {
        logActivity('deleted pipeline', target.name, 'Pipeline');
        addToast({ type: 'info', title: 'Pipeline Deleted', description: target.name });
      }
    },
    [addToast, logActivity, state.pipelines]
  );

  const reindexMultibranchPipeline = useCallback(
    (pipelineId: string, simulatedNewBranch?: string) => {
      const target = state.pipelines.find((p) => p.id === pipelineId);
      if (!target || !target.multibranchConfig) return;
      const existingJob = (state.jenkinsJobs || []).find((j) => j.pipelineId === pipelineId);
      const { updatedPipeline, updatedJob, autoOnboardedBranch } = triggerJenkinsReindex(
        target,
        existingJob,
        simulatedNewBranch,
        state.stageTemplates || []
      );

      setState((prev) => ({
        ...prev,
        pipelines: prev.pipelines.map((p) => (p.id === pipelineId ? updatedPipeline : p)),
        jenkinsJobs: (prev.jenkinsJobs || []).some((j) => j.id === updatedJob.id)
          ? (prev.jenkinsJobs || []).map((j) => (j.id === updatedJob.id ? updatedJob : j))
          : [updatedJob, ...(prev.jenkinsJobs || [])],
      }));

      addToast({
        type: 'success',
        title: autoOnboardedBranch
          ? `Discovered & Onboarded "${autoOnboardedBranch}"`
          : 'Repository Re-Indexed',
        description: autoOnboardedBranch
          ? `Detected build config and created Jenkins child job under ${updatedJob.parentJobName}.`
          : `Synced ${updatedJob.childJobs.length} branch job(s) under ${updatedJob.parentJobName}.`,
      });
    },
    [addToast, state.jenkinsJobs, state.pipelines, state.stageTemplates]
  );

  const clonePipeline = useCallback(
    (pipelineId: string): Pipeline | null => {
      const source = state.pipelines.find((p) => p.id === pipelineId);
      if (!source) return null;
      const clonedName = `${source.name}-copy`;
      const cloned: Pipeline = {
        ...JSON.parse(JSON.stringify(source)),
        id: createId('pipe'),
        name: clonedName,
        identifier: slugifyIdentifier(clonedName) + '_' + Math.random().toString(36).slice(2, 5),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastSavedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        pipelines: [cloned, ...prev.pipelines],
      }));
      logActivity('cloned pipeline', cloned.name, 'Pipeline');
      addToast({ type: 'success', title: 'Pipeline Cloned', description: `Created ${cloned.name}` });
      return cloned;
    },
    [addToast, logActivity, state.pipelines]
  );

  const savePipelineAsTemplate = useCallback(
    (pipeline: Pipeline, category: PipelineTemplate['category']) => {
      const template: PipelineTemplate = {
        id: createId('tpl'),
        name: `${pipeline.name} Template`,
        identifier: slugifyIdentifier(`${pipeline.name}_tpl`),
        category,
        description: pipeline.description || `Reusable template derived from ${pipeline.name}.`,
        version: '1.0.0',
        usageCount: 0,
        isBuiltIn: false,
        stages: JSON.parse(JSON.stringify(pipeline.stages)),
        variables: JSON.parse(JSON.stringify(pipeline.variables)),
      };
      setState((prev) => ({
        ...prev,
        templates: [template, ...prev.templates],
      }));
      addToast({
        type: 'success',
        title: 'Template Saved',
        description: `${template.name} is now available in Templates.`,
      });
    },
    [addToast]
  );

  const createStageTemplate = useCallback(
    (params: {
      name: string;
      description: string;
      applicationType?: ApplicationType;
      infraProvider?: InfraProvider;
    }): StageTemplate => {
      const created = createEmptyStageTemplate(params);
      setState((prev) => ({
        ...prev,
        stageTemplates: [created, ...(prev.stageTemplates || [])],
      }));
      logActivity('created stage template', created.name, 'Template');
      addToast({
        type: 'success',
        title: 'Stage Template Created',
        description: `Folder "${created.name}" is ready for adding stages.`,
      });
      return created;
    },
    [addToast, logActivity]
  );

  const upsertStageTemplate = useCallback(
    (template: StageTemplate): StageTemplate => {
      const nowIso = new Date().toISOString();
      const existing = (state.stageTemplates || []).find((t) => t.id === template.id);
      const saved: StageTemplate = existing
        ? {
            ...JSON.parse(JSON.stringify(template)),
            identifier: slugifyIdentifier(template.name),
            updatedAt: nowIso,
          }
        : {
            ...JSON.parse(JSON.stringify(template)),
            identifier: slugifyIdentifier(template.name),
            createdAt: template.createdAt || nowIso,
            updatedAt: nowIso,
          };

      setState((prev) => {
        const list = prev.stageTemplates || [];
        const exists = list.some((t) => t.id === saved.id);
        return {
          ...prev,
          stageTemplates: exists
            ? list.map((t) => (t.id === saved.id ? saved : t))
            : [saved, ...list],
        };
      });

      logActivity(
        existing ? 'updated stage template' : 'saved stage template',
        saved.name,
        'Template'
      );
      addToast({
        type: 'success',
        title: existing ? 'Stage Template Saved' : 'Stage Template Created',
        description: `${saved.name} (${saved.stages.length} stage${saved.stages.length === 1 ? '' : 's'}) saved to Stage Template Library.`,
      });
      return saved;
    },
    [addToast, logActivity, state.stageTemplates]
  );

  const renameStageTemplate = useCallback(
    (templateId: string, name: string, description?: string): StageTemplate | null => {
      const existing = (state.stageTemplates || []).find((t) => t.id === templateId);
      if (!existing || !name.trim()) return null;
      const nowIso = new Date().toISOString();
      const updated: StageTemplate = {
        ...existing,
        name: name.trim(),
        identifier: slugifyIdentifier(name.trim()),
        description: description !== undefined ? description.trim() : existing.description,
        updatedAt: nowIso,
      };
      setState((prev) => ({
        ...prev,
        stageTemplates: (prev.stageTemplates || []).map((t) =>
          t.id === templateId ? updated : t
        ),
      }));
      addToast({
        type: 'success',
        title: 'Stage Template Renamed',
        description: updated.name,
      });
      return updated;
    },
    [addToast, state.stageTemplates]
  );

  const duplicateStageTemplate = useCallback(
    (templateId: string): StageTemplate | null => {
      const source = (state.stageTemplates || []).find((t) => t.id === templateId);
      if (!source) return null;
      const nowIso = new Date().toISOString();
      const copyName = `${source.name} (Copy)`;
      const copy: StageTemplate = {
        ...JSON.parse(JSON.stringify(source)),
        id: createId('stpl'),
        name: copyName,
        identifier: slugifyIdentifier(copyName),
        stages: cloneStagesForImport(source),
        isBuiltIn: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setState((prev) => ({
        ...prev,
        stageTemplates: [copy, ...(prev.stageTemplates || [])],
      }));
      addToast({
        type: 'success',
        title: 'Stage Template Duplicated',
        description: `${copy.name} (${copy.stages.length} stages)`,
      });
      return copy;
    },
    [addToast, state.stageTemplates]
  );

  const deleteStageTemplate = useCallback(
    (templateId: string) => {
      const target = (state.stageTemplates || []).find((t) => t.id === templateId);
      setState((prev) => ({
        ...prev,
        stageTemplates: (prev.stageTemplates || []).filter((t) => t.id !== templateId),
      }));
      if (target) {
        addToast({
          type: 'info',
          title: 'Stage Template Deleted',
          description: target.name,
        });
      }
    },
    [addToast, state.stageTemplates]
  );

  // Live step progression engine
  const driveExecution = useCallback(
    (executionId: string, pipeline: Pipeline, payload: RunPipelinePayload) => {
      if (activeTimersRef.current[executionId]) {
        window.clearInterval(activeTimersRef.current[executionId]);
      }

      const tickMs = payload.dryRun ? 750 : 1250;
      const timer = window.setInterval(() => {
        let shouldStop = false;
        let finishedStatus: 'Success' | 'Failed' | null = null;

        setState((prev) => {
          const exec = prev.executions.find((e) => e.id === executionId);
          if (!exec || exec.status === 'Aborted' || exec.status === 'Success' || exec.status === 'Failed' || exec.status === 'WaitingApproval') {
            shouldStop = true;
            return prev;
          }

          const nextExec: PipelineExecution = JSON.parse(JSON.stringify(exec));
          const elapsed = Date.now() - new Date(nextExec.startedAt).getTime();
          nextExec.durationMs = elapsed;

          let advanced = false;
          for (let sIdx = 0; sIdx < nextExec.stages.length; sIdx++) {
            const stage = nextExec.stages[sIdx];
            if (stage.status === 'Success' || stage.status === 'Skipped') continue;

            if (stage.status === 'Pending') {
              stage.status = 'Running';
              stage.startedAt = new Date().toISOString();
            }

            if (stage.steps.length === 0) {
              stage.status = 'Success';
              stage.endedAt = new Date().toISOString();
              stage.durationMs = 2000;
              advanced = true;
              break;
            }

            for (let stIdx = 0; stIdx < stage.steps.length; stIdx++) {
              const stepRun = stage.steps[stIdx];
              if (stepRun.status === 'Success' || stepRun.status === 'Skipped') continue;

              const effectiveStages = getEffectiveBranchStages(pipeline, payload.branch);
              const origStep = effectiveStages[sIdx]?.steps[stIdx];

              if (stepRun.status === 'Pending') {
                const isApprovalStep =
                  stepRun.stepType === 'ManualApproval' ||
                  stepRun.stepType === 'EnvironmentApproval' ||
                  stepRun.stepType === 'DeploymentApproval';
                if (isApprovalStep && !payload.dryRun) {
                  stepRun.status = 'WaitingApproval';
                  stage.status = 'WaitingApproval';
                  nextExec.status = 'WaitingApproval';
                  stepRun.startedAt = new Date().toISOString();
                  if (origStep) {
                    stepRun.logs = generateStepLogs(
                      origStep,
                      payload.branch,
                      payload.commitId,
                      payload.environment,
                      payload.namespace,
                      payload.dryRun,
                      pipeline
                    );
                  }
                  shouldStop = true;
                  advanced = true;
                  break;
                }

                stepRun.status = 'Running';
                stepRun.startedAt = new Date().toISOString();
                if (origStep) {
                  stepRun.logs = generateStepLogs(
                    origStep,
                    payload.branch,
                    payload.commitId,
                    payload.environment,
                    payload.namespace,
                    payload.dryRun,
                    pipeline
                  ).slice(0, 2);
                }
                advanced = true;
                break;
              }

              let newCatalogArtifact: ArtifactItem | null = null;
              if (stepRun.status === 'Running') {
                stepRun.status = 'Success';
                stepRun.endedAt = new Date().toISOString();
                stepRun.durationMs = payload.dryRun ? 1500 : 3500 + stIdx * 1200;
                if (origStep) {
                  stepRun.logs = generateStepLogs(
                    origStep,
                    payload.branch,
                    payload.commitId,
                    payload.environment,
                    payload.namespace,
                    payload.dryRun,
                    pipeline
                  );
                  const sonar = generateBranchSonarResult(
                    origStep,
                    pipeline,
                    payload.branch,
                    nextExec.id,
                    nextExec.executionNumber
                  );
                  if (sonar) {
                    nextExec.sonarResult = sonar;
                    stepRun.outputs = {
                      qualityGate: sonar.qualityGate,
                      coverage: `${sonar.coverage}%`,
                      bugs: String(sonar.bugs),
                      vulnerabilities: String(sonar.vulnerabilities),
                      codeSmells: String(sonar.codeSmells),
                    };
                  } else {
                    stepRun.outputs = {
                      exitCode: '0',
                      status: 'PASSED',
                      duration: `${Math.round((stepRun.durationMs || 3000) / 1000)}s`,
                    };
                  }
                  const artRes = generateBranchArtifactFromStep(
                    origStep,
                    pipeline,
                    payload.branch,
                    nextExec.id,
                    nextExec.executionNumber
                  );
                  if (artRes) {
                    nextExec.publishedArtifacts = [
                      ...(nextExec.publishedArtifacts || []),
                      artRes.branchArtifact,
                    ];
                    newCatalogArtifact = artRes.catalogArtifact;
                    stepRun.outputs = {
                      ...stepRun.outputs,
                      artifact: `${artRes.branchArtifact.name}:${artRes.branchArtifact.version}`,
                      repository: artRes.branchArtifact.repository,
                    };
                  }
                } else {
                  stepRun.outputs = {
                    exitCode: '0',
                    status: 'PASSED',
                    duration: `${Math.round((stepRun.durationMs || 3000) / 1000)}s`,
                  };
                }

                // If last step in stage
                if (stIdx === stage.steps.length - 1) {
                  stage.status = 'Success';
                  stage.endedAt = new Date().toISOString();
                  stage.durationMs = stage.steps.reduce((acc, s) => acc + (s.durationMs || 0), 0);
                }
                advanced = true;
                if (newCatalogArtifact) {
                  (nextExec as any).__newArtifact = newCatalogArtifact;
                }
                break;
              }
            }

            if (advanced) break;
          }

          if (nextExec.stages.every((st) => st.status === 'Success' || st.status === 'Skipped')) {
            nextExec.status = 'Success';
            nextExec.endedAt = new Date().toISOString();
            shouldStop = true;
            finishedStatus = 'Success';
          }

          const producedArtifact = (nextExec as any).__newArtifact as ArtifactItem | undefined;
          if (producedArtifact) {
            delete (nextExec as any).__newArtifact;
          }

          return {
            ...prev,
            executions: prev.executions.map((e) => (e.id === executionId ? nextExec : e)),
            artifacts: producedArtifact ? [producedArtifact, ...prev.artifacts] : prev.artifacts,
          };
        });

        if (shouldStop) {
          window.clearInterval(timer);
          delete activeTimersRef.current[executionId];
          if (finishedStatus === 'Success') {
            addToast({
              type: 'success',
              title: 'Pipeline Execution Succeeded',
              description: `${pipeline.name} completed all stages cleanly.`,
            });
          }
        }
      }, tickMs);

      activeTimersRef.current[executionId] = timer;
    },
    [addToast]
  );

  const startExecution = useCallback(
    (pipeline: Pipeline, payload: RunPipelinePayload): PipelineExecution => {
      const nextNum =
        state.executions.reduce((max, e) => Math.max(max, e.executionNumber), 248) + 1;
      const jenkinsJob = (state.jenkinsJobs || []).find((j) => j.pipelineId === pipeline.id);
      const exec = buildInitialExecution(pipeline, nextNum, {
        ...payload,
        triggerType: payload.triggerType || 'Manual',
        triggeredBy: 'Elena Rostova',
        jenkinsJob,
      });

      setState((prev) => ({
        ...prev,
        executions: [exec, ...prev.executions],
      }));

      logActivity('started execution #' + nextNum + ' of', pipeline.name, 'Execution');
      addToast({
        type: 'info',
        title: `Execution #${nextNum} Started`,
        description: `Running ${pipeline.name} on ${payload.branch}`,
      });

      driveExecution(exec.id, pipeline, payload);
      return exec;
    },
    [addToast, driveExecution, logActivity, state.executions]
  );

  const abortExecution = useCallback(
    (executionId: string) => {
      if (activeTimersRef.current[executionId]) {
        window.clearInterval(activeTimersRef.current[executionId]);
        delete activeTimersRef.current[executionId];
      }
      setState((prev) => ({
        ...prev,
        executions: prev.executions.map((e) => {
          if (e.id !== executionId) return e;
          return {
            ...e,
            status: 'Aborted',
            endedAt: new Date().toISOString(),
            stages: e.stages.map((st) => ({
              ...st,
              status: st.status === 'Running' || st.status === 'WaitingApproval' ? 'Aborted' : st.status === 'Pending' ? 'Skipped' : st.status,
              steps: st.steps.map((s) => ({
                ...s,
                status: s.status === 'Running' || s.status === 'WaitingApproval' ? 'Aborted' : s.status === 'Pending' ? 'Skipped' : s.status,
              })),
            })),
          };
        }),
      }));
      addToast({ type: 'warning', title: 'Execution Aborted', description: 'Pipeline run was cancelled by user.' });
    },
    [addToast]
  );

  const approveExecutionStep = useCallback(
    (executionId: string, approved: boolean, comment?: string) => {
      const execObj = state.executions.find((e) => e.id === executionId);
      const pipeObj = execObj ? state.pipelines.find((p) => p.id === execObj.pipelineId) : null;

      setState((prev) => ({
        ...prev,
        executions: prev.executions.map((e) => {
          if (e.id !== executionId) return e;
          const copy: PipelineExecution = JSON.parse(JSON.stringify(e));
          for (const st of copy.stages) {
            if (st.status === 'WaitingApproval') {
              for (const s of st.steps) {
                if (s.status === 'WaitingApproval') {
                  s.status = approved ? 'Success' : 'Failed';
                  s.endedAt = new Date().toISOString();
                  s.durationMs = 4000;
                  s.outputs = {
                    decision: approved ? 'Approved' : 'Rejected',
                    reviewer: 'Elena Rostova',
                    comment: comment || (approved ? 'Approved via Pipeline Execution Console' : 'Rejected by reviewer'),
                  };
                  s.logs.push({
                    timestamp: new Date().toTimeString().slice(0, 8),
                    level: approved ? 'SUCCESS' : 'ERROR',
                    message: approved
                      ? `Approved by Elena Rostova. Resuming downstream stages...`
                      : `Rejected by Elena Rostova. Aborting downstream stages.`,
                  });
                }
              }
              st.status = approved ? 'Success' : 'Failed';
              st.endedAt = new Date().toISOString();
            }
          }
          if (approved) {
            copy.status = 'Running';
          } else {
            copy.status = 'Failed';
            copy.endedAt = new Date().toISOString();
          }
          return copy;
        }),
      }));

      if (approved && execObj && pipeObj) {
        addToast({ type: 'success', title: 'Stage Approved', description: 'Resuming pipeline execution.' });
        driveExecution(executionId, pipeObj, {
          branch: execObj.branch,
          commitId: execObj.commitId,
          environment: execObj.environment,
          namespace: execObj.namespace,
          dryRun: execObj.dryRun,
          runtimeVariables: execObj.runtimeVariables,
          triggerType: execObj.triggerType,
        });
      } else if (!approved) {
        addToast({ type: 'error', title: 'Approval Rejected', description: 'Pipeline execution stopped.' });
      }
    },
    [addToast, driveExecution, state.executions, state.pipelines]
  );

  const upsertConnector = useCallback(
    (connector: Connector) => {
      setState((prev) => {
        const exists = prev.connectors.some((c) => c.id === connector.id);
        return {
          ...prev,
          connectors: exists
            ? prev.connectors.map((c) => (c.id === connector.id ? connector : c))
            : [connector, ...prev.connectors],
        };
      });
      logActivity('configured connector', connector.name, 'Connector');
      addToast({ type: 'success', title: 'Connector Saved', description: `${connector.name} (${connector.type})` });
    },
    [addToast, logActivity]
  );

  const deleteConnector = useCallback(
    (connectorId: string) => {
      setState((prev) => ({
        ...prev,
        connectors: prev.connectors.filter((c) => c.id !== connectorId),
      }));
      addToast({ type: 'info', title: 'Connector Removed' });
    },
    [addToast]
  );

  const upsertSecret = useCallback(
    (secret: SecretItem) => {
      setState((prev) => {
        const exists = prev.secrets.some((s) => s.id === secret.id);
        return {
          ...prev,
          secrets: exists
            ? prev.secrets.map((s) => (s.id === secret.id ? secret : s))
            : [secret, ...prev.secrets],
        };
      });
      logActivity('updated secret', secret.identifier, 'Secret');
      addToast({ type: 'success', title: 'Secret Saved', description: secret.name });
    },
    [addToast, logActivity]
  );

  const deleteSecret = useCallback(
    (secretId: string) => {
      setState((prev) => ({
        ...prev,
        secrets: prev.secrets.filter((s) => s.id !== secretId),
      }));
      addToast({ type: 'info', title: 'Secret Deleted' });
    },
    [addToast]
  );

  const upsertTrigger = useCallback(
    (trigger: TriggerItem) => {
      setState((prev) => {
        const exists = prev.triggers.some((t) => t.id === trigger.id);
        return {
          ...prev,
          triggers: exists
            ? prev.triggers.map((t) => (t.id === trigger.id ? trigger : t))
            : [trigger, ...prev.triggers],
        };
      });
      logActivity('updated trigger', trigger.name, 'Trigger');
      addToast({ type: 'success', title: 'Trigger Saved', description: trigger.name });
    },
    [addToast, logActivity]
  );

  const deleteTrigger = useCallback(
    (triggerId: string) => {
      setState((prev) => ({
        ...prev,
        triggers: prev.triggers.filter((t) => t.id !== triggerId),
      }));
      addToast({ type: 'info', title: 'Trigger Deleted' });
    },
    [addToast]
  );

  const upsertEnvironment = useCallback(
    (env: EnvironmentItem) => {
      setState((prev) => {
        const exists = prev.environments.some((e) => e.id === env.id);
        return {
          ...prev,
          environments: exists
            ? prev.environments.map((e) => (e.id === env.id ? env : e))
            : [...prev.environments, env],
        };
      });
      addToast({ type: 'success', title: 'Environment Saved', description: env.name });
    },
    [addToast]
  );

  const upsertInfrastructure = useCallback(
    (infra: InfrastructureItem) => {
      setState((prev) => {
        const exists = prev.infrastructures.some((i) => i.id === infra.id);
        return {
          ...prev,
          infrastructures: exists
            ? prev.infrastructures.map((i) => (i.id === infra.id ? infra : i))
            : [infra, ...prev.infrastructures],
        };
      });
      logActivity('configured infrastructure', infra.name, 'Infrastructure');
      addToast({ type: 'success', title: 'Infrastructure Saved', description: infra.name });
    },
    [addToast, logActivity]
  );

  const deleteInfrastructure = useCallback(
    (infraId: string) => {
      setState((prev) => ({
        ...prev,
        infrastructures: prev.infrastructures.filter((i) => i.id !== infraId),
      }));
      addToast({ type: 'info', title: 'Infrastructure Deleted' });
    },
    [addToast]
  );

  const addRepository = useCallback(
    (repo: RepositoryItem) => {
      setState((prev) => ({
        ...prev,
        repositories: [repo, ...prev.repositories],
      }));
      addToast({ type: 'success', title: 'Repository Connected', description: repo.fullName });
    },
    [addToast]
  );

  const updateProjectSettings = useCallback(
    (projectId: string, patch: Partial<PlatformState['projects'][number]>) => {
      setState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === projectId ? { ...p, ...patch } : p)),
      }));
      addToast({ type: 'success', title: 'Project Settings Saved' });
    },
    [addToast]
  );

  const resetAllData = useCallback(() => {
    Object.values(activeTimersRef.current).forEach((t) => window.clearInterval(t));
    activeTimersRef.current = {};
    setState(resetPlatformState());
    addToast({ type: 'info', title: 'Workspace Reset', description: 'Restored default CI/CD platform seed data.' });
  }, [addToast]);

  return (
    <AppContext.Provider
      value={{
        state,
        activeProject,
        setActiveProjectId,
        toasts,
        addToast,
        dismissToast,
        isCreateWizardOpen,
        setCreateWizardOpen,
        runModalPipeline,
        runModalBranch,
        openRunModal: (p, branch) => {
          setRunModalPipeline(p);
          setRunModalBranch(branch || null);
        },
        closeRunModal: () => {
          setRunModalPipeline(null);
          setRunModalBranch(null);
        },
        createPipeline,
        updatePipeline,
        saveAndProvisionPipeline,
        deletePipeline,
        clonePipeline,
        savePipelineAsTemplate,
        createStageTemplate,
        upsertStageTemplate,
        renameStageTemplate,
        duplicateStageTemplate,
        deleteStageTemplate,
        reindexMultibranchPipeline,
        startExecution,
        abortExecution,
        approveExecutionStep,
        upsertConnector,
        deleteConnector,
        upsertSecret,
        deleteSecret,
        upsertTrigger,
        deleteTrigger,
        upsertEnvironment,
        upsertInfrastructure,
        deleteInfrastructure,
        addRepository,
        updateProjectSettings,
        resetAllData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
