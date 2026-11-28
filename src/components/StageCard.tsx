import React, { useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpCircle,
  BookmarkPlus,
  Box,
  Brain,
  CheckCircle2,
  CheckSquare,
  Cloud,
  Code2,
  Container,
  Copy,
  Cpu,
  Database,
  FileCheck2,
  GitBranch,
  GripHorizontal,
  Hammer,
  Layers,
  Package,
  PackageCheck,
  Pencil,
  Play,
  Plus,
  Rocket,
  Server,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { STAGE_METADATA } from '../data/stepCatalog';
import { PipelineStage, PipelineStep, StageTemplate, StageType } from '../types/cicd';
import { StepCard } from './StepCard';

interface StageCardProps {
  stage: PipelineStage;
  stageIndex: number;
  totalStages: number;
  isSelected: boolean;
  selectedStepId: string | null;
  onSelectStage: () => void;
  onRenameStage: (newName: string) => void;
  onDuplicateStage: () => void;
  onDeleteStage: () => void;
  onMoveStage: (direction: -1 | 1) => void;
  onStageDragStart: (e: React.DragEvent) => void;
  onStageDragOver: (e: React.DragEvent) => void;
  onStageDrop: (e: React.DragEvent) => void;
  onSelectStep: (step: PipelineStep) => void;
  onAddStep: (parallelWithStepId?: string) => void;
  onDuplicateStep: (stepId: string) => void;
  onDeleteStep: (stepId: string) => void;
  onReorderSteps: (fromStepId: string, toStepId: string) => void;
  stageTemplates?: StageTemplate[];
  onUpgradeTemplate?: () => void;
  onSaveAsTemplate?: () => void;
}

function getStageBadgeInfo(type: StageType) {
  const label = `${STAGE_METADATA[type]?.label || type} Stage`;
  switch (type) {
    case 'Build':
      return { Icon: Hammer, label, accent: 'text-sky-400' };
    case 'Security':
      return { Icon: ShieldAlert, label, accent: 'text-amber-400' };
    case 'ArtifactManagement':
      return { Icon: Box, label, accent: 'text-indigo-400' };
    case 'Containerization':
      return { Icon: Container, label, accent: 'text-cyan-400' };
    case 'Deployment':
      return { Icon: Rocket, label, accent: 'text-emerald-400' };
    case 'Approval':
      return { Icon: CheckSquare, label, accent: 'text-orange-400' };
    case 'SourceControl':
      return { Icon: GitBranch, label, accent: 'text-sky-400' };
    case 'TerraformFormat':
      return { Icon: Code2, label, accent: 'text-emerald-400' };
    case 'TerraformValidate':
      return { Icon: FileCheck2, label, accent: 'text-teal-400' };
    case 'TerraformPlan':
      return { Icon: Layers, label, accent: 'text-sky-400' };
    case 'TerraformApply':
      return { Icon: Play, label, accent: 'text-emerald-400' };
    case 'TerraformDestroy':
      return { Icon: Trash2, label, accent: 'text-rose-400' };
    case 'CloudFormationValidate':
      return { Icon: FileCheck2, label, accent: 'text-amber-400' };
    case 'CloudFormationPackage':
      return { Icon: Package, label, accent: 'text-sky-400' };
    case 'CloudFormationChangeSet':
      return { Icon: Layers, label, accent: 'text-cyan-400' };
    case 'CloudFormationDeploy':
      return { Icon: Cloud, label, accent: 'text-emerald-400' };
    case 'CloudFormationDelete':
      return { Icon: Trash2, label, accent: 'text-rose-400' };
    case 'InfrastructureProvisioning':
      return { Icon: Cpu, label, accent: 'text-emerald-400' };
    case 'ConfigurationManagement':
      return { Icon: Layers, label, accent: 'text-cyan-400' };
    case 'InfrastructureSecurity':
      return { Icon: ShieldCheck, label, accent: 'text-amber-400' };
    case 'Validation':
      return { Icon: CheckCircle2, label, accent: 'text-teal-400' };
    case 'InfrastructureDeployment':
      return { Icon: Server, label, accent: 'text-indigo-400' };
    case 'ModelAcquisition':
      return { Icon: Sparkles, label, accent: 'text-violet-400' };
    case 'ModelValidation':
      return { Icon: Activity, label, accent: 'text-teal-400' };
    case 'ModelPackaging':
      return { Icon: PackageCheck, label, accent: 'text-indigo-400' };
    case 'ModelServing':
      return { Icon: Rocket, label, accent: 'text-emerald-400' };
    case 'DataEngineering':
      return { Icon: Database, label, accent: 'text-sky-400' };
    case 'ModelTraining':
      return { Icon: Brain, label, accent: 'text-amber-400' };
    case 'ModelRegistry':
      return { Icon: PackageCheck, label, accent: 'text-indigo-400' };
    case 'ModelDeployment':
      return { Icon: Rocket, label, accent: 'text-emerald-400' };
    default:
      return { Icon: Wrench, label, accent: 'text-slate-300' };
  }
}

export const StageCard: React.FC<StageCardProps> = ({
  stage,
  stageIndex,
  totalStages,
  isSelected,
  selectedStepId,
  onSelectStage,
  onRenameStage,
  onDuplicateStage,
  onDeleteStage,
  onMoveStage,
  onStageDragStart,
  onStageDragOver,
  onStageDrop,
  onSelectStep,
  onAddStep,
  onDuplicateStep,
  onDeleteStep,
  onReorderSteps,
  stageTemplates = [],
  onUpgradeTemplate,
  onSaveAsTemplate,
}) => {
  const [draggedStepId, setDraggedStepId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(stage.name);
  const { Icon, label, accent } = getStageBadgeInfo(stage.type);
  const matchedTemplate = stage.templateRef
    ? stageTemplates.find((t) => t.id === stage.templateRef?.templateId)
    : undefined;
  const hasTemplateUpdate = false;

  // Group steps sequentially or into parallel blocks
  const stepBlocks: Array<{ parallel: boolean; steps: PipelineStep[] }> = [];
  const seenGroups = new Set<string>();

  stage.steps.forEach((step) => {
    if (step.parallelGroupId) {
      if (seenGroups.has(step.parallelGroupId)) return;
      seenGroups.add(step.parallelGroupId);
      stepBlocks.push({
        parallel: true,
        steps: stage.steps.filter((s) => s.parallelGroupId === step.parallelGroupId),
      });
    } else {
      stepBlocks.push({ parallel: false, steps: [step] });
    }
  });

  const commitRename = () => {
    setEditingName(false);
    if (nameDraft.trim() && nameDraft.trim() !== stage.name) {
      onRenameStage(nameDraft.trim());
    } else {
      setNameDraft(stage.name);
    }
  };

  return (
    <div
      draggable
      onDragStart={onStageDragStart}
      onDragOver={onStageDragOver}
      onDrop={onStageDrop}
      onClick={onSelectStage}
      className={`w-[328px] shrink-0 rounded-xl border transition-all flex flex-col ${
        isSelected
          ? 'border-[#00ADE4] bg-[#131823] shadow-[0_0_0_1px_rgba(0,173,228,0.35)]'
          : 'border-[#23293A] bg-[#11151E] hover:border-[#323B52]'
      }`}
    >
      {/* Stage Header */}
      <div className="px-4 py-3 border-b border-[#1E2433] bg-[#141925] rounded-t-xl flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] font-medium mb-0.5">
            <span
              className="text-[#4E5971] hover:text-[#9BA5BA] cursor-grab active:cursor-grabbing"
              title="Drag stage to reorder"
            >
              <GripHorizontal className="w-3.5 h-3.5" />
            </span>
            <Icon className={`w-3.5 h-3.5 ${accent}`} />
            <span className={accent}>{label}</span>
            {stage.conditionalExecution.conditionType !== 'OnSuccess' && (
              <>
                <span className="text-[#4B5468]" aria-hidden="true">·</span>
                <span className="text-amber-400">{stage.conditionalExecution.conditionType}</span>
              </>
            )}
          </div>

          {editingName ? (
            <input
              type="text"
              value={nameDraft}
              autoFocus
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') {
                  setNameDraft(stage.name);
                  setEditingName(false);
                }
              }}
              className="w-full px-2 py-0.5 rounded bg-[#0B0D12] border border-[#00ADE4] text-sm font-semibold text-white focus:outline-none"
            />
          ) : (
            <div className="flex items-center gap-1.5 group/title">
              <h3 className="text-sm font-semibold text-white truncate">{stage.name}</h3>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setNameDraft(stage.name);
                  setEditingName(true);
                }}
                className="opacity-0 group-hover/title:opacity-100 p-0.5 text-[#7B859C] hover:text-white transition-opacity"
                title="Rename stage"
              >
                <Pencil className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {stageIndex > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoveStage(-1);
              }}
              className="p-1 rounded text-[#7B859C] hover:text-white hover:bg-[#1E2535]"
              title="Move stage left"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}
          {stageIndex < totalStages - 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoveStage(1);
              }}
              className="p-1 rounded text-[#7B859C] hover:text-white hover:bg-[#1E2535]"
              title="Move stage right"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {onSaveAsTemplate && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSaveAsTemplate();
              }}
              className="p-1 rounded text-[#7B859C] hover:text-emerald-400 hover:bg-[#1E2535]"
              title="Save as Stage Template"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDuplicateStage();
            }}
            className="p-1 rounded text-[#7B859C] hover:text-[#38C6F4] hover:bg-[#1E2535]"
            title="Duplicate stage"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectStage();
            }}
            className="p-1 rounded text-[#7B859C] hover:text-[#38C6F4] hover:bg-[#1E2535]"
            title="Configure stage"
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteStage();
            }}
            className="p-1 rounded text-[#7B859C] hover:text-rose-400 hover:bg-[#1E2535]"
            title="Delete stage"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Stage Sub-meta */}
      <div className="px-4 py-1.5 border-b border-[#1A202D] bg-[#0F131B] text-[11px] text-[#7B859C] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono truncate">{stage.identifier}</span>
          {stage.templateRef && (
            <span className="text-[10px] font-mono text-emerald-400 shrink-0">
              · tpl v{stage.templateRef.templateVersion}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {hasTemplateUpdate && matchedTemplate && onUpgradeTemplate && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUpgradeTemplate();
              }}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
              title={`Upgrade stage from Template`}
            >
              <ArrowUpCircle className="w-3 h-3" />
              <span>Update Stage</span>
            </button>
          )}
          <span className="tabular-nums">{stage.steps.length} step(s)</span>
        </div>
        {stage.tags && stage.tags.length > 0 && (
          <div className="w-full flex flex-wrap gap-1 pt-0.5">
            {stage.tags.map((tag) => (
              <span
                key={tag}
                className="px-1.5 py-0.5 rounded bg-[#182032] border border-[#28334C] text-[10px] font-mono text-[#38C6F4]"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Steps Flow */}
      <div className="p-3.5 space-y-2.5">
        {stepBlocks.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#2A3246] py-5 px-3 text-center">
            <p className="text-xs text-[#7B859C]">
              No steps yet. Add a {STAGE_METADATA[stage.type]?.label.toLowerCase()} step below.
            </p>
          </div>
        ) : (
          stepBlocks.map((block, bIdx) => (
            <React.Fragment key={bIdx}>
              {bIdx > 0 && (
                <div className="flex justify-center">
                  <div className="w-px h-3 bg-[#2B3347]" />
                </div>
              )}

              {block.parallel ? (
                <div className="rounded-lg border border-dashed border-[#2D3852] bg-[#0D111A] p-2 space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[10px] font-medium text-[#38C6F4]">
                      Parallel Execution ({block.steps.length})
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddStep(block.steps[0].id);
                      }}
                      className="text-[10px] text-[#8C96AA] hover:text-white"
                    >
                      + Parallel Step
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {block.steps.map((s) => (
                      <StepCard
                        key={s.id}
                        step={s}
                        selected={selectedStepId === s.id}
                        onSelect={() => onSelectStep(s)}
                        onDuplicate={() => onDuplicateStep(s.id)}
                        onDelete={() => onDeleteStep(s.id)}
                        onDragStart={(e) => {
                          setDraggedStepId(s.id);
                          e.dataTransfer.setData('application/x-step-id', s.id);
                        }}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const sourceId =
                            draggedStepId || e.dataTransfer.getData('application/x-step-id');
                          if (sourceId && sourceId !== s.id) {
                            onReorderSteps(sourceId, s.id);
                          }
                          setDraggedStepId(null);
                        }}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="relative group/stepwrap">
                  <StepCard
                    step={block.steps[0]}
                    selected={selectedStepId === block.steps[0].id}
                    onSelect={() => onSelectStep(block.steps[0])}
                    onDuplicate={() => onDuplicateStep(block.steps[0].id)}
                    onDelete={() => onDeleteStep(block.steps[0].id)}
                    onDragStart={(e) => {
                      setDraggedStepId(block.steps[0].id);
                      e.dataTransfer.setData('application/x-step-id', block.steps[0].id);
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const sourceId =
                        draggedStepId || e.dataTransfer.getData('application/x-step-id');
                      if (sourceId && sourceId !== block.steps[0].id) {
                        onReorderSteps(sourceId, block.steps[0].id);
                      }
                      setDraggedStepId(null);
                    }}
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddStep(block.steps[0].id);
                    }}
                    className="opacity-0 group-hover/stepwrap:opacity-100 mt-1 text-[10px] text-[#6B768C] hover:text-[#38C6F4] transition-opacity flex items-center gap-1 mx-auto"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>Run step in parallel</span>
                  </button>
                </div>
              )}
            </React.Fragment>
          ))
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAddStep();
          }}
          className="w-full py-2 rounded-md border border-dashed border-[#2C3449] hover:border-[#00ADE4] hover:bg-[#00ADE4]/8 text-xs font-medium text-[#8C96AA] hover:text-[#38C6F4] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Step</span>
        </button>
      </div>
    </div>
  );
};
