import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Edit3,
  GitBranch,
  GitCommit,
  RefreshCw,
  RotateCcw,
  StopCircle,
  Terminal,
  X,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { StatusBadge } from '../components/StatusBadge';
import { ExecutionTimeline } from '../components/ExecutionTimeline';
import { LogViewer } from '../components/LogViewer';
import { useApp } from '../context/AppContext';
import { LogEntry } from '../types/cicd';
import { formatDuration, formatTimestamp, shortCommit } from '../utils/formatters';

export const ExecutionDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    state,
    activeProject,
    startExecution,
    abortExecution,
    approveExecutionStep,
  } = useApp();

  const execution = state.executions.find((e) => e.id === id) || state.executions[0];
  const pipeline = state.pipelines.find((p) => p.id === execution?.pipelineId);

  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'inspector' | 'console'>('inspector');
  const [inspectorTab, setInspectorTab] = useState<
    'logs' | 'details' | 'input' | 'output' | 'snapshot' | 'error'
  >('logs');
  const [approvalComment, setApprovalComment] = useState('');

  const fullConsoleLogs = useMemo<LogEntry[]>(() => {
    if (!execution) return [];
    const lines: LogEntry[] = [
      {
        timestamp: formatTimestamp(execution.startedAt),
        level: 'INFO',
        message: `Started ${execution.pipelineName} #${execution.executionNumber} on branch ${execution.branch} (${shortCommit(execution.commitId)}) · Trigger: ${execution.triggerType} by ${execution.triggeredBy}`,
      },
    ];
    for (const stage of execution.stages) {
      lines.push({
        timestamp: formatTimestamp(execution.startedAt),
        level: 'CMD',
        message: `========== STAGE: ${stage.stageName} (${stage.status} · ${formatDuration(stage.durationMs)}) ==========`,
      });
      for (const step of stage.steps) {
        lines.push({
          timestamp: step.logs[0]?.timestamp || formatTimestamp(execution.startedAt),
          level: 'INFO',
          message: `--- Step: ${step.stepName} [${step.stepType}] (${step.status} · ${formatDuration(step.durationMs)}) ---`,
        });
        for (const entry of step.logs) {
          lines.push({
            timestamp: entry.timestamp,
            level: entry.level,
            message: `[${stage.stageName} / ${step.stepName}] ${entry.message}`,
          });
        }
        if (step.errorMessage) {
          lines.push({
            timestamp: step.logs[step.logs.length - 1]?.timestamp || formatTimestamp(execution.startedAt),
            level: 'ERROR',
            message: `[${stage.stageName} / ${step.stepName}] ${step.errorMessage}`,
          });
        }
      }
    }
    lines.push({
      timestamp: formatTimestamp(execution.endedAt || execution.startedAt),
      level: execution.status === 'Success' ? 'SUCCESS' : execution.status === 'Failed' ? 'ERROR' : 'INFO',
      message: `Finished: ${execution.status} (Total duration: ${formatDuration(execution.durationMs)})`,
    });
    return lines;
  }, [execution]);

  useEffect(() => {
    if (execution && !selectedStepId && execution.stages[0]?.steps[0]) {
      setSelectedStepId(execution.stages[0].steps[0].stepId);
    }
  }, [execution, selectedStepId]);

  const selectedStep = useMemo(() => {
    if (!execution) return null;
    for (const stage of execution.stages) {
      const found = stage.steps.find((s) => s.stepId === selectedStepId);
      if (found) return { stage, step: found };
    }
    if (execution.stages[0]?.steps[0]) {
      return { stage: execution.stages[0], step: execution.stages[0].steps[0] };
    }
    return null;
  }, [execution, selectedStepId]);

  if (!execution) {
    return (
      <Layout breadcrumbs={[{ label: 'Executions', to: '/executions' }, { label: 'Not Found' }]}>
        <div className="p-10 text-center text-sm text-[#8C96AA]">Execution record not found.</div>
      </Layout>
    );
  }

  const handleRerun = () => {
    if (!pipeline) return;
    const newExec = startExecution(pipeline, {
      branch: execution.branch,
      commitId: execution.commitId,
      environment: execution.environment,
      namespace: execution.namespace,
      dryRun: execution.dryRun,
      runtimeVariables: execution.runtimeVariables,
      triggerType: 'Manual',
    });
    navigate(`/executions/${newExec.id}`);
  };

  return (
    <Layout
      breadcrumbs={[
        { label: activeProject.orgName, to: '/' },
        { label: activeProject.name, to: '/' },
        { label: 'Executions', to: '/executions' },
        { label: `${execution.pipelineName} #${execution.executionNumber}` },
      ]}
      headerActions={
        <div className="flex items-center gap-2">
          {pipeline && (
            <button
              type="button"
              onClick={() =>
                navigate(
                  pipeline.multibranchConfig
                    ? `/studio/${pipeline.id}/branch/${encodeURIComponent(execution.branch)}`
                    : `/studio/${pipeline.id}`
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#2A3144] bg-[#161B26] hover:bg-[#1E2434] text-xs font-medium text-[#D5DAE6] cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Pipeline</span>
            </button>
          )}

          {(execution.status === 'Running' || execution.status === 'WaitingApproval') && (
            <button
              type="button"
              onClick={() => abortExecution(execution.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-rose-700/60 bg-rose-950/40 hover:bg-rose-900/50 text-xs font-semibold text-rose-300 cursor-pointer"
            >
              <StopCircle className="w-3.5 h-3.5" />
              <span>Abort</span>
            </button>
          )}

          {pipeline && (
            <button
              type="button"
              onClick={handleRerun}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
            >
              {execution.status === 'Failed' ? (
                <RotateCcw className="w-3.5 h-3.5" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>{execution.status === 'Failed' ? 'Retry Pipeline' : 'Rerun'}</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        {/* Execution Summary Banner */}
        <div className="rounded-lg border border-[#232836] bg-[#121620] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-lg font-bold text-white font-mono tabular-nums">
                  {execution.pipelineName} #{execution.executionNumber}
                </h1>
                <StatusBadge status={execution.status} />
                {execution.dryRun && (
                  <span className="text-xs font-mono text-amber-400">· Dry Run</span>
                )}
              </div>
              <p className="text-xs text-[#8C96AA] mt-1">{execution.commitMessage}</p>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs">
              <div>
                <div className="text-[#6B768C]">Started By</div>
                <div className="text-white font-medium mt-0.5">
                  {execution.triggeredBy} ({execution.triggerType})
                </div>
              </div>
              <div>
                <div className="text-[#6B768C]">Environment</div>
                <div className="text-white font-medium mt-0.5">
                  {execution.environment} · <span className="font-mono">{execution.namespace}</span>
                </div>
              </div>
              <div>
                <div className="text-[#6B768C]">Start Time</div>
                <div className="text-white font-mono tabular-nums mt-0.5">
                  {formatTimestamp(execution.startedAt)}
                </div>
              </div>
              <div>
                <div className="text-[#6B768C]">Duration</div>
                <div className="text-white font-mono tabular-nums font-semibold mt-0.5">
                  {formatDuration(execution.durationMs)}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#1E2332] flex flex-wrap items-center gap-5 text-xs text-[#9BA5BA] font-mono">
            <span className="inline-flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-[#38C6F4]" />
              <span>{execution.branch}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <GitCommit className="w-3.5 h-3.5 text-[#7B859C]" />
              <span>{shortCommit(execution.commitId)}</span>
            </span>
            <span>Execution ID: {execution.id}</span>
          </div>
        </div>

        {/* Interactive Approval Banner if WaitingApproval */}
        {execution.status === 'WaitingApproval' && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Manual Approval Required to Proceed
                </h3>
                <p className="text-xs text-[#C8D0E0] mt-0.5">
                  Review upstream CI build, SonarQube quality gate, and Trivy security results before authorizing deployment.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={approvalComment}
                onChange={(e) => setApprovalComment(e.target.value)}
                placeholder="Optional review comment..."
                className="px-3 py-1.5 rounded-md bg-[#0B0D12] border border-[#2D364D] text-xs text-white w-56"
              />
              <button
                type="button"
                onClick={() => approveExecutionStep(execution.id, false, approvalComment)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-rose-700/60 bg-rose-950/50 hover:bg-rose-900/60 text-xs font-semibold text-rose-300 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reject</span>
              </button>
              <button
                type="button"
                onClick={() => approveExecutionStep(execution.id, true, approvalComment)}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Approve & Continue</span>
              </button>
            </div>
          </div>
        )}

        {/* Visual Pipeline Execution Timeline / Full Console Output */}
        {execution.stages.length > 0 ? (
          <>
            <div className="flex items-center justify-between border-b border-[#1E2332] pb-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('inspector')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    viewMode === 'inspector'
                      ? 'bg-[#182235] text-[#38C6F4] border border-[#0278D5]/50'
                      : 'text-[#8C96AA] hover:text-white border border-transparent'
                  }`}
                >
                  Stage Timeline & Step Inspector
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('console')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    viewMode === 'console'
                      ? 'bg-[#182235] text-[#38C6F4] border border-[#0278D5]/50'
                      : 'text-[#8C96AA] hover:text-white border border-transparent'
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span>Full Console Output</span>
                </button>
              </div>
              <span className="text-[11px] font-mono text-[#7B859C]">
                {execution.stages.length} stage(s) ·{' '}
                {execution.stages.reduce((acc, st) => acc + st.steps.length, 0)} step(s)
              </span>
            </div>

            {viewMode === 'console' ? (
              <LogViewer
                logs={fullConsoleLogs}
                title={`Full Console Output — ${execution.pipelineName} #${execution.executionNumber} (${execution.branch})`}
                filename={`${execution.pipelineName}-${execution.executionNumber}-full-console.log`}
              />
            ) : (
              <>
                <ExecutionTimeline
                  stages={execution.stages}
                  selectedStepId={selectedStep?.step.stepId || null}
                  onSelectStep={(_, step) => {
                    setSelectedStepId(step.stepId);
                    if (step.errorMessage) setInspectorTab('error');
                    else setInspectorTab('logs');
                  }}
                />

                {/* Step Inspector Panel */}
            {selectedStep && (
              <div className="rounded-lg border border-[#232836] bg-[#121620] overflow-hidden">
                <div className="px-5 py-3 border-b border-[#1E2332] bg-[#151A26] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-white">
                      {selectedStep.stage.stageName} / {selectedStep.step.stepName}
                    </span>
                    <StatusBadge status={selectedStep.step.status} />
                  </div>
                  <div className="flex items-center gap-4">
                    {[
                      { id: 'logs', label: 'Execution Logs' },
                      { id: 'details', label: 'Step Details' },
                      { id: 'input', label: 'Input' },
                      { id: 'output', label: 'Output' },
                      ...(execution.configSnapshot
                        ? [{ id: 'snapshot', label: `Config Snapshot v${execution.configSnapshot.version}` }]
                        : []),
                      ...(selectedStep.step.errorMessage ? [{ id: 'error', label: 'Error Details' }] : []),
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setInspectorTab(t.id as any)}
                        className={`text-xs font-medium pb-1 border-b-2 transition-colors cursor-pointer ${
                          inspectorTab === t.id
                            ? 'border-[#00ADE4] text-[#38C6F4]'
                            : 'border-transparent text-[#8C96AA] hover:text-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4">
                  {inspectorTab === 'logs' && (
                    <LogViewer
                      logs={selectedStep.step.logs}
                      title={selectedStep.step.stepName}
                      filename={`${execution.pipelineName}-${execution.executionNumber}-${selectedStep.step.stepId}.log`}
                    />
                  )}

                  {inspectorTab === 'details' && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs p-2">
                      <div>
                        <div className="text-[#6B768C]">Step Type</div>
                        <div className="text-white font-mono mt-1">{selectedStep.step.stepType}</div>
                      </div>
                      <div>
                        <div className="text-[#6B768C]">Category</div>
                        <div className="text-white mt-1">{selectedStep.step.category}</div>
                      </div>
                      <div>
                        <div className="text-[#6B768C]">Duration</div>
                        <div className="text-white font-mono tabular-nums mt-1">
                          {formatDuration(selectedStep.step.durationMs)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#6B768C]">Status</div>
                        <div className="mt-1">
                          <StatusBadge status={selectedStep.step.status} />
                        </div>
                      </div>
                    </div>
                  )}

                  {inspectorTab === 'input' && (
                    <pre className="p-4 rounded bg-[#0B0E15] border border-[#1E2332] text-xs font-mono text-[#C8D0E0] overflow-x-auto">
                      {JSON.stringify(selectedStep.step.inputs, null, 2)}
                    </pre>
                  )}

                  {inspectorTab === 'output' && (
                    <pre className="p-4 rounded bg-[#0B0E15] border border-[#1E2332] text-xs font-mono text-emerald-300 overflow-x-auto">
                      {JSON.stringify(selectedStep.step.outputs, null, 2)}
                    </pre>
                  )}

                  {inspectorTab === 'snapshot' && execution.configSnapshot && (
                    <pre className="p-4 rounded bg-[#0B0E15] border border-[#1E2332] text-xs font-mono text-[#38C6F4] overflow-x-auto">
                      {JSON.stringify(execution.configSnapshot, null, 2)}
                    </pre>
                  )}

                  {inspectorTab === 'error' && selectedStep.step.errorMessage && (
                    <div className="p-4 rounded-lg border border-rose-800/50 bg-rose-950/30 text-xs text-rose-200 font-mono">
                      {selectedStep.step.errorMessage}
                    </div>
                  )}
                </div>
              </div>
            )}
              </>
            )}
          </>
        ) : (
          <LogViewer
            logs={[
              {
                timestamp: formatTimestamp(execution.startedAt),
                level: 'INFO',
                message: `Execution #${execution.executionNumber} completed with status ${execution.status} in ${formatDuration(execution.durationMs)}.`,
              },
            ]}
            title="Execution Summary Log"
          />
        )}
      </div>
    </Layout>
  );
};
