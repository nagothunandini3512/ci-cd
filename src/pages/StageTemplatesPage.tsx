import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock,
  Copy,
  Edit3,
  Folder,
  FolderOpen,
  FolderPlus,
  Layers,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { ApplicationType, InfraProvider, StageTemplate } from '../types/cicd';
import { formatRelativeTime } from '../utils/formatters';
import { getTemplateTotalSteps } from '../data/stageTemplates';

function getTemplateWorkloadLabel(tpl: StageTemplate): string {
  const appType = tpl.applicationType || 'WebApplication';
  if (appType === 'Infrastructure') {
    return `Infrastructure · ${tpl.infraProvider || 'Terraform'}`;
  }
  if (appType === 'LLMApplication') return 'LLM Application';
  if (appType === 'MLApplication') return 'ML Application';
  return 'Web Application';
}

export const StageTemplatesPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    state,
    activeProject,
    createStageTemplate,
    renameStageTemplate,
    duplicateStageTemplate,
    deleteStageTemplate,
  } = useApp();

  const [search, setSearch] = useState('');
  const [workloadFilter, setWorkloadFilter] = useState<'All' | 'WebApplication' | 'Infrastructure' | 'AI'>('All');
  const [viewMode, setViewMode] = useState<'cards' | 'rows'>('cards');

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newAppType, setNewAppType] = useState<ApplicationType>('WebApplication');
  const [newInfraProvider, setNewInfraProvider] = useState<InfraProvider>('Terraform');

  // Rename modal
  const [renameTarget, setRenameTarget] = useState<StageTemplate | null>(null);
  const [renameName, setRenameName] = useState('');
  const [renameDesc, setRenameDesc] = useState('');

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<StageTemplate | null>(null);

  const stageTemplates = state.stageTemplates || [];

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stageTemplates.filter((t) => {
      const appType = t.applicationType || 'WebApplication';
      const matchesWorkload =
        workloadFilter === 'All' ||
        (workloadFilter === 'WebApplication' && appType === 'WebApplication') ||
        (workloadFilter === 'Infrastructure' && appType === 'Infrastructure') ||
        (workloadFilter === 'AI' &&
          (appType === 'LLMApplication' || appType === 'MLApplication'));
      if (!matchesWorkload) return false;
      if (!q) return true;
      const stageMatch = (t.stages || []).some(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.steps.some((st) => st.name.toLowerCase().includes(q))
      );
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        getTemplateWorkloadLabel(t).toLowerCase().includes(q) ||
        stageMatch
      );
    });
  }, [stageTemplates, search, workloadFilter]);

  const handleOpenCreate = () => {
    setNewName('');
    setNewDescription('');
    setNewAppType(workloadFilter === 'Infrastructure' ? 'Infrastructure' : 'WebApplication');
    setNewInfraProvider('Terraform');
    setCreateOpen(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created = createStageTemplate({
      name: newName.trim(),
      description: newDescription.trim(),
      applicationType: newAppType,
      infraProvider: newAppType === 'Infrastructure' ? newInfraProvider : undefined,
    });
    setCreateOpen(false);
    navigate(`/stage-templates/${created.id}`);
  };

  const handleOpenRename = (tpl: StageTemplate) => {
    setRenameTarget(tpl);
    setRenameName(tpl.name);
    setRenameDesc(tpl.description);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameName.trim()) return;
    renameStageTemplate(renameTarget.id, renameName.trim(), renameDesc);
    setRenameTarget(null);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    deleteStageTemplate(deleteTarget.id);
    setDeleteTarget(null);
  };

  return (
    <Layout
      breadcrumbs={[
        { label: activeProject.orgName, to: '/' },
        { label: activeProject.name, to: '/' },
        { label: 'Stage Template Library' },
      ]}
      headerActions={
        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create Stage Template</span>
        </button>
      }
    >
      <div className="space-y-5">
        {/* Page Heading */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#141A28] border border-[#24304B] flex items-center justify-center">
                <Folder className="w-4 h-4 text-[#38C6F4]" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white tracking-tight">
                  Stage Template Library
                </h1>
                <p className="text-xs text-[#8C96AA] mt-0.5">
                  Organize reusable, preconfigured multi-stage folders. Import any folder into a branch pipeline as an independent editable copy.
                </p>
              </div>
            </div>
          </div>

          <div className="text-xs font-mono text-[#7B859C] bg-[#121620] border border-[#212737] rounded-md px-3 py-1.5">
            {stageTemplates.length} template folder{stageTemplates.length === 1 ? '' : 's'} saved
          </div>
        </div>

        {/* Search, Workload Filter & View Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
            <div className="relative flex-1 max-w-sm min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#6B768C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search template folders, stages, steps..."
                className="w-full pl-8 pr-3 py-2 rounded-md bg-[#121620] border border-[#252B3B] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
              />
            </div>

            <div className="inline-flex items-center rounded-md border border-[#252B3B] bg-[#121620] p-0.5">
              {(
                [
                  { id: 'All', label: 'All' },
                  { id: 'WebApplication', label: 'Web App' },
                  { id: 'Infrastructure', label: 'Infrastructure' },
                  { id: 'AI', label: 'LLM / ML' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorkloadFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded text-xs font-medium cursor-pointer transition-colors ${
                    workloadFilter === tab.id
                      ? 'bg-[#1D2538] text-white'
                      : 'text-[#8C96AA] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="inline-flex items-center rounded-md border border-[#252B3B] bg-[#121620] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-[#1D2538] text-white'
                  : 'text-[#8C96AA] hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Folders</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('rows')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium cursor-pointer ${
                viewMode === 'rows'
                  ? 'bg-[#1D2538] text-white'
                  : 'text-[#8C96AA] hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Rows</span>
            </button>
          </div>
        </div>

        {/* Empty State */}
        {filteredTemplates.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#2C354B] bg-[#11151E] py-14 px-6 text-center">
            <div className="w-11 h-11 rounded-lg bg-[#161E2E] border border-[#28334D] flex items-center justify-center mx-auto mb-3">
              <FolderPlus className="w-5 h-5 text-[#38C6F4]" />
            </div>
            <h3 className="text-sm font-semibold text-white">
              {search.trim() ? 'No matching Stage Templates' : 'No Stage Templates yet'}
            </h3>
            <p className="text-xs text-[#8C96AA] mt-1 max-w-md mx-auto">
              {search.trim()
                ? 'Try clearing your search filter or create a new Stage Template folder.'
                : 'Create your first Stage Template folder and add only the stages and steps your teams need.'}
            </p>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Stage Template</span>
            </button>
          </div>
        ) : viewMode === 'cards' ? (
          /* Folder Cards Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredTemplates.map((tpl) => {
              const stageCount = tpl.stages.length;
              const stepCount = getTemplateTotalSteps(tpl);
              return (
                <div
                  key={tpl.id}
                  onClick={() => navigate(`/stage-templates/${tpl.id}`)}
                  className="group rounded-xl border border-[#23293A] hover:border-[#00ADE4]/70 bg-[#11151E] hover:bg-[#131926] transition-all flex flex-col justify-between cursor-pointer overflow-hidden shadow-sm"
                >
                  {/* Folder Top Tab Accent */}
                  <div className="h-1 w-full bg-gradient-to-r from-[#0278D5]/60 via-[#00ADE4]/60 to-transparent opacity-60 group-hover:opacity-100 transition-opacity" />

                  <div className="p-5 space-y-4 flex-1">
                    {/* Folder Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-[#161D2C] border border-[#27324C] group-hover:border-[#00ADE4]/50 flex items-center justify-center shrink-0">
                          <Folder className="w-5 h-5 text-amber-400 group-hover:hidden" />
                          <FolderOpen className="w-5 h-5 text-[#38C6F4] hidden group-hover:block" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-sm font-semibold text-white group-hover:text-[#38C6F4] transition-colors truncate">
                            {tpl.name}
                          </h2>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[#7B859C] mt-0.5">
                            <span
                              className={
                                tpl.applicationType === 'Infrastructure'
                                  ? 'text-emerald-400'
                                  : 'text-[#9BA5BA]'
                              }
                            >
                              {getTemplateWorkloadLabel(tpl)}
                            </span>
                            <span>·</span>
                            <span className="text-[#38C6F4]">
                              {stageCount} {stageCount === 1 ? 'stage' : 'stages'}
                            </span>
                            <span>·</span>
                            <span>
                              {stepCount} {stepCount === 1 ? 'step' : 'steps'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Description */}
                    <p className="text-xs text-[#9BA5BA] line-clamp-2 leading-relaxed min-h-[2.25rem]">
                      {tpl.description || 'Reusable multi-stage template folder.'}
                    </p>

                    {/* Stages Contained Inside Folder */}
                    <div className="rounded-lg border border-[#1E2434] bg-[#0B0E15] p-3 space-y-1.5">
                      <div className="text-[11px] font-medium text-[#7B859C] flex items-center justify-between">
                        <span>Stages Inside Folder</span>
                        <span>Steps</span>
                      </div>

                      {tpl.stages.length === 0 ? (
                        <div className="text-xs text-[#6B768C] italic py-1">
                          Empty folder — open to add stages
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {tpl.stages.map((st, idx) => (
                            <div
                              key={st.id}
                              className="flex items-center justify-between gap-2 text-xs py-0.5"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-[10px] font-mono text-[#5F6980] w-4 shrink-0">
                                  {idx + 1}.
                                </span>
                                <Layers className="w-3 h-3 text-[#38C6F4] shrink-0" />
                                <span className="text-[#E2E8F5] truncate">{st.name}</span>
                              </div>
                              <span className="text-[11px] font-mono text-[#8C96AA] shrink-0 tabular-nums">
                                ({st.steps.length} {st.steps.length === 1 ? 'step' : 'steps'})
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer & Actions */}
                  <div
                    className="px-4 py-3 border-t border-[#1D2332] bg-[#0E121B] flex items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span
                      className="inline-flex items-center gap-1 text-[11px] text-[#7B859C]"
                      title={new Date(tpl.updatedAt).toLocaleString()}
                    >
                      <Clock className="w-3 h-3" />
                      <span>Updated {formatRelativeTime(tpl.updatedAt)}</span>
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/stage-templates/${tpl.id}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0278D5]/15 hover:bg-[#0278D5]/30 border border-[#0278D5]/40 text-[11px] font-semibold text-[#38C6F4] cursor-pointer"
                        title="Open Folder"
                      >
                        <FolderOpen className="w-3 h-3" />
                        <span>Open</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/stage-templates/${tpl.id}`)}
                        className="p-1.5 rounded border border-[#252C3D] bg-[#141925] hover:bg-[#1E2536] text-[#9BA5BA] hover:text-white cursor-pointer"
                        title="Edit Stages & Steps"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenRename(tpl)}
                        className="p-1.5 rounded border border-[#252C3D] bg-[#141925] hover:bg-[#1E2536] text-[#9BA5BA] hover:text-white cursor-pointer"
                        title="Rename Template"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateStageTemplate(tpl.id)}
                        className="p-1.5 rounded border border-[#252C3D] bg-[#141925] hover:bg-[#1E2536] text-[#9BA5BA] hover:text-[#38C6F4] cursor-pointer"
                        title="Duplicate Template"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(tpl)}
                        className="p-1.5 rounded border border-[#252C3D] bg-[#141925] hover:bg-rose-950/40 text-[#9BA5BA] hover:text-rose-400 cursor-pointer"
                        title="Delete Template"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Folder Rows View */
          <div className="rounded-xl border border-[#222838] bg-[#11151E] overflow-hidden divide-y divide-[#1D2332]">
            {filteredTemplates.map((tpl) => {
              const stageCount = tpl.stages.length;
              const stepCount = getTemplateTotalSteps(tpl);
              return (
                <div
                  key={tpl.id}
                  onClick={() => navigate(`/stage-templates/${tpl.id}`)}
                  className="p-4 hover:bg-[#151B28] transition-colors flex flex-wrap items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-[260px] flex-1">
                    <div className="w-9 h-9 rounded-lg bg-[#161D2C] border border-[#27324C] flex items-center justify-center shrink-0 mt-0.5">
                      <Folder className="w-4 h-4 text-amber-400" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-white">{tpl.name}</span>
                        <span
                          className={`text-[11px] font-mono ${
                            tpl.applicationType === 'Infrastructure'
                              ? 'text-emerald-400'
                              : 'text-[#8C96AA]'
                          }`}
                        >
                          {getTemplateWorkloadLabel(tpl)}
                        </span>
                        <span className="text-[11px] font-mono text-[#38C6F4]">
                          {stageCount} {stageCount === 1 ? 'stage' : 'stages'} · {stepCount}{' '}
                          {stepCount === 1 ? 'step' : 'steps'}
                        </span>
                      </div>
                      <p className="text-xs text-[#8C96AA] line-clamp-1">{tpl.description}</p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {tpl.stages.map((st) => (
                          <span
                            key={st.id}
                            className="px-2 py-0.5 rounded bg-[#0B0E15] border border-[#232A3C] text-[11px] text-[#D5DAE6]"
                          >
                            {st.name} ({st.steps.length})
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-3 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-xs text-[#7B859C] tabular-nums hidden sm:inline">
                      Updated {formatRelativeTime(tpl.updatedAt)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => navigate(`/stage-templates/${tpl.id}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Open Folder</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenRename(tpl)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#283044] bg-[#141925] hover:bg-[#1E2536] text-xs text-[#D5DAE6] cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Rename</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateStageTemplate(tpl.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#283044] bg-[#141925] hover:bg-[#1E2536] text-xs text-[#D5DAE6] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(tpl)}
                        className="p-1.5 rounded border border-[#283044] bg-[#141925] hover:bg-rose-950/40 text-[#8C96AA] hover:text-rose-400 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Stage Template Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FolderPlus className="w-4 h-4 text-[#38C6F4]" />
                <div>
                  <h2 className="text-base font-semibold text-white">Create Stage Template</h2>
                  <p className="text-xs text-[#8C96AA] mt-0.5">
                    Create a new template folder, then add and configure stages inside it.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1E2434] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
                  Template Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                  autoFocus
                  placeholder={
                    newAppType === 'Infrastructure'
                      ? 'e.g., Terraform AWS VPC + Plan/Apply, CloudFormation Stack'
                      : 'e.g., Java Microservice, Python API, Docker Security'
                  }
                  className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
                    Workload Type
                  </label>
                  <select
                    value={newAppType}
                    onChange={(e) => setNewAppType(e.target.value as ApplicationType)}
                    className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
                  >
                    <option value="WebApplication">Web Application</option>
                    <option value="Infrastructure">Infrastructure (IaC)</option>
                    <option value="LLMApplication">LLM Application</option>
                    <option value="MLApplication">ML Application</option>
                  </select>
                </div>

                {newAppType === 'Infrastructure' && (
                  <div>
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
                      IaC Engine
                    </label>
                    <select
                      value={newInfraProvider}
                      onChange={(e) => setNewInfraProvider(e.target.value as InfraProvider)}
                      className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
                    >
                      <option value="Terraform">Terraform (HCL)</option>
                      <option value="CloudFormation">AWS CloudFormation</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Describe the stages and purpose of this template folder..."
                  className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white resize-none"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newName.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Create & Open Folder</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Stage Template Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4">
          <form
            onSubmit={handleRenameSubmit}
            className="w-full max-w-md rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Rename Stage Template</h2>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1E2434] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
                  Template Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={renameName}
                  onChange={(e) => setRenameName(e.target.value)}
                  required
                  autoFocus
                  className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={renameDesc}
                  onChange={(e) => setRenameDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white resize-none"
                />
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!renameName.trim()}
                className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-md rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">Delete Stage Template?</h2>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1E2434] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-xs text-[#C8D0E0] space-y-2">
              <p>
                Are you sure you want to delete{' '}
                <span className="font-semibold text-white">"{deleteTarget.name}"</span>?
              </p>
              <p className="text-[#8C96AA]">
                Existing branch pipelines that previously imported this template will not be affected.
              </p>
            </div>
            <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-md bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
              >
                Delete Template
              </button>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};
