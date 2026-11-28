import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Folder,
  FolderOpen,
  Layers,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { ApplicationType, InfraProvider, PipelineStage, StageTemplate } from '../types/cicd';
import { STAGE_METADATA } from '../data/stepCatalog';
import {
  cloneStagesForImport,
  getTemplateTotalSteps,
  TemplateResolutionContext,
} from '../data/stageTemplates';

function templateScopeLabel(tpl: StageTemplate): string {
  const appType = tpl.applicationType || 'WebApplication';
  if (appType === 'Infrastructure') {
    return `Infra · ${tpl.infraProvider || 'Terraform'}`;
  }
  if (appType === 'LLMApplication') return 'LLM App';
  if (appType === 'MLApplication') return 'ML App';
  return 'Web App';
}

interface AddStageChoiceModalProps {
  isOpen: boolean;
  stageTemplates: StageTemplate[];
  resolutionContext: TemplateResolutionContext;
  applicationType?: ApplicationType;
  infraProvider?: InfraProvider;
  isParallel?: boolean;
  onClose: () => void;
  onChooseCreateNew: () => void;
  onImportStagesFromTemplate: (stages: PipelineStage[], template: StageTemplate) => void;
  onOpenTemplateLibrary?: () => void;
}

export const AddStageChoiceModal: React.FC<AddStageChoiceModalProps> = ({
  isOpen,
  stageTemplates,
  resolutionContext,
  applicationType,
  infraProvider = 'Terraform',
  isParallel,
  onClose,
  onChooseCreateNew,
  onImportStagesFromTemplate,
  onOpenTemplateLibrary,
}) => {
  const [view, setView] = useState<'choice' | 'templates'>('choice');
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'matching' | 'all'>('matching');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');

  const matchingTemplates = useMemo(() => {
    if (!applicationType) return stageTemplates;
    return stageTemplates.filter((t) => (t.applicationType || 'WebApplication') === applicationType);
  }, [stageTemplates, applicationType]);

  const sortedTemplates = useMemo(() => {
    const baseList =
      scopeFilter === 'matching' && applicationType && matchingTemplates.length > 0
        ? matchingTemplates
        : stageTemplates;
    return [...baseList].sort((a, b) => {
      const aAppMatch = applicationType
        ? (a.applicationType || 'WebApplication') === applicationType
          ? 1
          : 0
        : 0;
      const bAppMatch = applicationType
        ? (b.applicationType || 'WebApplication') === applicationType
          ? 1
          : 0
        : 0;
      if (aAppMatch !== bAppMatch) return bAppMatch - aAppMatch;
      if (applicationType === 'Infrastructure') {
        const aProv = a.infraProvider === infraProvider ? 1 : 0;
        const bProv = b.infraProvider === infraProvider ? 1 : 0;
        if (aProv !== bProv) return bProv - aProv;
      }
      return 0;
    });
  }, [stageTemplates, matchingTemplates, scopeFilter, applicationType, infraProvider]);

  useEffect(() => {
    if (isOpen) {
      setView('choice');
      setSearch('');
      setScopeFilter(applicationType && matchingTemplates.length > 0 ? 'matching' : 'all');
      const firstMatch =
        (applicationType &&
          stageTemplates.find(
            (t) =>
              (t.applicationType || 'WebApplication') === applicationType &&
              (applicationType !== 'Infrastructure' || t.infraProvider === infraProvider)
          )) ||
        matchingTemplates[0] ||
        stageTemplates[0];
      setSelectedTemplateId(firstMatch?.id || '');
    }
  }, [isOpen, stageTemplates, matchingTemplates, applicationType, infraProvider]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedTemplates;
    return sortedTemplates.filter((t) => {
      const matchesStages = (t.stages || []).some(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.steps.some((st) => st.name.toLowerCase().includes(q))
      );
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        templateScopeLabel(t).toLowerCase().includes(q) ||
        matchesStages
      );
    });
  }, [sortedTemplates, search]);

  const selectedTemplate = useMemo(
    () =>
      filteredTemplates.find((t) => t.id === selectedTemplateId) ||
      stageTemplates.find((t) => t.id === selectedTemplateId) ||
      filteredTemplates[0] ||
      null,
    [stageTemplates, selectedTemplateId, filteredTemplates]
  );

  if (!isOpen) return null;

  const handleConfirmTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTemplate || selectedTemplate.stages.length === 0) return;
    const cloned = cloneStagesForImport(selectedTemplate);
    onImportStagesFromTemplate(cloned, selectedTemplate);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4">
      {view === 'choice' ? (
        <div className="w-full max-w-xl rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                {isParallel ? 'Add Parallel Stage' : 'Add Stage to Pipeline'}
              </h2>
              <p className="text-xs text-[#8C96AA] mt-0.5">
                Create a new stage of any type or import stages from a saved Stage Template folder.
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

          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => {
                onClose();
                onChooseCreateNew();
              }}
              className="p-5 rounded-xl border border-[#252C3D] bg-[#0E121B] hover:border-[#00ADE4] hover:bg-[#121926] text-left transition-all cursor-pointer flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-lg bg-[#151B29] border border-[#263047] flex items-center justify-center">
                  <Layers className="w-5 h-5 text-[#38C6F4]" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white group-hover:text-[#38C6F4] transition-colors">
                    1. Create New Stage
                  </h3>
                  <p className="text-xs text-[#8C96AA] mt-1 leading-relaxed">
                    {applicationType === 'Infrastructure'
                      ? infraProvider === 'CloudFormation'
                        ? 'Choose a CloudFormation stage type (Source Control, Validate, Package, IaC Security, Change Set, Approval, Deploy, etc.) and configure steps.'
                        : 'Choose a Terraform stage type (Source Control, Format, Validate, IaC Security, Plan, Approval, Apply, Destroy, etc.) and configure steps.'
                      : 'Choose a stage type (Build, Security, Containerization, Deployment, etc.) and configure steps manually.'}
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D5DAE6] group-hover:text-[#38C6F4]">
                <Plus className="w-3.5 h-3.5" />
                <span>Create Empty Stage</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setView('templates')}
              className="p-5 rounded-xl border border-[#252C3D] bg-[#0E121B] hover:border-emerald-400/80 hover:bg-[#101C1D] text-left transition-all cursor-pointer flex flex-col justify-between gap-4 group"
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-lg bg-[#151B29] border border-[#263047] flex items-center justify-center">
                  <FolderOpen className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white group-hover:text-emerald-300 transition-colors">
                    2. Import Stage Template
                  </h3>
                  <p className="text-xs text-[#8C96AA] mt-1 leading-relaxed">
                    Browse saved Stage Template folders ({stageTemplates.length} available) and import preconfigured stages & steps.
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D5DAE6] group-hover:text-emerald-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Browse Stage Templates</span>
              </div>
            </button>
          </div>

          <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex items-center justify-between">
            {onOpenTemplateLibrary ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTemplateLibrary();
                }}
                className="text-xs font-medium text-[#38C6F4] hover:underline cursor-pointer"
              >
                Manage Stage Template Library →
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleConfirmTemplate}
          className="w-full max-w-4xl rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setView('choice')}
                className="p-1.5 rounded-md border border-[#283044] bg-[#10141E] text-[#9BA5BA] hover:text-white cursor-pointer"
                title="Back"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <div>
                <h2 className="text-base font-semibold text-white">
                  Import Stage Template for{' '}
                  <span className="font-mono text-[#38C6F4]">{resolutionContext.branchName}</span>
                </h2>
                <p className="text-xs text-[#8C96AA] mt-0.5">
                  Select a folder to preview its stages and steps before importing an independent copy.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1E2434] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-[#1E2332] bg-[#0E121B] p-4 flex flex-col gap-3 overflow-y-auto">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#6B768C] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search templates, stages, steps..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#0B0D12] border border-[#252B3B] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
                />
              </div>

              {applicationType && matchingTemplates.length > 0 && (
                <div className="inline-flex items-center rounded-md border border-[#252B3B] bg-[#0B0D12] p-0.5 w-full">
                  <button
                    type="button"
                    onClick={() => setScopeFilter('matching')}
                    className={`flex-1 py-1 rounded text-[11px] font-medium cursor-pointer ${
                      scopeFilter === 'matching'
                        ? 'bg-[#1D2538] text-white'
                        : 'text-[#8C96AA] hover:text-white'
                    }`}
                  >
                    {applicationType === 'Infrastructure'
                      ? `Infrastructure (${matchingTemplates.length})`
                      : `Matching Workload (${matchingTemplates.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScopeFilter('all')}
                    className={`flex-1 py-1 rounded text-[11px] font-medium cursor-pointer ${
                      scopeFilter === 'all'
                        ? 'bg-[#1D2538] text-white'
                        : 'text-[#8C96AA] hover:text-white'
                    }`}
                  >
                    All Templates ({stageTemplates.length})
                  </button>
                </div>
              )}

              <div className="space-y-2">
                {filteredTemplates.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#7B859C]">
                    No stage templates match your filter.
                  </div>
                ) : (
                  filteredTemplates.map((tpl) => {
                    const active = selectedTemplate?.id === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setSelectedTemplateId(tpl.id)}
                        className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#00ADE4] bg-[#00ADE4]/12'
                            : 'border-[#212737] bg-[#121620] hover:border-[#343E57]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white truncate">
                            {active ? (
                              <FolderOpen className="w-3.5 h-3.5 text-[#38C6F4] shrink-0" />
                            ) : (
                              <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            )}
                            <span className="truncate">{tpl.name}</span>
                          </span>
                          <span className="text-[11px] font-mono text-[#38C6F4] shrink-0">
                            {tpl.stages.length} stages
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <span
                            className={`text-[10px] font-mono ${
                              tpl.applicationType === 'Infrastructure'
                                ? 'text-emerald-400'
                                : 'text-[#7B859C]'
                            }`}
                          >
                            {templateScopeLabel(tpl)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#9BA5BA] mt-1 line-clamp-2">
                          {tpl.description}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="lg:col-span-7 p-5 overflow-y-auto space-y-4">
              {selectedTemplate ? (
                <>
                  <div className="pb-3 border-b border-[#1E2332]">
                    <h3 className="text-sm font-semibold text-white">{selectedTemplate.name}</h3>
                    <p className="text-xs text-[#8C96AA] mt-0.5">{selectedTemplate.description}</p>
                    <div className="text-[11px] font-mono text-[#38C6F4] mt-1.5">
                      {selectedTemplate.stages.length} stage(s) · {getTemplateTotalSteps(selectedTemplate)} step(s)
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {selectedTemplate.stages.map((st, idx) => (
                      <div
                        key={st.id}
                        className="rounded-lg border border-[#22293A] bg-[#0E121B] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-white">
                            {idx + 1}. {st.name}{' '}
                            <span className="text-[#38C6F4] font-normal">
                              ({STAGE_METADATA[st.type]?.label || st.type})
                            </span>
                          </span>
                          <span className="text-[11px] text-[#7B859C]">
                            {st.steps.length} step(s)
                          </span>
                        </div>
                        {st.steps.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {st.steps.map((step) => (
                              <span
                                key={step.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#141A27] border border-[#252E44] text-[11px] text-[#D5DAE6]"
                              >
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                <span>{step.name}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="py-12 text-center text-xs text-[#7B859C]">
                  Select a Stage Template folder on the left to preview its contents.
                </div>
              )}
            </div>
          </div>

          <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setView('choice')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!selectedTemplate || selectedTemplate.stages.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Import Stages from Template</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
