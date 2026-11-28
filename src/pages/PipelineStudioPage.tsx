import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BookTemplate,
  BookmarkPlus,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Eye,
  GitBranch,
  History,
  MoreVertical,
  Package,
  Play,
  PlugZap,
  Plus,
  Save,
  Settings,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { PipelineCanvas } from '../components/PipelineCanvas';
import { MultibranchParentView } from '../components/MultibranchParentView';
import { BranchLogsTab } from '../components/BranchLogsTab';
import { BranchSonarQubeTab } from '../components/BranchSonarQubeTab';
import { BranchArtifactsTab } from '../components/BranchArtifactsTab';
import { ConfigurationDrawer } from '../components/ConfigurationDrawer';
import { StepPaletteModal } from '../components/StepPaletteModal';
import { AddStageModal } from '../components/AddStageModal';
import { AddStageChoiceModal } from '../components/AddStageChoiceModal';
import { ImportStageTemplateModal } from '../components/ImportStageTemplateModal';
import { StageTemplateEditorModal } from '../components/StageTemplateEditorModal';
import {
  ContextualResourceModal,
  ContextualResourceTab,
} from '../components/ContextualResourceModal';
import { YAMLCodeEditor } from '../components/YAMLCodeEditor';
import { DataTable, DataTableColumn } from '../components/DataTable';
import { StatusBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import {
  APPLICATION_TYPE_METADATA,
  applyInfraDefaultsToStep,
  createEmptyStage,
  createStepFromCatalog,
} from '../data/stepCatalog';
import {
  BranchBuildConfig,
  BranchBuildTool,
  BranchLanguage,
  GeneratedJenkinsfileRecord,
  Pipeline,
  PipelineExecution,
  PipelineStage,
  PipelineStep,
  StageTemplate,
  StageType,
  StepType,
} from '../types/cicd';
import { createId, downloadTextFile, formatDuration, formatRelativeTime } from '../utils/formatters';
import { pipelineToYaml, validateAndParsePipelineYaml } from '../utils/yamlSync';
import {
  generateExecutableJenkinsfile,
  getBuildFileForTool,
  getBuildToolsForLanguage,
  getDefaultsForLanguageTool,
  getPublishMethodForTool,
  getPublishMethodLabel,
  getRuntimeVersionsForLanguage,
} from '../services/jenkinsMultibranchService';

function extractRepoDisplayName(repoUrl?: string, fallback?: string): string {
  if (!repoUrl) return fallback || 'repository';
  const cleaned = repoUrl.trim().replace(/\.git$/i, '').replace(/\/+$/, '');
  const parts = cleaned.split('/');
  return parts[parts.length - 1] || fallback || 'repository';
}

export const PipelineStudioPage: React.FC = () => {
  const { id, '*': branchWildcard } = useParams<{ id: string; '*'?: string }>();
  const [searchParams] = useSearchParams();
  const activeBranch = branchWildcard ? decodeURIComponent(branchWildcard) : undefined;

  const navigate = useNavigate();
  const {
    state,
    activeProject,
    saveAndProvisionPipeline,
    deletePipeline,
    clonePipeline,
    savePipelineAsTemplate,
    upsertStageTemplate,
    reindexMultibranchPipeline,
    openRunModal,
    addToast,
  } = useApp();

  const sourcePipeline = state.pipelines.find((p) => p.id === id) || state.pipelines[0];
  const [draft, setDraft] = useState<Pipeline>(() =>
    JSON.parse(JSON.stringify(sourcePipeline))
  );
  const [yamlText, setYamlText] = useState(() =>
    pipelineToYaml(sourcePipeline, activeBranch)
  );
  const [dirty, setDirty] = useState(false);

  const [studioTab, setStudioTab] = useState<
    'visual' | 'yaml' | 'history' | 'logs' | 'sonarqube' | 'artifacts' | 'settings'
  >('visual');
  const [codePreviewMode, setCodePreviewMode] = useState<'yaml' | 'jenkinsfile'>('yaml');
  const [conflictModalRecords, setConflictModalRecords] = useState<GeneratedJenkinsfileRecord[]>([]);
  const [settingsSubTab, setSettingsSubTab] = useState<
    | 'branch'
    | 'general'
    | 'variables'
    | 'notifications'
    | 'permissions'
    | 'failure'
    | 'execution'
    | 'advanced'
  >('general');

  // Selection state for right-hand ConfigurationDrawer
  const [drawerMode, setDrawerMode] = useState<'stage' | 'step' | null>(null);
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);

  // Modals
  const [stageChoiceModal, setStageChoiceModal] = useState<{
    open: boolean;
    parallelTargetId?: string;
  }>({ open: false });
  const [addStageModal, setAddStageModal] = useState<{
    open: boolean;
    parallelTargetId?: string;
  }>({ open: false });
  const [addStepModal, setAddStepModal] = useState<{
    open: boolean;
    stageId: string;
    parallelWithStepId?: string;
  }>({ open: false, stageId: '' });
  const [saveAsTemplateStage, setSaveAsTemplateStage] = useState<PipelineStage | null>(null);
  const [importTemplateModalOpen, setImportTemplateModalOpen] = useState(false);
  const [resourceModal, setResourceModal] = useState<{
    open: boolean;
    tab: ContextualResourceTab;
  }>({ open: false, tab: 'connectors' });
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  useEffect(() => {
    if (sourcePipeline && sourcePipeline.id !== draft.id) {
      setDraft(JSON.parse(JSON.stringify(sourcePipeline)));
      setYamlText(pipelineToYaml(sourcePipeline, activeBranch));
      setDirty(false);
      setDrawerMode(null);
      setSelectedStageId(null);
      setSelectedStepId(null);
    } else if (
      sourcePipeline &&
      sourcePipeline.id === draft.id &&
      !dirty &&
      sourcePipeline.updatedAt !== draft.updatedAt
    ) {
      setDraft(JSON.parse(JSON.stringify(sourcePipeline)));
      setYamlText(pipelineToYaml(sourcePipeline, activeBranch));
    }
  }, [sourcePipeline, draft.id, dirty, draft.updatedAt, activeBranch]);

  useEffect(() => {
    const requestedTab = searchParams.get('tab');
    if (activeBranch) {
      if (
        requestedTab === 'yaml' ||
        requestedTab === 'history' ||
        requestedTab === 'logs' ||
        requestedTab === 'sonarqube' ||
        requestedTab === 'artifacts'
      ) {
        setStudioTab(requestedTab);
      } else {
        setStudioTab('visual');
      }
      setSettingsSubTab('branch');
    } else {
      setStudioTab('visual');
      setSettingsSubTab('general');
    }
    setDrawerMode(null);
    setSelectedStageId(null);
    setSelectedStepId(null);
    if (sourcePipeline) {
      setYamlText(pipelineToYaml(draft, activeBranch));
    }
  }, [activeBranch, searchParams]);

  if (!sourcePipeline) {
    return (
      <Layout breadcrumbs={[{ label: 'Pipelines', to: '/pipelines' }, { label: 'Not Found' }]}>
        <div className="p-10 text-center">
          <p className="text-sm text-[#8C96AA]">Pipeline not found.</p>
          <button
            type="button"
            onClick={() => navigate('/pipelines')}
            className="mt-4 px-4 py-2 rounded-md bg-[#0278D5] text-xs font-semibold text-white cursor-pointer"
          >
            Back to Pipelines
          </button>
        </div>
      </Layout>
    );
  }

  const isMultibranch = Boolean(draft.multibranchConfig);
  const isParentMultibranchView = isMultibranch && !activeBranch;
  const isBranchWorkspace = Boolean(isMultibranch && activeBranch);

  const activeBranchCfg: BranchBuildConfig | undefined =
    isBranchWorkspace && activeBranch
      ? draft.multibranchConfig?.branchConfigs[activeBranch]
      : undefined;

  const activeStages: PipelineStage[] = useMemo(() => {
    if (isBranchWorkspace) {
      return activeBranchCfg?.stages || [];
    }
    return draft.stages;
  }, [isBranchWorkspace, activeBranchCfg, draft.stages]);

  const effectivePreviewBranch =
    activeBranch ||
    draft.singleBranch ||
    draft.singleBranchRepo?.branch ||
    draft.gitSource?.branch ||
    'main';

  const syncDraft = (next: Pipeline) => {
    setDraft(next);
    setYamlText(pipelineToYaml(next, activeBranch));
    setDirty(true);
  };

  const updateActiveStages = (updater: (prevStages: PipelineStage[]) => PipelineStage[]) => {
    if (isBranchWorkspace && activeBranch && draft.multibranchConfig) {
      const mb = draft.multibranchConfig;
      const bCfg = mb.branchConfigs[activeBranch];
      if (!bCfg) return;
      const nextBranchStages = updater(bCfg.stages || []);
      syncDraft({
        ...draft,
        multibranchConfig: {
          ...mb,
          branchConfigs: {
            ...mb.branchConfigs,
            [activeBranch]: {
              ...bCfg,
              stages: nextBranchStages,
            },
          },
        },
      });
      return;
    }

    syncDraft({
      ...draft,
      stages: updater(draft.stages),
    });
  };

  const updateBranchConfig = (patch: Partial<BranchBuildConfig>) => {
    if (!isBranchWorkspace || !activeBranch || !draft.multibranchConfig) return;
    const mb = draft.multibranchConfig;
    const bCfg = mb.branchConfigs[activeBranch];
    if (!bCfg) return;
    syncDraft({
      ...draft,
      multibranchConfig: {
        ...mb,
        branchConfigs: {
          ...mb.branchConfigs,
          [activeBranch]: {
            ...bCfg,
            ...patch,
          },
        },
      },
    });
  };

  const handleSavePipeline = (confirmedOverwriteBranches: string[] = []) => {
    const targetBranch = isBranchWorkspace ? activeBranch : undefined;

    if (studioTab === 'yaml' && codePreviewMode === 'yaml') {
      const res = validateAndParsePipelineYaml(yamlText, draft, targetBranch);
      if (!res.valid || !res.pipeline) {
        addToast({
          type: 'error',
          title: 'Cannot Save Invalid YAML',
          description: res.errors[0] || 'Check YAML syntax.',
        });
        return;
      }
      const prov = saveAndProvisionPipeline(res.pipeline, confirmedOverwriteBranches, targetBranch);
      setDraft(prov.updatedPipeline);
      setDirty(false);
      if (prov.conflicts.length > 0) setConflictModalRecords(prov.conflicts);
      return;
    }

    const prov = saveAndProvisionPipeline(draft, confirmedOverwriteBranches, targetBranch);
    setDraft(prov.updatedPipeline);
    setDirty(false);
    if (prov.conflicts.length > 0) setConflictModalRecords(prov.conflicts);
  };

  const handleTabSwitch = (nextTab: typeof studioTab) => {
    if (studioTab === 'yaml' && nextTab !== 'yaml') {
      const res = validateAndParsePipelineYaml(
        yamlText,
        draft,
        isBranchWorkspace ? activeBranch : undefined
      );
      if (res.valid && res.pipeline) {
        setDraft(res.pipeline);
      } else {
        addToast({
          type: 'warning',
          title: 'YAML Changes Not Applied',
          description: 'Fix YAML errors before syncing back to Visual view, or Reset YAML.',
        });
      }
    } else if (nextTab === 'yaml') {
      setYamlText(pipelineToYaml(draft, activeBranch));
    }
    setStudioTab(nextTab);
  };

  const handleAddEmptyStage = (params: {
    type: StageType;
    name: string;
    identifier: string;
    description: string;
    tags: string[];
  }) => {
    const { parallelTargetId } = addStageModal;

    updateActiveStages((prevStages) => {
      let nextStages = [...prevStages];
      let pGroupId: string | undefined;

      if (parallelTargetId) {
        const target = nextStages.find(
          (s) => s.id === parallelTargetId || s.parallelGroupId === parallelTargetId
        );
        if (target) {
          pGroupId = target.parallelGroupId || createId('pstage');
          nextStages = nextStages.map((s) =>
            s.id === target.id
              ? { ...s, parallelGroupId: pGroupId, executionStrategy: 'Parallel' }
              : s
          );
        }
      }

      const newStage = createEmptyStage(
        params.type,
        params.name,
        params.identifier,
        params.description,
        pGroupId,
        params.tags
      );
      nextStages.push(newStage);
      return nextStages;
    });

    setDrawerMode(null);
    setSelectedStageId(null);
    setSelectedStepId(null);
  };

  const handleImportStagesFromTemplate = (
    importedStages: PipelineStage[],
    template: StageTemplate,
    mode: 'append' | 'replace' = 'append'
  ) => {
    const { parallelTargetId } = stageChoiceModal;
    const baseAwsDefaults = draft.infraAwsDefaults || draft.multibranchConfig?.infraAwsDefaults;
    const effectiveAwsDefaults = activeBranchCfg
      ? {
          awsAuthMode:
            activeBranchCfg.awsAuthMode ||
            baseAwsDefaults?.awsAuthMode ||
            'jenkins_aws_credentials',
          awsConnectorRef:
            activeBranchCfg.awsConnectorRef ?? baseAwsDefaults?.awsConnectorRef,
          awsCredentialsId:
            activeBranchCfg.awsCredentialsId ?? baseAwsDefaults?.awsCredentialsId,
          awsRegion: activeBranchCfg.awsRegion || baseAwsDefaults?.awsRegion,
          workingDirectory:
            activeBranchCfg.workingDirectory || baseAwsDefaults?.workingDirectory,
          varFileMode: activeBranchCfg.varFileMode || baseAwsDefaults?.varFileMode,
          varFile:
            activeBranchCfg.varFile !== undefined
              ? activeBranchCfg.varFile
              : baseAwsDefaults?.varFile,
        }
      : baseAwsDefaults;
    const repoContext = {
      repoUrl:
        draft.singleBranchRepo?.repoUrl ||
        draft.multibranchConfig?.repoUrl ||
        draft.gitSource?.repoUrl,
      branch: effectivePreviewBranch,
    };

    let stagesToInsert =
      draft.applicationType === 'Infrastructure'
        ? importedStages.map((st) => ({
            ...st,
            steps: st.steps.map((step) =>
              applyInfraDefaultsToStep(step, effectiveAwsDefaults, repoContext)
            ),
          }))
        : importedStages;

    updateActiveStages((prevStages) => {
      if (mode === 'replace') {
        return stagesToInsert;
      }

      let nextStages = [...prevStages];
      if (parallelTargetId && stagesToInsert.length === 1) {
        const target = nextStages.find(
          (s) => s.id === parallelTargetId || s.parallelGroupId === parallelTargetId
        );
        if (target) {
          const pGroupId = target.parallelGroupId || createId('pstage');
          nextStages = nextStages.map((s) =>
            s.id === target.id
              ? { ...s, parallelGroupId: pGroupId, executionStrategy: 'Parallel' }
              : s
          );
          stagesToInsert = [
            {
              ...stagesToInsert[0],
              parallelGroupId: pGroupId,
              executionStrategy: 'Parallel',
            },
          ];
        }
      }

      return [...nextStages, ...stagesToInsert];
    });

    setDrawerMode(null);
    setSelectedStageId(stagesToInsert[0]?.id || null);
    setSelectedStepId(null);
    addToast({
      type: 'success',
      title: `Imported "${template.name}"`,
      description: `${importedStages.length} independent stage(s) populated into ${effectivePreviewBranch}.`,
    });
  };

  const handleRenameStage = (stageId: string, newName: string) => {
    updateActiveStages((prev) =>
      prev.map((s) => (s.id === stageId ? { ...s, name: newName } : s))
    );
  };

  const handleDuplicateStage = (stageId: string) => {
    updateActiveStages((prev) => {
      const idx = prev.findIndex((s) => s.id === stageId);
      if (idx < 0) return prev;
      const source = prev[idx];
      const clonedStage: PipelineStage = {
        ...JSON.parse(JSON.stringify(source)),
        id: createId('stage'),
        name: `${source.name} (Copy)`,
        identifier: `${source.identifier}_copy_${Math.random().toString(36).slice(2, 5)}`,
        parallelGroupId: undefined,
        steps: source.steps.map((st) => ({
          ...JSON.parse(JSON.stringify(st)),
          id: createId('step'),
          identifier: `${st.identifier}_copy_${Math.random().toString(36).slice(2, 5)}`,
        })),
      };
      const next = [...prev];
      next.splice(idx + 1, 0, clonedStage);
      addToast({ type: 'success', title: 'Stage Duplicated', description: clonedStage.name });
      return next;
    });
  };

  const handleDeleteStage = (stageId: string) => {
    updateActiveStages((prev) => prev.filter((s) => s.id !== stageId));
    if (selectedStageId === stageId) {
      setDrawerMode(null);
      setSelectedStageId(null);
      setSelectedStepId(null);
    }
  };

  const handleMoveStage = (stageId: string, dir: -1 | 1) => {
    updateActiveStages((prev) => {
      const idx = prev.findIndex((s) => s.id === stageId);
      const targetIdx = idx + dir;
      if (idx < 0 || targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
      return next;
    });
  };

  const handleReorderStages = (fromStageId: string, toStageId: string) => {
    updateActiveStages((prev) => {
      const next = [...prev];
      const fromIdx = next.findIndex((s) => s.id === fromStageId);
      const toIdx = next.findIndex((s) => s.id === toStageId);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const appendStepToStage = (
    st: PipelineStage,
    newStep: PipelineStep,
    parallelWithStepId?: string
  ): PipelineStage => {
    let steps = [...st.steps];
    if (parallelWithStepId) {
      const target = steps.find((s) => s.id === parallelWithStepId);
      const pgId = target?.parallelGroupId || createId('pstep');
      steps = steps.map((s) =>
        s.id === parallelWithStepId ? { ...s, parallelGroupId: pgId } : s
      );
      newStep.parallelGroupId = pgId;
    }
    steps.push(newStep);
    return { ...st, steps };
  };

  const handleAddStep = (stepType: StepType) => {
    const { stageId, parallelWithStepId } = addStepModal;
    const rawStep = createStepFromCatalog(stepType);
    const newStep = applyInfraDefaultsToStep(
      rawStep,
      draft.infraAwsDefaults || draft.multibranchConfig?.infraAwsDefaults,
      {
        repoUrl:
          draft.singleBranchRepo?.repoUrl ||
          draft.multibranchConfig?.repoUrl ||
          draft.gitSource?.repoUrl,
        branch: effectivePreviewBranch,
      }
    );
    updateActiveStages((prev) =>
      prev.map((st) =>
        st.id === stageId ? appendStepToStage(st, newStep, parallelWithStepId) : st
      )
    );
    setAddStepModal({ open: false, stageId: '' });
    setSelectedStageId(stageId);
    setSelectedStepId(newStep.id);
    setDrawerMode('step');
  };

  const handleDuplicateStep = (stageId: string, stepId: string) => {
    updateActiveStages((prev) =>
      prev.map((st) => {
        if (st.id !== stageId) return st;
        const idx = st.steps.findIndex((s) => s.id === stepId);
        if (idx < 0) return st;
        const source = st.steps[idx];
        const copy: PipelineStep = {
          ...JSON.parse(JSON.stringify(source)),
          id: createId('step'),
          name: `${source.name} (Copy)`,
          identifier: `${source.identifier}_copy_${Math.random().toString(36).slice(2, 5)}`,
          parallelGroupId: undefined,
        };
        const steps = [...st.steps];
        steps.splice(idx + 1, 0, copy);
        return { ...st, steps };
      })
    );
  };

  const handleDeleteStep = (stageId: string, stepId: string) => {
    updateActiveStages((prev) =>
      prev.map((st) =>
        st.id === stageId ? { ...st, steps: st.steps.filter((s) => s.id !== stepId) } : st
      )
    );
    if (selectedStepId === stepId) {
      setDrawerMode(null);
      setSelectedStepId(null);
    }
  };

  const handleReorderSteps = (stageId: string, fromStepId: string, toStepId: string) => {
    updateActiveStages((prev) =>
      prev.map((st) => {
        if (st.id !== stageId) return st;
        const list = [...st.steps];
        const fromIdx = list.findIndex((s) => s.id === fromStepId);
        const toIdx = list.findIndex((s) => s.id === toStepId);
        if (fromIdx < 0 || toIdx < 0) return st;
        const [moved] = list.splice(fromIdx, 1);
        list.splice(toIdx, 0, moved);
        return { ...st, steps: list };
      })
    );
  };

  const activeStage = activeStages.find((s) => s.id === selectedStageId) || null;
  const activeStep = activeStage?.steps.find((s) => s.id === selectedStepId) || null;
  const stepModalStageType: StageType =
    activeStages.find((s) => s.id === addStepModal.stageId)?.type || 'Build';

  // Execution History strictly scoped to the branch in Branch Workspace!
  const scopedExecutions = useMemo(() => {
    return state.executions.filter((e) => {
      if (e.pipelineId !== draft.id) return false;
      if (isBranchWorkspace && activeBranch) {
        return e.branch === activeBranch;
      }
      return true;
    });
  }, [state.executions, draft.id, isBranchWorkspace, activeBranch]);

  const execColumns: DataTableColumn<PipelineExecution>[] = [
    {
      key: 'num',
      header: 'Execution',
      render: (e) => (
        <span className="font-mono font-semibold text-[#38C6F4] tabular-nums">
          #{e.executionNumber}
        </span>
      ),
    },
    { key: 'status', header: 'Status', render: (e) => <StatusBadge status={e.status} /> },
    {
      key: 'branch',
      header: 'Branch',
      render: (e) => <span className="font-mono text-xs text-white">{e.branch}</span>,
    },
    { key: 'triggeredBy', header: 'Triggered By', render: (e) => e.triggeredBy },
    {
      key: 'duration',
      header: 'Duration',
      align: 'right',
      render: (e) => <span className="font-mono tabular-nums">{formatDuration(e.durationMs)}</span>,
    },
    {
      key: 'started',
      header: 'Started',
      align: 'right',
      render: (e) => (
        <span className="tabular-nums text-[#8C96AA]">{formatRelativeTime(e.startedAt)}</span>
      ),
    },
  ];

  const repoDisplayName = extractRepoDisplayName(
    draft.multibranchConfig?.repoUrl || draft.singleBranchRepo?.repoUrl || draft.gitSource?.repoUrl,
    draft.name
  );

  const breadcrumbs = isBranchWorkspace
    ? [
        { label: 'Multibranch Pipeline', to: '/pipelines' },
        { label: repoDisplayName, to: `/studio/${draft.id}` },
        { label: activeBranch! },
      ]
    : isParentMultibranchView
    ? [
        { label: activeProject.name, to: '/' },
        { label: 'Multibranch Pipeline', to: '/pipelines' },
        { label: repoDisplayName },
      ]
    : [
        { label: activeProject.orgName, to: '/' },
        { label: activeProject.name, to: '/' },
        { label: 'Pipelines', to: '/pipelines' },
        { label: draft.name },
      ];

  const nexusConnectors = state.connectors.filter((c) => c.type === 'Nexus');

  return (
    <Layout
      noPadding
      breadcrumbs={breadcrumbs}
      headerActions={
        isParentMultibranchView ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setResourceModal({ open: true, tab: 'connectors' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#2A3144] bg-[#161B26] hover:bg-[#1E2434] text-xs font-medium text-[#D5DAE6] cursor-pointer whitespace-nowrap"
            >
              <PlugZap className="w-3.5 h-3.5 text-[#38C6F4]" />
              <span>Resources</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/stage-templates')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#2A3144] bg-[#161B26] hover:bg-[#1E2434] text-xs font-medium text-[#D5DAE6] cursor-pointer whitespace-nowrap"
            >
              <BookTemplate className="w-3.5 h-3.5 text-[#38C6F4]" />
              <span>Stage Template Library</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {isBranchWorkspace && (
              <button
                type="button"
                onClick={() => navigate(`/studio/${draft.id}`)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#2A3144] bg-[#161B26] hover:bg-[#1E2434] text-xs font-medium text-[#D5DAE6] cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#38C6F4]" />
                <span>All Branches</span>
              </button>
            )}

            <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] text-[#8C96AA] mr-1">
              {dirty ? (
                <span className="text-amber-400">Unsaved changes</span>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Saved {formatRelativeTime(draft.lastSavedAt)}</span>
                </>
              )}
            </span>

            <button
              type="button"
              onClick={() => setImportTemplateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#2A3144] bg-[#161B26] hover:bg-[#1E2434] text-xs font-medium text-[#D5DAE6] cursor-pointer whitespace-nowrap"
            >
              <BookTemplate className="w-3.5 h-3.5 text-[#38C6F4]" />
              <span>Stage Templates</span>
            </button>

            <button
              type="button"
              onClick={() => setResourceModal({ open: true, tab: 'connectors' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#2A3144] bg-[#161B26] hover:bg-[#1E2434] text-xs font-medium text-[#D5DAE6] cursor-pointer whitespace-nowrap"
            >
              <PlugZap className="w-3.5 h-3.5 text-[#38C6F4]" />
              <span>Resources</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabSwitch(studioTab === 'yaml' ? 'visual' : 'yaml')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#2A3144] bg-[#161B26] hover:bg-[#1E2434] text-xs font-medium text-[#D5DAE6] cursor-pointer whitespace-nowrap"
            >
              {studioTab === 'yaml' ? <Eye className="w-3.5 h-3.5" /> : <Code2 className="w-3.5 h-3.5" />}
              <span>{studioTab === 'yaml' ? 'Visual View' : 'Pipeline YAML'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSavePipeline()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md border border-[#2A3144] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-semibold text-white cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[#38C6F4]" />
              <span>Save</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (dirty) {
                  const prov = saveAndProvisionPipeline(
                    draft,
                    [],
                    isBranchWorkspace ? activeBranch : undefined
                  );
                  setDraft(prov.updatedPipeline);
                  setDirty(false);
                  openRunModal(prov.updatedPipeline, activeBranch);
                  return;
                }
                openRunModal(draft, activeBranch);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreMenuOpen((v) => !v)}
                className="p-1.5 rounded-md border border-[#2A3144] bg-[#161B26] hover:bg-[#1E2434] text-[#9BA5BA] hover:text-white cursor-pointer"
                aria-label="More Actions"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
              {moreMenuOpen && (
                <div className="absolute right-0 top-9 z-40 w-48 rounded-md border border-[#2B3347] bg-[#161B26] shadow-xl py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      const cloned = clonePipeline(draft.id);
                      if (cloned) navigate(`/studio/${cloned.id}`);
                    }}
                    className="w-full px-3 py-2 text-left text-xs text-[#D5DAE6] hover:bg-[#1E2434] flex items-center gap-2"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Clone Pipeline</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      savePipelineAsTemplate(
                        draft,
                        draft.pipelineType === 'CI'
                          ? 'CI'
                          : draft.pipelineType === 'CD'
                          ? 'CD'
                          : 'CI/CD'
                      );
                    }}
                    className="w-full px-3 py-2 text-left text-xs text-[#D5DAE6] hover:bg-[#1E2434] flex items-center gap-2"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>Save as Template</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      downloadTextFile(
                        `${draft.identifier}${activeBranch ? `-${activeBranch.replace(/\//g, '-')}` : ''}.yaml`,
                        pipelineToYaml(draft, activeBranch),
                        'text/yaml'
                      );
                    }}
                    className="w-full px-3 py-2 text-left text-xs text-[#D5DAE6] hover:bg-[#1E2434] flex items-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export YAML</span>
                  </button>
                  <div className="my-1 border-t border-[#23293A]" />
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      deletePipeline(draft.id);
                      navigate('/pipelines');
                    }}
                    className="w-full px-3 py-2 text-left text-xs text-rose-400 hover:bg-rose-950/30 flex items-center gap-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Pipeline</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )
      }
    >
      {/* Parent Multibranch Job View (/studio/:id) */}
      {isParentMultibranchView ? (
        <MultibranchParentView
          pipeline={draft}
          jenkinsJob={(state.jenkinsJobs || []).find((j) => j.pipelineId === draft.id)}
          executions={state.executions}
          stageTemplates={state.stageTemplates || []}
          onOpenBranch={(branchName) => {
            const encoded = encodeURIComponent(branchName);
            navigate(`/studio/${draft.id}/branch/${encoded}`);
          }}
          onRunBranch={(branchName) => openRunModal(draft, branchName)}
          onScanBranches={(simBranch) => reindexMultibranchPipeline(draft.id, simBranch)}
          onConfirmOverwrite={(branches) => handleSavePipeline(branches)}
          onOpenTemplateLibrary={() => navigate('/stage-templates')}
          onUpdateBranchConfig={(branchName, patch) => {
            if (!draft.multibranchConfig) return;
            const bCfg = draft.multibranchConfig.branchConfigs[branchName];
            if (!bCfg) return;
            const mergedCfg = { ...bCfg, ...patch };
            const syncedStages =
              draft.applicationType === 'Infrastructure' && mergedCfg.stages.length > 0
                ? mergedCfg.stages.map((st) => ({
                    ...st,
                    steps: st.steps.map((step) =>
                      applyInfraDefaultsToStep(
                        step,
                        {
                          awsAuthMode:
                            mergedCfg.awsAuthMode ||
                            draft.multibranchConfig?.infraAwsDefaults?.awsAuthMode ||
                            'jenkins_aws_credentials',
                          awsConnectorRef:
                            mergedCfg.awsConnectorRef ??
                            draft.multibranchConfig?.infraAwsDefaults?.awsConnectorRef,
                          awsCredentialsId:
                            mergedCfg.awsCredentialsId ??
                            draft.multibranchConfig?.infraAwsDefaults?.awsCredentialsId,
                          awsRegion:
                            mergedCfg.awsRegion ||
                            draft.multibranchConfig?.infraAwsDefaults?.awsRegion,
                          workingDirectory: mergedCfg.workingDirectory,
                          varFileMode: mergedCfg.varFileMode,
                          varFile: mergedCfg.varFile,
                        },
                        {
                          repoUrl: draft.multibranchConfig?.repoUrl,
                          branch: branchName,
                        }
                      )
                    ),
                  }))
                : mergedCfg.stages;
            const nextPipeline: Pipeline = {
              ...draft,
              multibranchConfig: {
                ...draft.multibranchConfig,
                branchConfigs: {
                  ...draft.multibranchConfig.branchConfigs,
                  [branchName]: {
                    ...mergedCfg,
                    stages: syncedStages,
                  },
                },
              },
            };
            const prov = saveAndProvisionPipeline(nextPipeline, [], branchName);
            setDraft(prov.updatedPipeline);
            setDirty(false);
          }}
        />
      ) : (
        <>
          {/* Studio Sub-Header Tabs (Single Branch or Dedicated Branch Workspace) */}
          <div className="px-6 border-b border-[#1F2432] bg-[#10131B] flex items-center justify-between gap-4 shrink-0 overflow-x-auto">
            <div className="flex items-center gap-6">
              {(isBranchWorkspace
                ? draft.applicationType === 'Infrastructure'
                  ? [
                      { id: 'visual', label: 'Visual', Icon: Eye },
                      { id: 'yaml', label: 'YAML / Jenkinsfile', Icon: Code2 },
                      {
                        id: 'history',
                        label: `Execution History (${scopedExecutions.length})`,
                        Icon: History,
                      },
                      { id: 'logs', label: 'Logs', Icon: Terminal },
                    ]
                  : [
                      { id: 'visual', label: 'Visual', Icon: Eye },
                      { id: 'yaml', label: 'YAML / Jenkinsfile', Icon: Code2 },
                      {
                        id: 'history',
                        label: `Execution History (${scopedExecutions.length})`,
                        Icon: History,
                      },
                      { id: 'logs', label: 'Logs', Icon: Terminal },
                      { id: 'sonarqube', label: 'SonarQube Results', Icon: ShieldCheck },
                      { id: 'artifacts', label: 'Artifacts', Icon: Package },
                    ]
                : [
                    { id: 'visual', label: 'Visual', Icon: Eye },
                    { id: 'yaml', label: 'YAML / Jenkinsfile', Icon: Code2 },
                    {
                      id: 'history',
                      label: `Execution History (${scopedExecutions.length})`,
                      Icon: History,
                    },
                    { id: 'settings', label: 'Settings', Icon: Settings },
                  ]
              ).map((t) => {
                const Icon = t.Icon;
                const active = studioTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleTabSwitch(t.id as any)}
                    className={`py-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-[#00ADE4] text-white'
                        : 'border-transparent text-[#8C96AA] hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Detected Build Metadata Strip */}
            <div className="hidden md:flex items-center gap-2 text-[11px] text-[#7B859C] font-mono">
              {isBranchWorkspace && activeBranchCfg ? (
                draft.applicationType === 'Infrastructure' ? (
                  <>
                    <span className="inline-flex items-center gap-1 text-[#38C6F4]">
                      <GitBranch className="w-3 h-3" />
                      <span>{activeBranch}</span>
                    </span>
                    <span>·</span>
                    <span className="text-[#C8D0E0]">
                      {(draft.infraProvider || draft.multibranchConfig?.infraProvider || 'Terraform') === 'Terraform'
                        ? '*.tf (HCL)'
                        : 'template.yaml'}
                    </span>
                    <span>·</span>
                    <span className="text-emerald-400">
                      {draft.infraProvider || draft.multibranchConfig?.infraProvider || 'Terraform'}
                    </span>
                    <span>·</span>
                    <span>{activeBranchCfg.deploymentEnvironment}</span>
                    <span>·</span>
                    <span>{activeStages.length} Stage(s)</span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 text-[#38C6F4]">
                      <GitBranch className="w-3 h-3" />
                      <span>{activeBranch}</span>
                    </span>
                    <span>·</span>
                    <span className="text-[#C8D0E0]">
                      {activeBranchCfg.detectedBuildFile ||
                        getBuildFileForTool(activeBranchCfg.language, activeBranchCfg.buildTool)}
                    </span>
                    <span>·</span>
                    <span className="text-emerald-400">
                      {activeBranchCfg.language} / {activeBranchCfg.buildTool} /{' '}
                      {activeBranchCfg.language === 'Java'
                        ? `JDK ${activeBranchCfg.runtimeVersion}`
                        : activeBranchCfg.runtimeVersion}
                    </span>
                    <span>·</span>
                    <span>{activeBranchCfg.deploymentEnvironment}</span>
                    <span>·</span>
                    <span>{activeStages.length} Stage(s)</span>
                  </>
                )
              ) : (
                <>
                  <span className="text-[#38C6F4]">
                    {APPLICATION_TYPE_METADATA[draft.applicationType || 'WebApplication'].studioTitle}
                  </span>
                  {draft.applicationType === 'Infrastructure' && (
                    <>
                      <span>·</span>
                      <span className="text-emerald-400">
                        {draft.infraProvider || draft.multibranchConfig?.infraProvider || 'Terraform'}
                      </span>
                    </>
                  )}
                  {draft.singleBranch && (
                    <>
                      <span>·</span>
                      <span>Branch: {draft.singleBranch}</span>
                    </>
                  )}
                  <span>·</span>
                  <span>{activeStages.length} Stages</span>
                  <span>·</span>
                  <span>{activeStages.reduce((acc, s) => acc + s.steps.length, 0)} Steps</span>
                  <span>·</span>
                  <span>{draft.store} Store</span>
                </>
              )}
            </div>
          </div>

          {/* Branch Workspace Build Summary Banner */}
          {isBranchWorkspace && activeBranchCfg && studioTab === 'visual' && (
            <div className="px-6 py-2 border-b border-[#1A202D] bg-[#0D111A] flex flex-wrap items-center justify-between gap-3 text-xs">
              {draft.applicationType === 'Infrastructure' ? (
                <div className="flex flex-wrap items-center gap-4 text-[#9BA5BA]">
                  <span>
                    IaC Engine:{' '}
                    <code className="text-emerald-400 font-mono">
                      {draft.infraProvider || draft.multibranchConfig?.infraProvider || 'Terraform'}
                    </code>
                  </span>
                  <span>
                    Template:{' '}
                    <code className="text-white font-mono">
                      {(draft.infraProvider || draft.multibranchConfig?.infraProvider || 'Terraform') === 'Terraform'
                        ? 'main.tf / *.tf'
                        : 'template.yaml'}
                    </code>
                  </span>
                  <span>
                    Flow:{' '}
                    <code className="text-[#38C6F4] font-mono">
                      {(draft.infraProvider || draft.multibranchConfig?.infraProvider || 'Terraform') === 'Terraform'
                        ? 'fmt -> validate -> scan -> plan -> approve -> apply'
                        : 'validate -> package -> scan -> changeset -> approve -> deploy'}
                    </code>
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-4 text-[#9BA5BA]">
                  <span>
                    Detected File:{' '}
                    <code className="text-white font-mono">
                      {activeBranchCfg.detectedBuildFile ||
                        getBuildFileForTool(activeBranchCfg.language, activeBranchCfg.buildTool)}
                    </code>
                  </span>
                  <span>
                    Build:{' '}
                    <code className="text-[#38C6F4] font-mono">{activeBranchCfg.buildCommand}</code>
                  </span>
                  <span>
                    Test:{' '}
                    <code className="text-[#C8D0E0] font-mono">{activeBranchCfg.testCommand}</code>
                  </span>
                </div>
              )}
              <span className="text-[11px] font-mono text-[#7B859C]">
                Env: <span className="text-[#C8D0E0]">{activeBranchCfg.deploymentEnvironment}</span>
              </span>
            </div>
          )}

          {/* Missing Branch Guard */}
          {isBranchWorkspace && !activeBranchCfg ? (
            <div className="flex-1 flex items-center justify-center p-10">
              <div className="text-center space-y-3">
                <p className="text-sm text-[#8C96AA]">
                  Branch "{activeBranch}" is not currently onboarded in this Multibranch Pipeline.
                </p>
                <button
                  type="button"
                  onClick={() => navigate(`/studio/${draft.id}`)}
                  className="px-4 py-2 rounded-md bg-[#0278D5] text-xs font-semibold text-white cursor-pointer"
                >
                  Back to Branch Jobs List
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Visual Tab */}
              {studioTab === 'visual' && (
                <div className="flex-1 flex min-h-0 overflow-hidden">
                  <PipelineCanvas
                    pipeline={draft}
                    stagesOverride={activeStages}
                    stageTemplates={state.stageTemplates || []}
                    emptyDescription={
                      draft.applicationType === 'Infrastructure'
                        ? (draft.infraProvider ||
                            draft.multibranchConfig?.infraProvider ||
                            'Terraform') === 'CloudFormation'
                          ? 'Add CloudFormation stages stage-by-stage (Source Control, Validate, Package, IaC Security, Change Set, Approval, Deploy) or import a saved Infrastructure Stage Template.'
                          : 'Add Terraform stages stage-by-stage (Source Control, Format, Validate, IaC Security, Plan, Approval, Apply, Destroy) or import a saved Infrastructure Stage Template.'
                        : undefined
                    }
                    selectedStageId={selectedStageId}
                    selectedStepId={selectedStepId}
                    onSelectStage={(stage) => {
                      setSelectedStageId(stage.id);
                      setSelectedStepId(null);
                      setDrawerMode('stage');
                    }}
                    onSelectStep={(stage, step) => {
                      setSelectedStageId(stage.id);
                      setSelectedStepId(step.id);
                      setDrawerMode('step');
                    }}
                    onOpenAddStage={(parallelTargetId) =>
                      setStageChoiceModal({ open: true, parallelTargetId })
                    }
                    onRenameStage={handleRenameStage}
                    onDuplicateStage={handleDuplicateStage}
                    onDeleteStage={handleDeleteStage}
                    onMoveStage={handleMoveStage}
                    onReorderStages={handleReorderStages}
                    onOpenAddStep={(stageId, parallelWithStepId) =>
                      setAddStepModal({
                        open: true,
                        stageId,
                        parallelWithStepId,
                      })
                    }
                    onDuplicateStep={handleDuplicateStep}
                    onDeleteStep={handleDeleteStep}
                    onReorderSteps={handleReorderSteps}
                    onSaveStageAsTemplate={(stage) => setSaveAsTemplateStage(stage)}
                  />

                  <ConfigurationDrawer
                    mode={drawerMode}
                    stage={activeStage}
                    step={activeStep}
                    onClose={() => {
                      setDrawerMode(null);
                      setSelectedStepId(null);
                    }}
                    onOpenResources={(tab) => setResourceModal({ open: true, tab })}
                    onSaveStage={(updatedStage) => {
                      updateActiveStages((prev) =>
                        prev.map((s) => (s.id === updatedStage.id ? updatedStage : s))
                      );
                      addToast({
                        type: 'success',
                        title: 'Stage Updated',
                        description: updatedStage.name,
                      });
                    }}
                    onSaveStep={(stageId, updatedStep) => {
                      updateActiveStages((prev) =>
                        prev.map((st) =>
                          st.id === stageId
                            ? {
                                ...st,
                                steps: st.steps.map((s) =>
                                  s.id === updatedStep.id ? updatedStep : s
                                ),
                              }
                            : st
                        )
                      );
                      addToast({
                        type: 'success',
                        title: 'Step Updated',
                        description: updatedStep.name,
                      });
                    }}
                  />
                </div>
              )}

              {/* YAML / Jenkinsfile Tab (Strictly scoped to active branch in Branch Workspace) */}
              {studioTab === 'yaml' && (
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center rounded-md bg-[#121620] border border-[#232836] p-0.5">
                      <button
                        type="button"
                        onClick={() => setCodePreviewMode('yaml')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                          codePreviewMode === 'yaml'
                            ? 'bg-[#0278D5] text-white'
                            : 'text-[#8C96AA] hover:text-white'
                        }`}
                      >
                        Pipeline YAML
                      </button>
                      <button
                        type="button"
                        onClick={() => setCodePreviewMode('jenkinsfile')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                          codePreviewMode === 'jenkinsfile'
                            ? 'bg-[#0278D5] text-white'
                            : 'text-[#8C96AA] hover:text-white'
                        }`}
                      >
                        Generated Jenkinsfile
                      </button>
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <span className="font-mono text-[#38C6F4]">
                        Branch: {effectivePreviewBranch}
                      </span>
                      {codePreviewMode === 'jenkinsfile' && (
                        <span className="text-[#7B859C] font-mono">
                          Auto-generated from {effectivePreviewBranch} stages (read-only)
                        </span>
                      )}
                    </div>
                  </div>

                  {codePreviewMode === 'yaml' ? (
                    <YAMLCodeEditor
                      key={`yaml-${draft.id}-${effectivePreviewBranch}-${yamlText.length}`}
                      value={yamlText}
                      onChange={(val) => {
                        setYamlText(val);
                        setDirty(true);
                      }}
                      onValidate={(val) =>
                        validateAndParsePipelineYaml(
                          val,
                          draft,
                          isBranchWorkspace ? activeBranch : undefined
                        )
                      }
                      onSave={(val) => {
                        const targetBranch = isBranchWorkspace ? activeBranch : undefined;
                        const res = validateAndParsePipelineYaml(val, draft, targetBranch);
                        if (res.valid && res.pipeline) {
                          const prov = saveAndProvisionPipeline(res.pipeline, [], targetBranch);
                          setDraft(prov.updatedPipeline);
                          setDirty(false);
                          if (prov.conflicts.length > 0) setConflictModalRecords(prov.conflicts);
                          return true;
                        }
                        return false;
                      }}
                      onReset={() => {
                        setYamlText(pipelineToYaml(draft, activeBranch));
                        setDirty(false);
                      }}
                      filename={`${draft.identifier}-${effectivePreviewBranch.replace(/\//g, '-')}.yaml`}
                    />
                  ) : (
                    <YAMLCodeEditor
                      key={`jf-${effectivePreviewBranch}-${yamlText.length}-${draft.updatedAt}`}
                      value={generateExecutableJenkinsfile(draft, effectivePreviewBranch)}
                      onChange={() => {}}
                      onValidate={() => ({ valid: true, errors: [] })}
                      language="groovy"
                      readOnly
                      filename={
                        activeBranchCfg?.jenkinsfilePath ||
                        draft.singleBranchRepo?.jenkinsfilePath ||
                        'Jenkinsfile'
                      }
                    />
                  )}
                </div>
              )}

              {/* Execution History Tab (Strictly scoped to branch in Branch Workspace) */}
              {studioTab === 'history' && (
                <div className="flex-1 overflow-y-auto p-6 space-y-3">
                  {isBranchWorkspace && (
                    <div className="text-xs text-[#8C96AA]">
                      Showing builds for branch{' '}
                      <span className="font-mono text-white">{activeBranch}</span>.
                    </div>
                  )}
                  <DataTable
                    data={scopedExecutions}
                    columns={execColumns}
                    rowKey={(e) => e.id}
                    onRowClick={(e) => navigate(`/executions/${e.id}`)}
                    emptyTitle={
                      isBranchWorkspace
                        ? `No builds recorded for branch "${activeBranch}"`
                        : 'No executions recorded for this pipeline'
                    }
                    emptyDescription="Click Run in the top-right toolbar to execute this pipeline."
                  />
                </div>
              )}

              {/* Logs Tab (Strictly scoped to active branch) */}
              {isBranchWorkspace && activeBranch && studioTab === 'logs' && (
                <BranchLogsTab
                  branchName={activeBranch}
                  executions={scopedExecutions}
                  onRunBranch={() => openRunModal(draft, activeBranch)}
                />
              )}

              {/* SonarQube Results Tab (Strictly scoped to active branch) */}
              {isBranchWorkspace && activeBranch && studioTab === 'sonarqube' && (
                <BranchSonarQubeTab
                  branchName={activeBranch}
                  executions={scopedExecutions}
                  pipelineStages={activeStages}
                  onNavigateToExecution={(execId) => navigate(`/executions/${execId}`)}
                />
              )}

              {/* Artifacts Tab (Strictly scoped to active branch) */}
              {isBranchWorkspace && activeBranch && studioTab === 'artifacts' && (
                <BranchArtifactsTab
                  branchName={activeBranch}
                  pipelineId={draft.id}
                  executions={scopedExecutions}
                  globalArtifacts={state.artifacts}
                  onNavigateToExecution={(execId) => navigate(`/executions/${execId}`)}
                />
              )}

              {/* Settings Tab (Single Branch Pipelines only) */}
              {!isBranchWorkspace && studioTab === 'settings' && (
                <div className="flex-1 overflow-y-auto p-6">
                  <div className="max-w-4xl mx-auto flex flex-col md:flex-row gap-6">
                    <div className="w-full md:w-52 shrink-0 space-y-1">
                      {[
                        ...(isBranchWorkspace
                          ? [{ id: 'branch', label: 'Branch Build & Env' }]
                          : []),
                        { id: 'general', label: 'General' },
                        { id: 'variables', label: 'Variables' },
                        { id: 'notifications', label: 'Notifications' },
                        { id: 'permissions', label: 'Permissions' },
                        { id: 'failure', label: 'Failure Strategy' },
                        { id: 'execution', label: 'Execution Strategy' },
                        { id: 'advanced', label: 'Advanced Settings' },
                      ].map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSettingsSubTab(s.id as any)}
                          className={`w-full text-left px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                            settingsSubTab === s.id
                              ? 'bg-[#00ADE4]/15 text-[#38C6F4]'
                              : 'text-[#9BA5BA] hover:text-white hover:bg-[#161B26]'
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex-1 rounded-lg border border-[#232836] bg-[#121620] p-6 space-y-4">
                      {settingsSubTab === 'branch' && isBranchWorkspace && activeBranchCfg && (
                        <>
                          <div className="flex items-center justify-between border-b border-[#1E2332] pb-3">
                            <div>
                              <h3 className="text-sm font-semibold text-white">
                                Branch Build & Runtime Settings ({activeBranch})
                              </h3>
                              <p className="text-xs text-[#8C96AA] mt-0.5">
                                Automatically detected from{' '}
                                <span className="font-mono text-[#C8D0E0]">
                                  {activeBranchCfg.detectedBuildFile ||
                                    getBuildFileForTool(
                                      activeBranchCfg.language,
                                      activeBranchCfg.buildTool
                                    )}
                                </span>
                                . Customize commands, environment variables, and artifact publishing for this branch.
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] text-[#9BA5BA] mb-1">Language</label>
                              <select
                                value={activeBranchCfg.language}
                                onChange={(e) => {
                                  const lang = e.target.value as BranchLanguage;
                                  const tool = getBuildToolsForLanguage(lang)[0];
                                  const defs = getDefaultsForLanguageTool(
                                    lang,
                                    tool,
                                    activeBranchCfg.branch,
                                    draft.name,
                                    draft.multibranchConfig?.containerization.tagStrategy
                                  );
                                  updateBranchConfig({
                                    language: lang,
                                    buildTool: tool,
                                    detectedBuildFile: getBuildFileForTool(lang, tool),
                                    runtimeVersion: defs.runtimeVersion,
                                    buildCommand: defs.buildCommand,
                                    testCommand: defs.testCommand,
                                    artifactPublishing: {
                                      ...activeBranchCfg.artifactPublishing,
                                      method: getPublishMethodForTool(lang, tool),
                                      repositoryName: defs.artifactPublishing.repositoryName,
                                      packaging: defs.artifactPublishing.packaging,
                                    },
                                  });
                                }}
                                className="w-full px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                              >
                                <option value="Java">Java</option>
                                <option value="Python">Python</option>
                                <option value="Node.js">Node.js</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] text-[#9BA5BA] mb-1">Build Tool</label>
                              <select
                                value={activeBranchCfg.buildTool}
                                onChange={(e) => {
                                  const tool = e.target.value as BranchBuildTool;
                                  const defs = getDefaultsForLanguageTool(
                                    activeBranchCfg.language,
                                    tool,
                                    activeBranchCfg.branch,
                                    draft.name,
                                    draft.multibranchConfig?.containerization.tagStrategy
                                  );
                                  updateBranchConfig({
                                    buildTool: tool,
                                    detectedBuildFile: getBuildFileForTool(
                                      activeBranchCfg.language,
                                      tool
                                    ),
                                    buildCommand: defs.buildCommand,
                                    testCommand: defs.testCommand,
                                    artifactPublishing: {
                                      ...activeBranchCfg.artifactPublishing,
                                      method: getPublishMethodForTool(
                                        activeBranchCfg.language,
                                        tool
                                      ),
                                    },
                                  });
                                }}
                                className="w-full px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                              >
                                {getBuildToolsForLanguage(activeBranchCfg.language).map((t) => (
                                  <option key={t} value={t}>
                                    {t}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] text-[#9BA5BA] mb-1">
                                Runtime Version
                              </label>
                              <select
                                value={activeBranchCfg.runtimeVersion}
                                onChange={(e) =>
                                  updateBranchConfig({ runtimeVersion: e.target.value })
                                }
                                className="w-full px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                              >
                                {getRuntimeVersionsForLanguage(activeBranchCfg.language).map((v) => (
                                  <option key={v} value={v}>
                                    {activeBranchCfg.language === 'Java' ? `JDK ${v}` : v}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] text-[#9BA5BA] mb-1">
                                Build Command
                              </label>
                              <input
                                type="text"
                                value={activeBranchCfg.buildCommand}
                                onChange={(e) =>
                                  updateBranchConfig({ buildCommand: e.target.value })
                                }
                                className="w-full px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-[#9BA5BA] mb-1">
                                Test Command
                              </label>
                              <input
                                type="text"
                                value={activeBranchCfg.testCommand}
                                onChange={(e) =>
                                  updateBranchConfig({ testCommand: e.target.value })
                                }
                                className="w-full px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[11px] text-[#9BA5BA] mb-1">
                                Working Directory
                              </label>
                              <input
                                type="text"
                                value={activeBranchCfg.workingDirectory}
                                onChange={(e) =>
                                  updateBranchConfig({ workingDirectory: e.target.value })
                                }
                                className="w-full px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-[#9BA5BA] mb-1">
                                Deployment Environment
                              </label>
                              <select
                                value={activeBranchCfg.deploymentEnvironment}
                                onChange={(e) =>
                                  updateBranchConfig({ deploymentEnvironment: e.target.value })
                                }
                                className="w-full px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                              >
                                {state.environments.map((env) => (
                                  <option key={env.id} value={env.name}>
                                    {env.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] text-[#9BA5BA] mb-1">
                                Jenkinsfile Path
                              </label>
                              <input
                                type="text"
                                value={activeBranchCfg.jenkinsfilePath}
                                onChange={(e) =>
                                  updateBranchConfig({ jenkinsfilePath: e.target.value })
                                }
                                className="w-full px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                              />
                            </div>
                          </div>

                          {/* Branch Environment Variables */}
                          <div className="pt-2 border-t border-[#1E2332] space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-white">
                                Branch Environment Variables
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateBranchConfig({
                                    envVariables: [
                                      ...activeBranchCfg.envVariables,
                                      { key: '', value: '' },
                                    ],
                                  })
                                }
                                className="inline-flex items-center gap-1 text-xs text-[#38C6F4] hover:underline cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Variable</span>
                              </button>
                            </div>
                            {activeBranchCfg.envVariables.map((kv, idx) => (
                              <div key={idx} className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={kv.key}
                                  placeholder="KEY"
                                  onChange={(e) => {
                                    const next = [...activeBranchCfg.envVariables];
                                    next[idx] = { ...next[idx], key: e.target.value };
                                    updateBranchConfig({ envVariables: next });
                                  }}
                                  className="flex-1 px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                                />
                                <input
                                  type="text"
                                  value={kv.value}
                                  placeholder="VALUE"
                                  onChange={(e) => {
                                    const next = [...activeBranchCfg.envVariables];
                                    next[idx] = { ...next[idx], value: e.target.value };
                                    updateBranchConfig({ envVariables: next });
                                  }}
                                  className="flex-1 px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateBranchConfig({
                                      envVariables: activeBranchCfg.envVariables.filter(
                                        (_, i) => i !== idx
                                      ),
                                    })
                                  }
                                  className="p-1.5 text-[#6B768C] hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>

                          {/* Branch Artifact Publishing */}
                          <div className="pt-3 border-t border-[#1E2332] space-y-3">
                            <label className="flex items-center gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={activeBranchCfg.artifactPublishing.enabled}
                                onChange={(e) =>
                                  updateBranchConfig({
                                    artifactPublishing: {
                                      ...activeBranchCfg.artifactPublishing,
                                      enabled: e.target.checked,
                                    },
                                  })
                                }
                              />
                              <span className="text-xs font-semibold text-white">
                                Publish artifacts to Nexus for this branch
                              </span>
                            </label>

                            {activeBranchCfg.artifactPublishing.enabled && (
                              <div className="p-3.5 rounded-md border border-[#242D42] bg-[#0B0E15] space-y-3">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#38C6F4]">
                                  <Package className="w-3.5 h-3.5" />
                                  <span>
                                    {getPublishMethodLabel(
                                      activeBranchCfg.artifactPublishing.method
                                    )}
                                  </span>
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <label className="block text-[11px] text-[#9BA5BA] mb-1">
                                      Nexus Connector
                                    </label>
                                    <select
                                      value={activeBranchCfg.artifactPublishing.connectorRef}
                                      onChange={(e) =>
                                        updateBranchConfig({
                                          artifactPublishing: {
                                            ...activeBranchCfg.artifactPublishing,
                                            connectorRef: e.target.value,
                                          },
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                                    >
                                      {nexusConnectors.length > 0 ? (
                                        nexusConnectors.map((c) => (
                                          <option key={c.id} value={c.identifier}>
                                            {c.name} ({c.identifier})
                                          </option>
                                        ))
                                      ) : (
                                        <option value="nexus_releases">nexus_releases</option>
                                      )}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] text-[#9BA5BA] mb-1">
                                      Repository Name
                                    </label>
                                    <input
                                      type="text"
                                      value={activeBranchCfg.artifactPublishing.repositoryName}
                                      onChange={(e) =>
                                        updateBranchConfig({
                                          artifactPublishing: {
                                            ...activeBranchCfg.artifactPublishing,
                                            repositoryName: e.target.value,
                                          },
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        </>
                      )}

                      {settingsSubTab === 'general' && (
                        <>
                          <h3 className="text-sm font-semibold text-white">
                            General Pipeline Metadata
                          </h3>
                          <div>
                            <label className="block text-xs text-[#C8D0E0] mb-1">
                              Pipeline Name
                            </label>
                            <input
                              type="text"
                              value={draft.name}
                              onChange={(e) => syncDraft({ ...draft, name: e.target.value })}
                              className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-[#C8D0E0] mb-1">
                              Description
                            </label>
                            <textarea
                              rows={3}
                              value={draft.description}
                              onChange={(e) =>
                                syncDraft({ ...draft, description: e.target.value })
                              }
                              className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs text-[#C8D0E0] mb-1">
                              Tags (comma separated)
                            </label>
                            <input
                              type="text"
                              value={draft.tags.join(', ')}
                              onChange={(e) =>
                                syncDraft({
                                  ...draft,
                                  tags: e.target.value
                                    .split(',')
                                    .map((t) => t.trim())
                                    .filter(Boolean),
                                })
                              }
                              className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                            />
                          </div>
                        </>
                      )}

                      {settingsSubTab === 'variables' && (
                        <>
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-white">
                              Pipeline Variables & Secret Refs
                            </h3>
                            <button
                              type="button"
                              onClick={() =>
                                syncDraft({
                                  ...draft,
                                  variables: [
                                    ...draft.variables,
                                    { key: '', value: '', isSecret: false },
                                  ],
                                })
                              }
                              className="inline-flex items-center gap-1 text-xs text-[#38C6F4] hover:underline"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Variable</span>
                            </button>
                          </div>
                          <div className="space-y-2">
                            {draft.variables.map((v, idx) => (
                              <div key={idx} className="flex items-center gap-2">
                                <input
                                  type="text"
                                  placeholder="NAME"
                                  value={v.key}
                                  onChange={(e) => {
                                    const vars = [...draft.variables];
                                    vars[idx] = { ...vars[idx], key: e.target.value };
                                    syncDraft({ ...draft, variables: vars });
                                  }}
                                  className="flex-1 px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                                />
                                <input
                                  type={v.isSecret ? 'password' : 'text'}
                                  placeholder="Value"
                                  value={v.value}
                                  onChange={(e) => {
                                    const vars = [...draft.variables];
                                    vars[idx] = { ...vars[idx], value: e.target.value };
                                    syncDraft({ ...draft, variables: vars });
                                  }}
                                  className="flex-1 px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    syncDraft({
                                      ...draft,
                                      variables: draft.variables.filter((_, i) => i !== idx),
                                    })
                                  }
                                  className="p-1.5 text-[#6B768C] hover:text-rose-400"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </>
                      )}

                      {settingsSubTab === 'notifications' && (
                        <>
                          <h3 className="text-sm font-semibold text-white">
                            Notification Channels
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs text-[#C8D0E0] mb-1">
                                Slack Channel
                              </label>
                              <input
                                type="text"
                                value={draft.settings.notifications.slackChannel}
                                onChange={(e) =>
                                  syncDraft({
                                    ...draft,
                                    settings: {
                                      ...draft.settings,
                                      notifications: {
                                        ...draft.settings.notifications,
                                        slackChannel: e.target.value,
                                      },
                                    },
                                  })
                                }
                                className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-[#C8D0E0] mb-1">
                                Email Recipients
                              </label>
                              <input
                                type="text"
                                value={draft.settings.notifications.emailRecipients}
                                onChange={(e) =>
                                  syncDraft({
                                    ...draft,
                                    settings: {
                                      ...draft.settings,
                                      notifications: {
                                        ...draft.settings.notifications,
                                        emailRecipients: e.target.value,
                                      },
                                    },
                                  })
                                }
                                className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                              />
                            </div>
                          </div>
                          <div className="space-y-2 pt-2">
                            {[
                              ['onSuccess', 'Notify on Pipeline Success'],
                              ['onFailure', 'Notify on Pipeline Failure'],
                              ['onApprovalRequired', 'Notify when Approval Gate is reached'],
                            ].map(([k, lbl]) => (
                              <label key={k} className="flex items-center gap-2 text-xs text-[#D5DAE6]">
                                <input
                                  type="checkbox"
                                  checked={(draft.settings.notifications as any)[k]}
                                  onChange={(e) =>
                                    syncDraft({
                                      ...draft,
                                      settings: {
                                        ...draft.settings,
                                        notifications: {
                                          ...draft.settings.notifications,
                                          [k]: e.target.checked,
                                        },
                                      },
                                    })
                                  }
                                />
                                <span>{lbl}</span>
                              </label>
                            ))}
                          </div>
                        </>
                      )}

                      {settingsSubTab === 'permissions' && (
                        <>
                          <h3 className="text-sm font-semibold text-white">
                            RBAC Execution Permissions
                          </h3>
                          <label className="flex items-center gap-2 text-xs text-[#D5DAE6]">
                            <input
                              type="checkbox"
                              checked={draft.settings.permissions.requireApprovalForProd}
                              onChange={(e) =>
                                syncDraft({
                                  ...draft,
                                  settings: {
                                    ...draft.settings,
                                    permissions: {
                                      ...draft.settings.permissions,
                                      requireApprovalForProd: e.target.checked,
                                    },
                                  },
                                })
                              }
                            />
                            <span>
                              Enforce mandatory approval stage for Production environments
                            </span>
                          </label>
                          <div>
                            <label className="block text-xs text-[#C8D0E0] mb-1">
                              Allowed Executor Roles
                            </label>
                            <input
                              type="text"
                              value={draft.settings.permissions.allowedRoles.join(', ')}
                              onChange={(e) =>
                                syncDraft({
                                  ...draft,
                                  settings: {
                                    ...draft.settings,
                                    permissions: {
                                      ...draft.settings.permissions,
                                      allowedRoles: e.target.value
                                        .split(',')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    },
                                  },
                                })
                              }
                              className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                            />
                          </div>
                        </>
                      )}

                      {settingsSubTab === 'failure' && (
                        <>
                          <h3 className="text-sm font-semibold text-white">
                            Default Pipeline Failure Strategy
                          </h3>
                          <div>
                            <label className="block text-xs text-[#C8D0E0] mb-1">
                              On Unhandled Failure
                            </label>
                            <select
                              value={draft.settings.defaultFailureStrategy.onFailure}
                              onChange={(e) =>
                                syncDraft({
                                  ...draft,
                                  settings: {
                                    ...draft.settings,
                                    defaultFailureStrategy: {
                                      ...draft.settings.defaultFailureStrategy,
                                      onFailure: e.target.value as any,
                                    },
                                  },
                                })
                              }
                              className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                            >
                              <option value="Abort">Abort Pipeline</option>
                              <option value="RollbackStage">Rollback Stage</option>
                              <option value="RollbackPipeline">Rollback Entire Pipeline</option>
                              <option value="ManualIntervention">
                                Pause for Manual Intervention
                              </option>
                            </select>
                          </div>
                        </>
                      )}

                      {settingsSubTab === 'execution' && (
                        <>
                          <h3 className="text-sm font-semibold text-white">
                            Concurrency & Queue Policy
                          </h3>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs text-[#C8D0E0] mb-1">
                                Max Concurrent Runs
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={20}
                                value={draft.settings.maxConcurrency}
                                onChange={(e) =>
                                  syncDraft({
                                    ...draft,
                                    settings: {
                                      ...draft.settings,
                                      maxConcurrency: Number(e.target.value),
                                    },
                                  })
                                }
                                className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-xs text-[#C8D0E0] mb-1">
                                Queue Overflow Strategy
                              </label>
                              <select
                                value={draft.settings.queueOverflowStrategy}
                                onChange={(e) =>
                                  syncDraft({
                                    ...draft,
                                    settings: {
                                      ...draft.settings,
                                      queueOverflowStrategy: e.target.value as any,
                                    },
                                  })
                                }
                                className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                              >
                                <option value="Queue">Queue Excess Runs</option>
                                <option value="AbortOldest">Abort Oldest Running Execution</option>
                                <option value="RejectNew">Reject New Triggers</option>
                              </select>
                            </div>
                          </div>
                        </>
                      )}

                      {settingsSubTab === 'advanced' && (
                        <>
                          <h3 className="text-sm font-semibold text-white">
                            Advanced Timeout & Manual Trigger
                          </h3>
                          <div>
                            <label className="block text-xs text-[#C8D0E0] mb-1">
                              Global Pipeline Timeout
                            </label>
                            <input
                              type="text"
                              value={draft.settings.timeout}
                              onChange={(e) =>
                                syncDraft({
                                  ...draft,
                                  settings: { ...draft.settings, timeout: e.target.value },
                                })
                              }
                              className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                            />
                          </div>
                          <label className="flex items-center gap-2 text-xs text-[#D5DAE6]">
                            <input
                              type="checkbox"
                              checked={draft.settings.allowManualRun}
                              onChange={(e) =>
                                syncDraft({
                                  ...draft,
                                  settings: {
                                    ...draft.settings,
                                    allowManualRun: e.target.checked,
                                  },
                                })
                              }
                            />
                            <span>Allow manual execution from Pipeline Studio</span>
                          </label>
                        </>
                      )}

                      <div className="pt-3 border-t border-[#1E2332] flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleSavePipeline()}
                          className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
                        >
                          {isBranchWorkspace ? 'Save Branch Settings & Sync' : 'Save Pipeline Settings'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Modals */}
      <AddStageChoiceModal
        isOpen={stageChoiceModal.open}
        stageTemplates={state.stageTemplates || []}
        applicationType={draft.applicationType || 'WebApplication'}
        infraProvider={draft.infraProvider || draft.multibranchConfig?.infraProvider || 'Terraform'}
        isParallel={Boolean(stageChoiceModal.parallelTargetId)}
        resolutionContext={{
          appName: draft.name,
          branchName: effectivePreviewBranch,
          buildNumber: String((draft.currentConfigVersion || 0) + 1),
          environment: activeBranchCfg?.deploymentEnvironment || 'Dev Integration',
        }}
        onClose={() => setStageChoiceModal({ open: false })}
        onChooseCreateNew={() =>
          setAddStageModal({ open: true, parallelTargetId: stageChoiceModal.parallelTargetId })
        }
        onImportStagesFromTemplate={(stages, tpl) =>
          handleImportStagesFromTemplate(stages, tpl, 'append')
        }
        onOpenTemplateLibrary={() => navigate('/stage-templates')}
      />

      <ImportStageTemplateModal
        isOpen={importTemplateModalOpen}
        stageTemplates={state.stageTemplates || []}
        branchName={effectivePreviewBranch}
        existingStageCount={activeStages.length}
        applicationType={draft.applicationType || 'WebApplication'}
        infraProvider={draft.infraProvider || draft.multibranchConfig?.infraProvider || 'Terraform'}
        onClose={() => setImportTemplateModalOpen(false)}
        onImportTemplate={handleImportStagesFromTemplate}
        onOpenTemplateLibrary={() => navigate('/stage-templates')}
      />

      <AddStageModal
        isOpen={addStageModal.open}
        applicationType={draft.applicationType || 'WebApplication'}
        infraProvider={draft.infraProvider || draft.multibranchConfig?.infraProvider || 'Terraform'}
        isParallel={Boolean(addStageModal.parallelTargetId)}
        onClose={() => setAddStageModal({ open: false })}
        onAddStage={handleAddEmptyStage}
      />

      <StepPaletteModal
        isOpen={addStepModal.open}
        applicationType={draft.applicationType || 'WebApplication'}
        stageType={stepModalStageType}
        isParallel={Boolean(addStepModal.parallelWithStepId)}
        onClose={() => setAddStepModal({ open: false, stageId: '' })}
        onSelectStep={handleAddStep}
      />

      <StageTemplateEditorModal
        isOpen={Boolean(saveAsTemplateStage)}
        sourceStage={saveAsTemplateStage}
        applicationType={draft.applicationType || 'WebApplication'}
        infraProvider={draft.infraProvider || draft.multibranchConfig?.infraProvider || 'Terraform'}
        onClose={() => setSaveAsTemplateStage(null)}
        onSaveTemplate={(tpl) => upsertStageTemplate(tpl)}
      />

      <ContextualResourceModal
        isOpen={resourceModal.open}
        initialTab={resourceModal.tab}
        onClose={() => setResourceModal({ open: false, tab: 'connectors' })}
      />

      {conflictModalRecords.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">
                Confirm Overwrite of Existing Jenkinsfile
              </h3>
            </div>
            <div className="p-6 space-y-3 text-xs text-[#C8D0E0]">
              <p>
                An existing customer-authored Jenkinsfile was detected on the following branch(es). Our platform never overwrites existing Jenkinsfiles without explicit confirmation:
              </p>
              <div className="space-y-2">
                {conflictModalRecords.map((rec) => (
                  <div
                    key={rec.branch}
                    className="p-3 rounded-md border border-amber-800/40 bg-amber-950/20 font-mono text-[11px]"
                  >
                    <div className="text-white font-semibold">Branch: {rec.branch}</div>
                    <div className="text-amber-300 mt-0.5">Path: {rec.jenkinsfilePath}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConflictModalRecords([])}
                className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
              >
                Skip Conflicting Branch(es)
              </button>
              <button
                type="button"
                onClick={() => {
                  const branches = conflictModalRecords.map((c) => c.branch);
                  setConflictModalRecords([]);
                  handleSavePipeline(branches);
                }}
                className="px-4 py-2 rounded-md bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white cursor-pointer"
              >
                Confirm Overwrite & Push
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};
