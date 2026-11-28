import React from 'react';
import { ArrowRight, CheckCircle2, Clock, Loader2, PauseCircle, SkipForward, XCircle } from 'lucide-react';
import { ExecutionStageRun, ExecutionStatus, ExecutionStepRun } from '../types/cicd';
import { formatDuration } from '../utils/formatters';

interface ExecutionTimelineProps {
  stages: ExecutionStageRun[];
  selectedStepId: string | null;
  onSelectStep: (stageId: string, step: ExecutionStepRun) => void;
}

function StepIcon({ status }: { status: ExecutionStatus }) {
  switch (status) {
    case 'Success':
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    case 'Failed':
    case 'Aborted':
      return <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
    case 'Running':
      return <Loader2 className="w-3.5 h-3.5 text-[#00ADE4] animate-spin shrink-0" />;
    case 'WaitingApproval':
      return <PauseCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    case 'Skipped':
      return <SkipForward className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
    default:
      return <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
  }
}

export const ExecutionTimeline: React.FC<ExecutionTimelineProps> = ({
  stages,
  selectedStepId,
  onSelectStep,
}) => {
  return (
    <div className="rounded-lg border border-[#232836] bg-[#10131B] p-4 overflow-x-auto">
      <div className="inline-flex items-start gap-3 min-w-max">
        {stages.map((stage, sIdx) => (
          <React.Fragment key={stage.stageId}>
            {sIdx > 0 && (
              <div className="pt-8 text-[#364059]">
                <ArrowRight className="w-4 h-4" />
              </div>
            )}

            <div className="w-64 rounded-lg border border-[#242B3D] bg-[#141823] overflow-hidden">
              <div className="px-3 py-2 border-b border-[#1E2434] bg-[#181D2B] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <StepIcon status={stage.status} />
                  <span className="text-xs font-semibold text-white truncate">
                    {stage.stageName}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[#7B859C] tabular-nums shrink-0">
                  {stage.durationMs ? formatDuration(stage.durationMs) : '—'}
                </span>
              </div>

              <div className="p-2 space-y-1.5">
                {stage.steps.map((step) => {
                  const selected = selectedStepId === step.stepId;
                  return (
                    <button
                      key={step.stepId}
                      type="button"
                      onClick={() => onSelectStep(stage.stageId, step)}
                      className={`w-full px-2.5 py-2 rounded-md border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#00ADE4] bg-[#0F2436]'
                          : 'border-[#212737] bg-[#10141E] hover:border-[#343E57]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <StepIcon status={step.status} />
                        <span className="text-xs text-[#E6E9F0] truncate">{step.stepName}</span>
                      </div>
                      <span className="text-[11px] font-mono text-[#7B859C] tabular-nums shrink-0">
                        {step.durationMs ? formatDuration(step.durationMs) : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
