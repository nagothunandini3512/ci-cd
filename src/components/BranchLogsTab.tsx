import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Layers,
  Play,
  Terminal,
  XCircle,
} from 'lucide-react';
import { LogEntry, PipelineExecution } from '../types/cicd';
import { LogViewer } from './LogViewer';
import { StatusBadge } from './StatusBadge';
import { formatDuration, formatRelativeTime } from '../utils/formatters';

interface BranchLogsTabProps {
  branchName: string;
  executions: PipelineExecution[];
  onRunBranch: () => void;
}

export const BranchLogsTab: React.FC<BranchLogsTabProps> = ({
  branchName,
  executions,
  onRunBranch,
}) => {
  const [selectedExecId, setSelectedExecId] = useState<string>(executions[0]?.id || '');
  const [viewMode, setViewMode] = useState<'complete' | 'step'>('complete');
  const [selectedStageId, setSelectedStageId] = useState<string>('');
  const [selectedStepId, setSelectedStepId] = useState<string>('');

  const selectedExec = useMemo(
    () => executions.find((e) => e.id === selectedExecId) || executions[0] || null,
    [executions, selectedExecId]
  );

  useEffect(() => {
    if (executions.length > 0 && !executions.some((e) => e.id === selectedExecId)) {
      setSelectedExecId(executions[0].id);
    }
  }, [executions, selectedExecId]);

  useEffect(() => {
    if (!selectedExec) return;
    const firstStage = selectedExec.stages[0];
    if (firstStage) {
      setSelectedStageId((prev) =>
        selectedExec.stages.some((s) => s.stageId === prev) ? prev : firstStage.stageId
      );
      const activeStage =
        selectedExec.stages.find((s) => s.stageId === selectedStageId) || firstStage;
      if (activeStage.steps[0]) {
        setSelectedStepId((prev) =>
          activeStage.steps.some((st) => st.stepId === prev) ? prev : activeStage.steps[0].stepId
        );
      } else {
        setSelectedStepId('');
      }
    }
  }, [selectedExec, selectedStageId]);

  const completeConsoleLogs: LogEntry[] = useMemo(() => {
    if (!selectedExec) return [];
    const lines: LogEntry[] = [];
    selectedExec.stages.forEach((stage) => {
      lines.push({
        timestamp: stage.startedAt ? stage.startedAt.slice(11, 23) : '00:00:00.000',
        level: 'INFO',
        message: `=== Stage: ${stage.stageName} (${stage.status}) ===`,
      });
      stage.steps.forEach((step) => {
        lines.push({
          timestamp: step.startedAt ? step.startedAt.slice(11, 23) : '00:00:00.000',
          level: 'INFO',
          message: `--- Step: ${step.stepName} [${step.status}] ---`,
        });
        if (step.logs.length > 0) {
          lines.push(...step.logs);
        }
      });
    });
    return lines;
  }, [selectedExec]);

  const activeStage = useMemo(
    () =>
      selectedExec?.stages.find((s) => s.stageId === selectedStageId) ||
      selectedExec?.stages[0] ||
      null,
    [selectedExec, selectedStageId]
  );

  const activeStep = useMemo(
    () =>
      activeStage?.steps.find((st) => st.stepId === selectedStepId) ||
      activeStage?.steps[0] ||
      null,
    [activeStage, selectedStepId]
  );

  if (executions.length === 0 || !selectedExec) {
    return (
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto rounded-xl border border-[#232836] bg-[#121620] p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-lg bg-[#161D2C] border border-[#263147] flex items-center justify-center mx-auto">
            <Terminal className="w-5 h-5 text-[#38C6F4]" />
          </div>
          <h3 className="text-sm font-semibold text-white">
            No execution logs recorded for branch "{branchName}"
          </h3>
          <p className="text-xs text-[#8C96AA] max-w-md mx-auto">
            Trigger a pipeline run on this branch to inspect stage-wise, step-wise, and complete console logs.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onRunBranch}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run Pipeline on {branchName}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-4">
      {/* Execution & View Selector Toolbar */}
      <div className="rounded-lg border border-[#232836] bg-[#121620] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#7B859C] mb-1">
              Branch Execution ({branchName})
            </label>
            <select
              value={selectedExec.id}
              onChange={(e) => setSelectedExecId(e.target.value)}
              className="px-3 py-1.5 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white font-mono"
            >
              {executions.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  #{ex.executionNumber} — {ex.status} ({formatRelativeTime(ex.startedAt)})
                </option>
              ))}
            </select>
          </div>

          <div className="h-8 w-px bg-[#232836] hidden sm:block" />

          <div className="flex items-center gap-2.5">
            <StatusBadge status={selectedExec.status} />
            <span className="text-xs text-[#9BA5BA] font-mono">
              commit {selectedExec.commitId.slice(0, 7)}
            </span>
            <span className="text-xs text-[#7B859C]">·</span>
            <span className="inline-flex items-center gap-1 text-xs text-[#9BA5BA] font-mono tabular-nums">
              <Clock className="w-3 h-3" />
              <span>{formatDuration(selectedExec.durationMs)}</span>
            </span>
          </div>
        </div>

        <div className="inline-flex items-center rounded-md bg-[#0B0D12] border border-[#232836] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('complete')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              viewMode === 'complete'
                ? 'bg-[#0278D5] text-white'
                : 'text-[#8C96AA] hover:text-white'
            }`}
          >
            Complete Console Output
          </button>
          <button
            type="button"
            onClick={() => setViewMode('step')}
            className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              viewMode === 'step'
                ? 'bg-[#0278D5] text-white'
                : 'text-[#8C96AA] hover:text-white'
            }`}
          >
            Stage & Step Logs
          </button>
        </div>
      </div>

      {viewMode === 'complete' ? (
        <LogViewer
          logs={completeConsoleLogs}
          title={`Complete Console Output — ${branchName} #${selectedExec.executionNumber}`}
          filename={`${branchName.replace(/\//g, '-')}-exec-${selectedExec.executionNumber}-console.log`}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Stage & Step Tree */}
          <div className="lg:col-span-4 rounded-lg border border-[#232836] bg-[#121620] overflow-hidden flex flex-col max-h-[480px]">
            <div className="px-4 py-2.5 border-b border-[#1E2332] bg-[#151A26] flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[#38C6F4]" />
              <span className="text-xs font-semibold text-white">Stages & Steps</span>
            </div>
            <div className="p-2 overflow-y-auto space-y-2">
              {selectedExec.stages.length === 0 ? (
                <div className="p-4 text-xs text-[#6B768C] text-center">
                  No stages ran in this execution.
                </div>
              ) : (
                selectedExec.stages.map((stage) => {
                  const isStageActive = activeStage?.stageId === stage.stageId;
                  return (
                    <div
                      key={stage.stageId}
                      className="rounded-md border border-[#1E2434] bg-[#0E121A] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStageId(stage.stageId);
                          if (stage.steps[0]) setSelectedStepId(stage.steps[0].stepId);
                        }}
                        className={`w-full px-3 py-2 flex items-center justify-between text-left text-xs font-semibold cursor-pointer ${
                          isStageActive
                            ? 'bg-[#161D2C] text-white'
                            : 'text-[#C8D0E0] hover:bg-[#141925]'
                        }`}
                      >
                        <span className="truncate">{stage.stageName}</span>
                        <span className="text-[11px] font-mono text-[#7B859C] shrink-0 ml-2">
                          {stage.status}
                        </span>
                      </button>

                      <div className="divide-y divide-[#171C28]">
                        {stage.steps.map((step) => {
                          const isStepActive = activeStep?.stepId === step.stepId;
                          return (
                            <button
                              key={step.stepId}
                              type="button"
                              onClick={() => {
                                setSelectedStageId(stage.stageId);
                                setSelectedStepId(step.stepId);
                              }}
                              className={`w-full px-3 py-2 pl-5 flex items-center justify-between text-left text-xs cursor-pointer transition-colors ${
                                isStepActive
                                  ? 'bg-[#0278D5]/20 text-[#38C6F4]'
                                  : 'text-[#9BA5BA] hover:bg-[#141925] hover:text-white'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {step.status === 'Success' ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                ) : step.status === 'Failed' ? (
                                  <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5 text-[#6B768C] shrink-0" />
                                )}
                                <span className="truncate">{step.stepName}</span>
                              </div>
                              <span className="text-[10px] font-mono text-[#6B768C] shrink-0 ml-2 tabular-nums">
                                {formatDuration(step.durationMs || 0)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Selected Step LogViewer */}
          <div className="lg:col-span-8">
            <LogViewer
              logs={activeStep?.logs || []}
              title={
                activeStep
                  ? `${activeStage?.stageName} / ${activeStep.stepName}`
                  : 'Select a step to inspect logs'
              }
              filename={`${branchName.replace(/\//g, '-')}-${activeStep?.stepName.toLowerCase().replace(/\s+/g, '-') || 'step'}.log`}
            />
          </div>
        </div>
      )}
    </div>
  );
};
