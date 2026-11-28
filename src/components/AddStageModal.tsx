import React, { useEffect, useState } from 'react';
import {
  Activity,
  Box,
  Brain,
  CheckCircle2,
  CheckSquare,
  Cloud,
  Code2,
  Container,
  Cpu,
  Database,
  FileCheck2,
  GitBranch,
  Hammer,
  Layers,
  Package,
  PackageCheck,
  Play,
  Plus,
  Rocket,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { getStageTypesForApplication, STAGE_METADATA } from '../data/stepCatalog';
import { ApplicationType, InfraProvider, StageType } from '../types/cicd';
import { slugifyIdentifier } from '../utils/formatters';

interface AddStageModalProps {
  isOpen: boolean;
  applicationType?: ApplicationType;
  infraProvider?: InfraProvider;
  isParallel?: boolean;
  onClose: () => void;
  onAddStage: (params: {
    type: StageType;
    name: string;
    identifier: string;
    description: string;
    tags: string[];
  }) => void;
}

type StageScope = 'WebApplication' | 'Terraform' | 'CloudFormation' | 'LLMApplication' | 'MLApplication';

function getStageTypeVisual(type: StageType) {
  switch (type) {
    case 'Build':
      return { Icon: Hammer, accent: 'text-sky-400' };
    case 'Security':
      return { Icon: ShieldAlert, accent: 'text-amber-400' };
    case 'ArtifactManagement':
      return { Icon: Box, accent: 'text-indigo-400' };
    case 'Containerization':
      return { Icon: Container, accent: 'text-cyan-400' };
    case 'Deployment':
      return { Icon: Rocket, accent: 'text-emerald-400' };
    case 'Approval':
      return { Icon: CheckSquare, accent: 'text-orange-400' };
    case 'SourceControl':
      return { Icon: GitBranch, accent: 'text-sky-400' };
    case 'TerraformFormat':
      return { Icon: Code2, accent: 'text-emerald-400' };
    case 'TerraformValidate':
      return { Icon: FileCheck2, accent: 'text-teal-400' };
    case 'TerraformPlan':
      return { Icon: Layers, accent: 'text-sky-400' };
    case 'TerraformApply':
      return { Icon: Play, accent: 'text-emerald-400' };
    case 'TerraformDestroy':
      return { Icon: Trash2, accent: 'text-rose-400' };
    case 'CloudFormationValidate':
      return { Icon: FileCheck2, accent: 'text-amber-400' };
    case 'CloudFormationPackage':
      return { Icon: Package, accent: 'text-sky-400' };
    case 'CloudFormationChangeSet':
      return { Icon: Layers, accent: 'text-cyan-400' };
    case 'CloudFormationDeploy':
      return { Icon: Cloud, accent: 'text-emerald-400' };
    case 'CloudFormationDelete':
      return { Icon: Trash2, accent: 'text-rose-400' };
    case 'InfrastructureProvisioning':
      return { Icon: Cpu, accent: 'text-emerald-400' };
    case 'ConfigurationManagement':
      return { Icon: Layers, accent: 'text-cyan-400' };
    case 'InfrastructureSecurity':
      return { Icon: ShieldCheck, accent: 'text-amber-400' };
    case 'Validation':
      return { Icon: CheckCircle2, accent: 'text-teal-400' };
    case 'InfrastructureDeployment':
      return { Icon: Server, accent: 'text-indigo-400' };
    case 'ModelAcquisition':
      return { Icon: Sparkles, accent: 'text-violet-400' };
    case 'ModelValidation':
      return { Icon: Activity, accent: 'text-teal-400' };
    case 'ModelPackaging':
    case 'ModelRegistry':
      return { Icon: PackageCheck, accent: 'text-indigo-400' };
    case 'ModelServing':
    case 'ModelDeployment':
      return { Icon: Rocket, accent: 'text-emerald-400' };
    case 'DataEngineering':
      return { Icon: Database, accent: 'text-sky-400' };
    case 'ModelTraining':
      return { Icon: Brain, accent: 'text-amber-400' };
    default:
      return { Icon: Wrench, accent: 'text-slate-300' };
  }
}

function getStagesForScope(scope: StageScope): StageType[] {
  switch (scope) {
    case 'Terraform':
      return getStageTypesForApplication('Infrastructure', 'Terraform');
    case 'CloudFormation':
      return getStageTypesForApplication('Infrastructure', 'CloudFormation');
    case 'LLMApplication':
      return getStageTypesForApplication('LLMApplication');
    case 'MLApplication':
      return getStageTypesForApplication('MLApplication');
    case 'WebApplication':
    default:
      return getStageTypesForApplication('WebApplication');
  }
}

export const AddStageModal: React.FC<AddStageModalProps> = ({
  isOpen,
  applicationType,
  infraProvider = 'Terraform',
  isParallel,
  onClose,
  onAddStage,
}) => {
  const initialScope: StageScope =
    applicationType === 'Infrastructure'
      ? infraProvider
      : applicationType === 'LLMApplication'
      ? 'LLMApplication'
      : applicationType === 'MLApplication'
      ? 'MLApplication'
      : 'WebApplication';

  const [scope, setScope] = useState<StageScope>(initialScope);
  const [selectedType, setSelectedType] = useState<StageType>(() => getStagesForScope(initialScope)[0]);
  const [stageName, setStageName] = useState(
    () => STAGE_METADATA[getStagesForScope(initialScope)[0]]?.label || 'Build'
  );
  const [nameEditedManually, setNameEditedManually] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');

  useEffect(() => {
    if (isOpen) {
      const nextScope: StageScope =
        applicationType === 'Infrastructure'
          ? infraProvider
          : applicationType === 'LLMApplication'
          ? 'LLMApplication'
          : applicationType === 'MLApplication'
          ? 'MLApplication'
          : 'WebApplication';
      const stages = getStagesForScope(nextScope);
      const firstType = stages[0] || 'Build';
      setScope(nextScope);
      setSelectedType(firstType);
      setStageName(STAGE_METADATA[firstType]?.label || firstType);
      setNameEditedManually(false);
      setTags([]);
      setTagInput('');
    }
  }, [isOpen, applicationType, infraProvider]);

  if (!isOpen) return null;

  const handleScopeChange = (nextScope: StageScope) => {
    setScope(nextScope);
    const stages = getStagesForScope(nextScope);
    const firstType = stages[0];
    if (firstType) {
      setSelectedType(firstType);
      if (!nameEditedManually || !stageName.trim()) {
        setStageName(STAGE_METADATA[firstType]?.label || firstType);
      }
    }
  };

  const handleSelectType = (type: StageType) => {
    setSelectedType(type);
    if (!nameEditedManually || !stageName.trim()) {
      setStageName(STAGE_METADATA[type]?.label || type);
    }
  };

  const addTag = (raw: string) => {
    const cleaned = raw.trim().replace(/^,+|,+$/g, '');
    if (!cleaned) return;
    const parts = cleaned
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    setTags((prev) => {
      const next = [...prev];
      for (const p of parts) {
        if (!next.some((existing) => existing.toLowerCase() === p.toLowerCase())) {
          next.push(p);
        }
      }
      return next;
    });
    setTagInput('');
  };

  const removeTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagInput);
    } else if (e.key === 'Backspace' && !tagInput && tags.length > 0) {
      removeTag(tags[tags.length - 1]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = stageName.trim();
    if (!trimmedName) return;

    const pendingTag = tagInput.trim();
    const finalTags = pendingTag && !tags.includes(pendingTag) ? [...tags, pendingTag] : tags;

    onAddStage({
      type: selectedType,
      name: trimmedName,
      identifier: slugifyIdentifier(trimmedName),
      description: STAGE_METADATA[selectedType]?.description || '',
      tags: finalTags,
    });
    onClose();
  };

  const visibleStageTypes = getStagesForScope(scope);

  const renderTypeButton = (type: StageType) => {
    const meta = STAGE_METADATA[type];
    const { Icon, accent } = getStageTypeVisual(type);
    const active = selectedType === type;
    return (
      <button
        key={type}
        type="button"
        onClick={() => handleSelectType(type)}
        className={`p-3 rounded-lg border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
          active
            ? 'border-[#00ADE4] bg-[#00ADE4]/12 shadow-[0_0_0_1px_rgba(0,173,228,0.25)]'
            : 'border-[#232A3C] bg-[#0E121B] hover:border-[#343E57]'
        }`}
      >
        <div className="w-7 h-7 rounded-md bg-[#141925] border border-[#242D42] flex items-center justify-center shrink-0 mt-0.5">
          <Icon className={`w-3.5 h-3.5 ${accent}`} />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white truncate">
            {meta?.label || type}
          </div>
          <div className="text-[11px] text-[#7B859C] line-clamp-2 mt-0.5 leading-snug">
            {meta?.description}
          </div>
        </div>
      </button>
    );
  };

  const scopeOptions: Array<{ key: StageScope; label: string }> =
    applicationType === 'Infrastructure'
      ? [
          { key: 'Terraform', label: 'Terraform Stages' },
          { key: 'CloudFormation', label: 'AWS CloudFormation Stages' },
        ]
      : [
          { key: 'WebApplication', label: 'Web App' },
          { key: 'Terraform', label: 'Terraform Infra' },
          { key: 'CloudFormation', label: 'CloudFormation Infra' },
          { key: 'LLMApplication', label: 'LLM' },
          { key: 'MLApplication', label: 'ML' },
        ];

  const showScopeBar =
    applicationType === 'Infrastructure' || !applicationType;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">
              {isParallel ? 'Add Parallel Stage' : 'Select Stage Type'}
            </h2>
            <p className="text-xs text-[#8C96AA] mt-0.5">
              {applicationType === 'Infrastructure'
                ? 'Choose Terraform or AWS CloudFormation infrastructure stages for your pipeline flow.'
                : 'Choose any supported stage type and customize its name for this folder or pipeline.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1E2434] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {showScopeBar && (
            <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-[#0B0E15] border border-[#222838]">
              {scopeOptions.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleScopeChange(opt.key)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    scope === opt.key
                      ? 'bg-[#0278D5] text-white'
                      : 'text-[#9BA5BA] hover:text-white hover:bg-[#161B26]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#C8D0E0] mb-2">
              Stage Type <span className="text-rose-400">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {visibleStageTypes.map(renderTypeButton)}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
              Stage Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              value={stageName}
              onChange={(e) => {
                setStageName(e.target.value);
                setNameEditedManually(true);
              }}
              placeholder={
                scope === 'Terraform'
                  ? 'e.g., Format, Validate, Plan, Apply'
                  : scope === 'CloudFormation'
                  ? 'e.g., Validate, Package, Change Set, Deploy Stack'
                  : 'e.g., Build, Security, Containerization'
              }
              className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
              Tags (Optional)
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 text-[#6B768C] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleTagKeyDown}
                  placeholder="Type a tag and press Enter (e.g., terraform, prod)"
                  className="w-full pl-8 pr-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => addTag(tagInput)}
                disabled={!tagInput.trim()}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] disabled:opacity-40 text-xs font-medium text-[#D5DAE6] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#182032] border border-[#2A354F] text-xs font-mono text-[#38C6F4]"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      className="text-[#7B859C] hover:text-rose-400 cursor-pointer"
                      aria-label={`Remove ${tag}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!stageName.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Stage</span>
          </button>
        </div>
      </form>
    </div>
  );
};
