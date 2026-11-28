import React from 'react';
import {
  Box,
  Brain,
  CheckCircle2,
  CheckSquare,
  Cloud,
  Code2,
  Container,
  Copy,
  Cpu,
  GitBranch,
  GripVertical,
  Hammer,
  Layers,
  Rocket,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import { PipelineStep, StepCategory } from '../types/cicd';
import { generateStepCommandPreview } from '../utils/commandGenerator';

interface StepCardProps {
  step: PipelineStep;
  selected: boolean;
  onSelect: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}

function getCategoryIcon(category: StepCategory) {
  switch (category) {
    case 'Java':
    case 'Python':
    case 'Node.js':
      return <Hammer className="w-3.5 h-3.5 text-sky-400" />;
    case 'SAST / Code Quality':
      return <Code2 className="w-3.5 h-3.5 text-teal-400" />;
    case 'Vulnerability Scanning':
    case 'Other Security':
      return <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />;
    case 'Maven Deployment':
    case 'Gradle Publishing':
    case 'Generic Artifacts':
      return <Box className="w-3.5 h-3.5 text-indigo-400" />;
    case 'Container Operations':
      return <Container className="w-3.5 h-3.5 text-cyan-400" />;
    case 'Kubernetes & GitOps':
    case 'Verification':
      return <Rocket className="w-3.5 h-3.5 text-emerald-400" />;
    case 'Approval Gates':
      return <CheckSquare className="w-3.5 h-3.5 text-orange-400" />;
    case 'Source Control':
      return <GitBranch className="w-3.5 h-3.5 text-sky-400" />;
    case 'Terraform':
      return <Cpu className="w-3.5 h-3.5 text-emerald-400" />;
    case 'CloudFormation':
      return <Cloud className="w-3.5 h-3.5 text-amber-400" />;
    case 'Ansible':
      return <Layers className="w-3.5 h-3.5 text-cyan-400" />;
    case 'Kubernetes Infrastructure':
      return <Server className="w-3.5 h-3.5 text-indigo-400" />;
    case 'Infrastructure Security':
      return <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />;
    case 'LLM Lifecycle':
    case 'LLM Serving & Testing':
      return <Sparkles className="w-3.5 h-3.5 text-violet-400" />;
    case 'ML Data & Training':
    case 'ML Packaging & Deployment':
      return <Brain className="w-3.5 h-3.5 text-amber-400" />;
    default:
      return <Terminal className="w-3.5 h-3.5 text-slate-300" />;
  }
}

export const StepCard: React.FC<StepCardProps> = ({
  step,
  selected,
  onSelect,
  onDuplicate,
  onDelete,
  onDragStart,
  onDragOver,
  onDrop,
}) => {
  const preview = generateStepCommandPreview(step);

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.stopPropagation();
        onDragStart(e);
      }}
      onDragOver={(e) => {
        e.stopPropagation();
        onDragOver(e);
      }}
      onDrop={(e) => {
        e.stopPropagation();
        onDrop(e);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      className={`group relative rounded-md border px-3 py-2.5 cursor-pointer transition-all ${
        selected
          ? 'border-[#00ADE4] bg-[#0F2436] shadow-[0_0_0_1px_rgba(0,173,228,0.4)]'
          : 'border-[#262D3F] bg-[#161B26] hover:border-[#3A4560] hover:bg-[#1A202E]'
      }`}
    >
      <div className="flex items-start gap-2">
        <span
          className="mt-0.5 text-[#4E5971] hover:text-[#9BA5BA] cursor-grab active:cursor-grabbing shrink-0"
          title="Drag to reorder step"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </span>

        <div className="w-6 h-6 rounded bg-[#0E121A] border border-[#242B3D] flex items-center justify-center shrink-0">
          {getCategoryIcon(step.category)}
        </div>

        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-[#F1F4FA] truncate leading-snug">
            {step.name}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[#7B859C] mt-0.5 truncate">
            <span>{step.type}</span>
            {step.conditionalExecution.conditionType !== 'OnSuccess' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-400">{step.conditionalExecution.conditionType}</span>
              </>
            )}
            {step.failureStrategy.onFailure !== 'Abort' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#38C6F4]">{step.failureStrategy.onFailure}</span>
              </>
            )}
          </div>
          <div
            className="mt-1 text-[10px] font-mono text-[#6E7891] truncate"
            title={preview.command}
          >
            {preview.command}
          </div>
        </div>

        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate();
            }}
            className="p-1 rounded text-[#6B768C] hover:text-[#38C6F4] hover:bg-[#232939] cursor-pointer"
            title="Duplicate step"
          >
            <Copy className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="p-1 rounded text-[#6B768C] hover:text-rose-400 hover:bg-[#232939] cursor-pointer"
            title="Delete step"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {!step.enabled && (
        <div className="mt-1.5 text-[10px] text-amber-400 flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3" />
          <span>Disabled</span>
        </div>
      )}
    </div>
  );
};
