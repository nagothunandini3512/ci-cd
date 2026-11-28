import React, { useEffect, useState } from 'react';
import {
  Box,
  Brain,
  CheckSquare,
  Cloud,
  Code2,
  Container,
  Cpu,
  GitBranch,
  Hammer,
  Layers,
  Plus,
  Rocket,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { getStepsForStageType, STAGE_METADATA } from '../data/stepCatalog';
import { ApplicationType, StageType, StepCategory, StepType } from '../types/cicd';

interface StepPaletteModalProps {
  isOpen: boolean;
  stageType: StageType;
  applicationType?: ApplicationType;
  isParallel?: boolean;
  onClose: () => void;
  onSelectStep: (type: StepType) => void;
}

function getStepIcon(category: StepCategory) {
  switch (category) {
    case 'Java':
    case 'Python':
    case 'Node.js':
      return <Hammer className="w-4 h-4 text-sky-400" />;
    case 'Other Build Operations':
    case 'Automation & Control':
      return <Terminal className="w-4 h-4 text-slate-300" />;
    case 'SAST / Code Quality':
      return <Code2 className="w-4 h-4 text-teal-400" />;
    case 'Vulnerability Scanning':
    case 'Other Security':
      return <ShieldAlert className="w-4 h-4 text-amber-400" />;
    case 'Maven Deployment':
    case 'Gradle Publishing':
    case 'Generic Artifacts':
      return <Box className="w-4 h-4 text-indigo-400" />;
    case 'Container Operations':
      return <Container className="w-4 h-4 text-cyan-400" />;
    case 'Kubernetes & GitOps':
    case 'Verification':
      return <Rocket className="w-4 h-4 text-emerald-400" />;
    case 'Approval Gates':
      return <CheckSquare className="w-4 h-4 text-orange-400" />;
    case 'Source Control':
      return <GitBranch className="w-4 h-4 text-sky-400" />;
    case 'Terraform':
      return <Cpu className="w-4 h-4 text-emerald-400" />;
    case 'CloudFormation':
      return <Cloud className="w-4 h-4 text-amber-400" />;
    case 'Ansible':
      return <Layers className="w-4 h-4 text-cyan-400" />;
    case 'Kubernetes Infrastructure':
      return <Server className="w-4 h-4 text-indigo-400" />;
    case 'Infrastructure Security':
      return <ShieldCheck className="w-4 h-4 text-amber-400" />;
    case 'LLM Lifecycle':
    case 'LLM Serving & Testing':
      return <Sparkles className="w-4 h-4 text-violet-400" />;
    case 'ML Data & Training':
    case 'ML Packaging & Deployment':
      return <Brain className="w-4 h-4 text-amber-400" />;
    default:
      return <Terminal className="w-4 h-4 text-slate-300" />;
  }
}

export const StepPaletteModal: React.FC<StepPaletteModalProps> = ({
  isOpen,
  stageType,
  applicationType,
  isParallel,
  onClose,
  onSelectStep,
}) => {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<StepCategory | 'All'>('All');
  const [showAllLibrary, setShowAllLibrary] = useState(stageType === 'Custom');

  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setActiveCategory('All');
      setShowAllLibrary(stageType === 'Custom');
    }
  }, [isOpen, stageType]);

  if (!isOpen) return null;

  const stageMeta = STAGE_METADATA[stageType];
  const scopedSteps = getStepsForStageType(stageType, applicationType);
  const allSteps = Array.from(
    new Map(
      (Object.keys(STAGE_METADATA) as StageType[])
        .flatMap((st) => getStepsForStageType(st, applicationType))
        .map((entry) => [entry.type, entry])
    ).values()
  );
  const stageSteps = showAllLibrary ? allSteps : scopedSteps;
  const categories = showAllLibrary
    ? Array.from(new Set(allSteps.map((s) => s.category)))
    : stageMeta.categories;

  const filtered = stageSteps.filter((entry) => {
    const matchesCategory = activeCategory === 'All' || entry.category === activeCategory;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      entry.label.toLowerCase().includes(q) ||
      entry.description.toLowerCase().includes(q) ||
      entry.category.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-4xl rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden flex flex-col h-[78vh] max-h-[680px]">
        <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-semibold text-white">
              {isParallel
                ? `Add Parallel Step — ${stageMeta.label}`
                : 'Step Library'}
            </h2>
            <p className="text-xs text-[#8C96AA] mt-0.5">
              Select a step to add to this stage and configure its parameters.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-[#9BA5BA] cursor-pointer">
              <input
                type="checkbox"
                checked={showAllLibrary}
                onChange={(e) => {
                  setShowAllLibrary(e.target.checked);
                  setActiveCategory('All');
                }}
              />
              <span>Show all step categories</span>
            </label>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1E2434] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-6 py-3 border-b border-[#1E2332] bg-[#0F131C] shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[#6B768C] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search steps by name, tool, or category..."
              className="w-full pl-9 pr-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
              autoFocus
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 flex overflow-hidden">
          <aside className="w-56 shrink-0 border-r border-[#1E2332] bg-[#0E1118] p-3 space-y-1 overflow-y-auto">
            <button
              type="button"
              onClick={() => setActiveCategory('All')}
              className={`w-full text-left px-3 py-2 rounded-md text-xs font-medium transition-colors flex items-center justify-between cursor-pointer ${
                activeCategory === 'All'
                  ? 'bg-[#00ADE4]/15 text-[#38C6F4]'
                  : 'text-[#9BA5BA] hover:text-white hover:bg-[#161B26]'
              }`}
            >
              <span>All Steps</span>
              <span className="text-[11px] font-mono tabular-nums opacity-75">
                {stageSteps.length}
              </span>
            </button>

            <div className="my-2 border-t border-[#1D2230]" />

            {categories.map((cat) => {
              const count = stageSteps.filter((s) => s.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`w-full text-left px-3 py-2 rounded-md text-xs font-medium transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    activeCategory === cat
                      ? 'bg-[#00ADE4]/15 text-[#38C6F4]'
                      : 'text-[#9BA5BA] hover:text-white hover:bg-[#161B26]'
                  }`}
                >
                  <span className="truncate">{cat}</span>
                  <span className="text-[11px] font-mono tabular-nums opacity-75">{count}</span>
                </button>
              );
            })}
          </aside>

          <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
            {filtered.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#7B859C]">
                No matching steps found for "{search}".
              </div>
            ) : (
              filtered.map((item) => (
                <div
                  key={item.type}
                  className="p-3.5 rounded-lg border border-[#252C3D] bg-[#0E121B] hover:border-[#36415C] transition-colors flex items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-md bg-[#151A26] border border-[#242C3F] flex items-center justify-center shrink-0 mt-0.5">
                      {getStepIcon(item.category)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-white">{item.label}</span>
                        <span className="text-[11px] text-[#7B859C]">· {item.category}</span>
                      </div>
                      <p className="text-[11px] text-[#8C96AA] mt-0.5 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectStep(item.type)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white shrink-0 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Step</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
