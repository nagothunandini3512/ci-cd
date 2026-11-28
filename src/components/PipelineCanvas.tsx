import React, { useState } from 'react';
import { ArrowRight, Flag, Layers, Play, Plus } from 'lucide-react';
import { Pipeline, PipelineStage, PipelineStep, StageTemplate } from '../types/cicd';
import { StageCard } from './StageCard';

interface PipelineCanvasProps {
  pipeline?: Pipeline;
  stagesOverride?: PipelineStage[];
  stageTemplates?: StageTemplate[];
  emptyTitle?: string;
  emptyDescription?: string;
  addStageLabel?: string;
  selectedStageId: string | null;
  selectedStepId: string | null;
  onSelectStage: (stage: PipelineStage) => void;
  onSelectStep: (stage: PipelineStage, step: PipelineStep) => void;
  onOpenAddStage: (parallelGroupId?: string) => void;
  onRenameStage: (stageId: string, newName: string) => void;
  onDuplicateStage: (stageId: string) => void;
  onDeleteStage: (stageId: string) => void;
  onMoveStage: (stageId: string, direction: -1 | 1) => void;
  onReorderStages: (fromStageId: string, toStageId: string) => void;
  onOpenAddStep: (stageId: string, parallelWithStepId?: string) => void;
  onDuplicateStep: (stageId: string, stepId: string) => void;
  onDeleteStep: (stageId: string, stepId: string) => void;
  onReorderSteps: (stageId: string, fromStepId: string, toStepId: string) => void;
  onUpgradeStageTemplate?: (stageId: string) => void;
  onSaveStageAsTemplate?: (stage: PipelineStage) => void;
}

export const PipelineCanvas: React.FC<PipelineCanvasProps> = ({
  pipeline,
  stagesOverride,
  stageTemplates = [],
  emptyTitle = 'Empty Pipeline',
  emptyDescription = 'Your pipeline is empty. Start building your pipeline by adding your first stage.',
  addStageLabel = 'Add Stage',
  selectedStageId,
  selectedStepId,
  onSelectStage,
  onSelectStep,
  onOpenAddStage,
  onRenameStage,
  onDuplicateStage,
  onDeleteStage,
  onMoveStage,
  onReorderStages,
  onOpenAddStep,
  onDuplicateStep,
  onDeleteStep,
  onReorderSteps,
  onUpgradeStageTemplate,
  onSaveStageAsTemplate,
}) => {
  const [draggedStageId, setDraggedStageId] = useState<string | null>(null);
  const stagesList = stagesOverride ?? pipeline?.stages ?? [];

  const stageColumns: Array<{ parallelGroupId?: string; stages: PipelineStage[] }> = [];
  const seenParallelStages = new Set<string>();

  stagesList.forEach((stage) => {
    if (stage.parallelGroupId) {
      if (seenParallelStages.has(stage.parallelGroupId)) return;
      seenParallelStages.add(stage.parallelGroupId);
      stageColumns.push({
        parallelGroupId: stage.parallelGroupId,
        stages: stagesList.filter((s) => s.parallelGroupId === stage.parallelGroupId),
      });
    } else {
      stageColumns.push({ stages: [stage] });
    }
  });

  if (stageColumns.length === 0) {
    return (
      <div className="flex-1 overflow-auto canvas-grid-bg flex items-center justify-center p-8">
        <div className="rounded-xl border border-dashed border-[#2F3952] bg-[#11151E]/95 px-10 py-10 text-center max-w-md shadow-xl">
          <div className="mx-auto w-11 h-11 rounded-lg bg-[#161E2E] border border-[#28334D] flex items-center justify-center mb-4">
            <Layers className="w-5 h-5 text-[#38C6F4]" />
          </div>
          <h2 className="text-base font-semibold text-white">{emptyTitle}</h2>
          <p className="text-xs text-[#9BA5BA] mt-2 leading-relaxed">
            {emptyDescription}
          </p>
          <button
            type="button"
            onClick={() => onOpenAddStage()}
            className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{addStageLabel}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto canvas-grid-bg p-8">
      <div className="inline-flex items-start gap-4 min-w-max">
        {/* Start Node */}
        <div className="flex flex-col items-center pt-5">
          <div className="w-10 h-10 rounded-full border border-[#2C354A] bg-[#141925] flex items-center justify-center text-[#38C6F4] shadow-sm">
            <Play className="w-4 h-4 ml-0.5" />
          </div>
          <span className="text-[11px] font-medium text-[#7B859C] mt-1.5">Start</span>
        </div>

        <div className="pt-9 flex items-center text-[#353F57]">
          <div className="w-8 h-px bg-[#2D354A]" />
          <ArrowRight className="w-3.5 h-3.5 -ml-1" />
        </div>

        {/* Stage Columns */}
        {stageColumns.map((col, colIdx) => (
          <React.Fragment key={col.parallelGroupId || col.stages[0].id}>
            <div className="flex flex-col gap-4">
              {col.stages.map((stage) => {
                const globalIdx = stagesList.findIndex((s) => s.id === stage.id);
                return (
                  <StageCard
                    key={stage.id}
                    stage={stage}
                    stageIndex={globalIdx}
                    totalStages={stagesList.length}
                    isSelected={selectedStageId === stage.id && !selectedStepId}
                    selectedStepId={selectedStepId}
                    stageTemplates={stageTemplates}
                    onUpgradeTemplate={
                      onUpgradeStageTemplate ? () => onUpgradeStageTemplate(stage.id) : undefined
                    }
                    onSaveAsTemplate={
                      onSaveStageAsTemplate ? () => onSaveStageAsTemplate(stage) : undefined
                    }
                    onSelectStage={() => onSelectStage(stage)}
                    onRenameStage={(newName) => onRenameStage(stage.id, newName)}
                    onDuplicateStage={() => onDuplicateStage(stage.id)}
                    onDeleteStage={() => onDeleteStage(stage.id)}
                    onMoveStage={(dir) => onMoveStage(stage.id, dir)}
                    onStageDragStart={(e) => {
                      setDraggedStageId(stage.id);
                      e.dataTransfer.setData('application/x-stage-id', stage.id);
                    }}
                    onStageDragOver={(e) => e.preventDefault()}
                    onStageDrop={(e) => {
                      e.preventDefault();
                      const sourceStageId =
                        draggedStageId || e.dataTransfer.getData('application/x-stage-id');
                      if (sourceStageId && sourceStageId !== stage.id) {
                        onReorderStages(sourceStageId, stage.id);
                      }
                      setDraggedStageId(null);
                    }}
                    onSelectStep={(step) => onSelectStep(stage, step)}
                    onAddStep={(parallelWithStepId) =>
                      onOpenAddStep(stage.id, parallelWithStepId)
                    }
                    onDuplicateStep={(stepId) => onDuplicateStep(stage.id, stepId)}
                    onDeleteStep={(stepId) => onDeleteStep(stage.id, stepId)}
                    onReorderSteps={(fromId, toId) => onReorderSteps(stage.id, fromId, toId)}
                  />
                );
              })}

              <button
                type="button"
                onClick={() => onOpenAddStage(col.parallelGroupId || col.stages[0].id)}
                className="py-1.5 px-3 rounded-md border border-dashed border-[#272F43] hover:border-[#00ADE4] text-[11px] font-medium text-[#7B859C] hover:text-[#38C6F4] transition-colors flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Parallel Stage</span>
              </button>
            </div>

            {colIdx < stageColumns.length && (
              <div className="pt-9 flex items-center text-[#353F57]">
                <div className="w-8 h-px bg-[#2D354A]" />
                <ArrowRight className="w-3.5 h-3.5 -ml-1" />
              </div>
            )}
          </React.Fragment>
        ))}

        {/* Add Stage Button */}
        <div className="pt-4">
          <button
            type="button"
            onClick={() => onOpenAddStage()}
            className="h-12 px-4 rounded-lg border border-dashed border-[#303A52] hover:border-[#00ADE4] bg-[#11151E] hover:bg-[#00ADE4]/8 text-xs font-semibold text-[#9BA5BA] hover:text-[#38C6F4] transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{addStageLabel}</span>
          </button>
        </div>

        <div className="pt-9 flex items-center text-[#353F57]">
          <div className="w-8 h-px bg-[#2D354A]" />
          <ArrowRight className="w-3.5 h-3.5 -ml-1" />
        </div>

        {/* End Node */}
        <div className="flex flex-col items-center pt-5">
          <div className="w-10 h-10 rounded-full border border-[#2C354A] bg-[#141925] flex items-center justify-center text-emerald-400 shadow-sm">
            <Flag className="w-4 h-4" />
          </div>
          <span className="text-[11px] font-medium text-[#7B859C] mt-1.5">Finish</span>
        </div>
      </div>
    </div>
  );
};
