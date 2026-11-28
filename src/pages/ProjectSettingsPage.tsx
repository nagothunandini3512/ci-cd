import React, { useEffect, useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { Layout } from '../components/Layout';
import { useApp } from '../context/AppContext';

export const ProjectSettingsPage: React.FC = () => {
  const { activeProject, updateProjectSettings, resetAllData } = useApp();

  const [name, setName] = useState(activeProject.name);
  const [description, setDescription] = useState(activeProject.description);
  const [defaultBranch, setDefaultBranch] = useState(activeProject.defaultBranch);
  const [gitSyncEnabled, setGitSyncEnabled] = useState(activeProject.gitSyncEnabled);
  const [gitSyncRepo, setGitSyncRepo] = useState(activeProject.gitSyncRepo || '');

  useEffect(() => {
    setName(activeProject.name);
    setDescription(activeProject.description);
    setDefaultBranch(activeProject.defaultBranch);
    setGitSyncEnabled(activeProject.gitSyncEnabled);
    setGitSyncRepo(activeProject.gitSyncRepo || '');
  }, [activeProject]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateProjectSettings(activeProject.id, {
      name,
      description,
      defaultBranch,
      gitSyncEnabled,
      gitSyncRepo,
    });
  };

  return (
    <Layout
      breadcrumbs={[
        { label: activeProject.orgName, to: '/' },
        { label: activeProject.name, to: '/' },
        { label: 'Project Settings' },
      ]}
    >
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Project Settings</h1>
          <p className="text-xs text-[#8C96AA] mt-0.5">
            Configure project metadata, Git Experience synchronization, RBAC members, and workspace data.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="rounded-lg border border-[#232836] bg-[#121620] p-6 space-y-4"
        >
          <h2 className="text-sm font-semibold text-white">General & Git Experience</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#C8D0E0] mb-1">Project Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#C8D0E0] mb-1">Default Git Branch</label>
              <input
                type="text"
                value={defaultBranch}
                onChange={(e) => setDefaultBranch(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs font-mono text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#C8D0E0] mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
            />
          </div>

          <div className="pt-2 space-y-3">
            <label className="flex items-center gap-2 text-xs text-[#D5DAE6]">
              <input
                type="checkbox"
                checked={gitSyncEnabled}
                onChange={(e) => setGitSyncEnabled(e.target.checked)}
              />
              <span>Enable Bi-Directional Git Experience Sync</span>
            </label>
            {gitSyncEnabled && (
              <div>
                <label className="block text-xs text-[#C8D0E0] mb-1">Default Sync Repository URL</label>
                <input
                  type="text"
                  value={gitSyncRepo}
                  onChange={(e) => setGitSyncRepo(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs font-mono text-white"
                />
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#1E2332] flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Settings</span>
            </button>
          </div>
        </form>

        {/* Project Members */}
        <div className="rounded-lg border border-[#232836] bg-[#121620] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#1E2332]">
            <h2 className="text-sm font-semibold text-white">Access Control & Members</h2>
          </div>
          <div className="divide-y divide-[#1D2230]">
            {activeProject.members.map((m) => (
              <div key={m.email} className="px-6 py-3 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-white">{m.name}</div>
                  <div className="text-[#7B859C] font-mono">{m.email}</div>
                </div>
                <span className="text-[#38C6F4] font-medium">{m.role}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Prototype State Reset */}
        <div className="rounded-lg border border-[#232836] bg-[#121620] p-6 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-white">Reset Local Workspace Data</h2>
            <p className="text-xs text-[#8C96AA] mt-0.5">
              Restore all pipelines, connectors, triggers, and execution history to initial defaults.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAllData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#2D3549] bg-[#181E2B] hover:bg-[#232B3D] text-xs font-medium text-[#D5DAE6] shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
        </div>
      </div>
    </Layout>
  );
};
