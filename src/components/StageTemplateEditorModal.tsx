import React, { useEffect, useState } from 'react';
import { FolderPlus, Save, X } from 'lucide-react';
import { ApplicationType, InfraProvider, PipelineStage, StageTemplate } from '../types/cicd';
import { createStageTemplateFromStage } from '../data/stageTemplates';

interface StageTemplateEditorModalProps {
  isOpen: boolean;
  sourceStage?: PipelineStage | null;
  applicationType?: ApplicationType;
  infraProvider?: InfraProvider;
  onClose: () => void;
  onSaveTemplate: (template: StageTemplate) => void;
}

export const StageTemplateEditorModal: React.FC<StageTemplateEditorModalProps> = ({
  isOpen,
  sourceStage,
  applicationType = 'WebApplication',
  infraProvider = 'Terraform',
  onClose,
  onSaveTemplate,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedAppType, setSelectedAppType] = useState<ApplicationType>(applicationType);
  const [selectedInfraProvider, setSelectedInfraProvider] =
    useState<InfraProvider>(infraProvider);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedAppType(applicationType);
    setSelectedInfraProvider(infraProvider);
    if (sourceStage) {
      setName(`${sourceStage.name} Template`);
      setDescription(
        sourceStage.description || `Stage template folder created from ${sourceStage.name}.`
      );
    } else {
      setName('');
      setDescription('');
    }
  }, [isOpen, sourceStage, applicationType, infraProvider]);

  if (!isOpen || !sourceStage) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const created = createStageTemplateFromStage(sourceStage, {
      name: name.trim(),
      description: description.trim(),
      applicationType: selectedAppType,
      infraProvider:
        selectedAppType === 'Infrastructure' ? selectedInfraProvider : undefined,
    });
    onSaveTemplate(created);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FolderPlus className="w-4 h-4 text-[#38C6F4]" />
            <div>
              <h2 className="text-base font-semibold text-white">Save Stage to Template Library</h2>
              <p className="text-xs text-[#8C96AA] mt-0.5">
                Create a new Stage Template folder containing "{sourceStage.name}".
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

        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
              Template Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
              placeholder="e.g., Security Compliance Stage"
              className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
                Workload Scope
              </label>
              <select
                value={selectedAppType}
                onChange={(e) => setSelectedAppType(e.target.value as ApplicationType)}
                className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
              >
                <option value="WebApplication">Web Application</option>
                <option value="Infrastructure">Infrastructure</option>
                <option value="LLMApplication">LLM Application</option>
                <option value="MLApplication">ML Application</option>
              </select>
            </div>

            {selectedAppType === 'Infrastructure' && (
              <div>
                <label className="block text-xs font-medium text-[#C8D0E0] mb-1.5">
                  IaC Engine
                </label>
                <select
                  value={selectedInfraProvider}
                  onChange={(e) => setSelectedInfraProvider(e.target.value as InfraProvider)}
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
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the stages and steps included in this template folder..."
              className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white resize-none"
            />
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
            disabled={!name.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Template</span>
          </button>
        </div>
      </form>
    </div>
  );
};
