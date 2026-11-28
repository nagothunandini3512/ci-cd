import React, { useState } from 'react';
import { Edit3, Layers, Plus, Trash2, X } from 'lucide-react';
import { Layout } from '../components/Layout';
import { useApp } from '../context/AppContext';
import { EnvironmentItem, KeyValuePair } from '../types/cicd';
import { createId, formatRelativeTime, slugifyIdentifier } from '../utils/formatters';

export const EnvironmentsPage: React.FC = () => {
  const { state, activeProject, upsertEnvironment } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EnvironmentItem | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<'Production' | 'Non-Production'>('Non-Production');
  const [description, setDescription] = useState('');
  const [variables, setVariables] = useState<KeyValuePair[]>([]);

  const openModal = (env?: EnvironmentItem) => {
    if (env) {
      setEditing(env);
      setName(env.name);
      setType(env.type);
      setDescription(env.description);
      setVariables(env.variables.map((v) => ({ ...v })));
    } else {
      setEditing(null);
      setName('');
      setType('Non-Production');
      setDescription('');
      setVariables([{ key: 'LOG_LEVEL', value: 'INFO' }]);
    }
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    upsertEnvironment({
      id: editing?.id || createId('env'),
      name: name.trim(),
      identifier: editing?.identifier || slugifyIdentifier(name),
      type,
      description: description.trim(),
      variables: variables.filter((v) => v.key.trim() !== ''),
      infrastructureIds: editing?.infrastructureIds || [],
      activeDeployments: editing?.activeDeployments ?? 0,
      updatedAt: new Date().toISOString(),
    });
    setModalOpen(false);
  };

  return (
    <Layout
      breadcrumbs={[
        { label: activeProject.orgName, to: '/' },
        { label: activeProject.name, to: '/' },
        { label: 'Environments' },
      ]}
      headerActions={
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Environment</span>
        </button>
      }
    >
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Environments</h1>
          <p className="text-xs text-[#8C96AA] mt-0.5">
            Define deployment tiers, environment-scoped configuration overrides, and attached infrastructure.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.environments.map((env) => {
            const linkedInfras = state.infrastructures.filter((i) => i.environmentId === env.id);
            return (
              <div
                key={env.id}
                className="rounded-lg border border-[#232836] bg-[#121620] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[#38C6F4]" />
                      <h2 className="text-sm font-semibold text-white">{env.name}</h2>
                      <span
                        className={`text-[11px] font-medium ${
                          env.type === 'Production' ? 'text-amber-400' : 'text-[#8C96AA]'
                        }`}
                      >
                        · {env.type}
                      </span>
                    </div>
                    <p className="text-xs text-[#8C96AA] mt-1">{env.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openModal(env)}
                    className="p-1.5 rounded text-[#8C96AA] hover:text-white hover:bg-[#1E2434] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#1D2230] text-xs">
                  <div>
                    <div className="text-[#6B768C]">Infrastructures</div>
                    <div className="text-white font-mono tabular-nums mt-0.5">
                      {linkedInfras.length}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#6B768C]">Active Services</div>
                    <div className="text-white font-mono tabular-nums mt-0.5">
                      {env.activeDeployments}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#6B768C]">Updated</div>
                    <div className="text-[#9BA5BA] tabular-nums mt-0.5">
                      {formatRelativeTime(env.updatedAt)}
                    </div>
                  </div>
                </div>

                {env.variables.length > 0 && (
                  <div className="pt-2 border-t border-[#1D2230] space-y-1">
                    <div className="text-[11px] font-medium text-[#7B859C]">Environment Variables</div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[#C8D0E0]">
                      {env.variables.map((v, i) => (
                        <span key={i}>
                          <span className="text-[#38C6F4]">{v.key}</span>={v.value}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-xl border border-[#282F42] bg-[#121620] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                {editing ? 'Edit Environment' : 'Create Environment'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-[#8C96AA] hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#C8D0E0] mb-1">Environment Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#C8D0E0] mb-1">Environment Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                  >
                    <option value="Non-Production">Non-Production</option>
                    <option value="Production">Production</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#C8D0E0] mb-1">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs text-[#C8D0E0]">Variables</label>
                  <button
                    type="button"
                    onClick={() => setVariables((p) => [...p, { key: '', value: '' }])}
                    className="text-xs text-[#38C6F4] hover:underline"
                  >
                    + Add Variable
                  </button>
                </div>
                <div className="space-y-2">
                  {variables.map((v, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        placeholder="KEY"
                        value={v.key}
                        onChange={(e) => {
                          const next = [...variables];
                          next[i] = { ...next[i], key: e.target.value };
                          setVariables(next);
                        }}
                        className="flex-1 px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs font-mono text-white"
                      />
                      <input
                        placeholder="VALUE"
                        value={v.value}
                        onChange={(e) => {
                          const next = [...variables];
                          next[i] = { ...next[i], value: e.target.value };
                          setVariables(next);
                        }}
                        className="flex-1 px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs font-mono text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setVariables((p) => p.filter((_, idx) => idx !== i))}
                        className="p-1 text-[#6B768C] hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-3.5 py-2 rounded-md border border-[#2B3347] text-xs text-[#D5DAE6]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
              >
                Save Environment
              </button>
            </div>
          </form>
        </div>
      )}
    </Layout>
  );
};
