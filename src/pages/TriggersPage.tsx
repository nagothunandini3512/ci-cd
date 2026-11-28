import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, Edit3, Play, Plus, Trash2, Webhook, X } from 'lucide-react';
import { Layout } from '../components/Layout';
import { DataTable, DataTableColumn } from '../components/DataTable';
import { StatusBadge } from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { TriggerItem, TriggerType } from '../types/cicd';
import { createId, formatRelativeTime, slugifyIdentifier } from '../utils/formatters';

export const TriggersPage: React.FC = () => {
  const { state, activeProject, upsertTrigger, deleteTrigger, startExecution, addToast } = useApp();
  const navigate = useNavigate();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TriggerItem | null>(null);
  const [inspectTrigger, setInspectTrigger] = useState<TriggerItem | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<TriggerType>('GitHubWebhook');
  const [pipelineId, setPipelineId] = useState(state.pipelines[0]?.id || '');
  const [repository, setRepository] = useState('acme-cloud/payment-gateway-api');
  const [branchPattern, setBranchPattern] = useState('main, release/*');
  const [cronExpression, setCronExpression] = useState('0 2 * * *');
  const [events, setEvents] = useState<string[]>(['Push', 'Pull Request']);
  const [enabled, setEnabled] = useState(true);

  const openNew = () => {
    setEditing(null);
    setName('');
    setType('GitHubWebhook');
    setPipelineId(state.pipelines[0]?.id || '');
    setRepository('acme-cloud/payment-gateway-api');
    setBranchPattern('main');
    setCronExpression('0 2 * * *');
    setEvents(['Push', 'Pull Request']);
    setEnabled(true);
    setModalOpen(true);
  };

  const openEdit = (t: TriggerItem) => {
    setEditing(t);
    setName(t.name);
    setType(t.type);
    setPipelineId(t.pipelineId);
    setRepository(t.repository || '');
    setBranchPattern(t.branchPattern || 'main');
    setCronExpression(t.cronExpression || '0 2 * * *');
    setEvents(t.events);
    setEnabled(t.enabled);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const pipe = state.pipelines.find((p) => p.id === pipelineId);
    const id = editing?.id || createId('trig');
    upsertTrigger({
      id,
      name: name.trim(),
      identifier: editing?.identifier || slugifyIdentifier(name),
      type,
      pipelineId,
      pipelineName: pipe?.name || 'unknown',
      enabled,
      repository: type.includes('Webhook') ? repository : undefined,
      branchPattern: type.includes('Webhook') ? branchPattern : undefined,
      cronExpression: type === 'Scheduled' ? cronExpression : undefined,
      events: type === 'Scheduled' ? [`Cron (${cronExpression})`] : events,
      webhookUrl: type.includes('Webhook')
        ? editing?.webhookUrl || `https://hooks.harness-paas.io/v1/webhooks/${id}`
        : undefined,
      lastTriggeredAt: editing?.lastTriggeredAt,
      totalExecutions: editing?.totalExecutions ?? 0,
      lastPayload: editing?.lastPayload,
    });
    setModalOpen(false);
  };

  const handleTestTrigger = (t: TriggerItem) => {
    const pipe = state.pipelines.find((p) => p.id === t.pipelineId);
    if (!pipe) return;
    const exec = startExecution(pipe, {
      branch: (t.branchPattern || 'main').split(',')[0].trim(),
      commitId: 'a91f4c2d08e712b3',
      environment: 'Staging Pre-Prod',
      namespace: 'payments-staging',
      dryRun: false,
      runtimeVariables: [{ key: 'TRIGGER_ID', value: t.identifier }],
      triggerType:
        t.type === 'GitHubWebhook'
          ? 'GitHub Webhook'
          : t.type === 'GitLabWebhook'
          ? 'GitLab Webhook'
          : t.type === 'Scheduled'
          ? 'Scheduled'
          : 'Manual',
    });
    upsertTrigger({
      ...t,
      lastTriggeredAt: new Date().toISOString(),
      totalExecutions: t.totalExecutions + 1,
      lastPayload: JSON.stringify(
        {
          trigger: t.identifier,
          ref: `refs/heads/${(t.branchPattern || 'main').split(',')[0].trim()}`,
          executionId: exec.id,
        },
        null,
        2
      ),
    });
    navigate(`/executions/${exec.id}`);
  };

  const toggleEvent = (ev: string) => {
    setEvents((prev) => (prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev]));
  };

  const columns: DataTableColumn<TriggerItem>[] = [
    {
      key: 'name',
      header: 'Trigger Name',
      render: (t) => (
        <div>
          <div className="font-semibold text-white flex items-center gap-1.5">
            <Webhook className="w-3.5 h-3.5 text-[#38C6F4]" />
            <span>{t.name}</span>
          </div>
          <div className="text-[11px] text-[#7B859C]">{t.type}</div>
        </div>
      ),
    },
    {
      key: 'pipeline',
      header: 'Target Pipeline',
      render: (t) => <span className="font-mono text-xs text-[#D5DAE6]">{t.pipelineName}</span>,
    },
    {
      key: 'conditions',
      header: 'Conditions / Schedule',
      render: (t) => (
        <div className="text-xs text-[#9BA5BA] font-mono">
          {t.cronExpression
            ? t.cronExpression
            : `${t.repository || ''} (${t.branchPattern || 'any'})`}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'State',
      render: (t) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            upsertTrigger({ ...t, enabled: !t.enabled });
          }}
          className="cursor-pointer"
          title="Toggle trigger enabled state"
        >
          <StatusBadge status={t.enabled ? 'Enabled' : 'Disabled'} />
        </button>
      ),
    },
    {
      key: 'last',
      header: 'Last Fired',
      align: 'right',
      render: (t) => (
        <span className="text-xs text-[#8C96AA] tabular-nums">
          {t.lastTriggeredAt ? formatRelativeTime(t.lastTriggeredAt) : 'Never'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (t) => (
        <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => handleTestTrigger(t)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#182235] hover:bg-[#0278D5] text-[#38C6F4] hover:text-white text-xs font-medium cursor-pointer"
          >
            <Play className="w-3 h-3" />
            <span>Test</span>
          </button>
          <button
            type="button"
            onClick={() => openEdit(t)}
            className="p-1.5 rounded text-[#8C96AA] hover:text-white hover:bg-[#1E2434]"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => deleteTrigger(t.id)}
            className="p-1.5 rounded text-[#8C96AA] hover:text-rose-400 hover:bg-[#1E2434]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <Layout
      breadcrumbs={[
        { label: activeProject.orgName, to: '/' },
        { label: activeProject.name, to: '/' },
        { label: 'Triggers' },
      ]}
      headerActions={
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Trigger</span>
        </button>
      }
    >
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Triggers</h1>
          <p className="text-xs text-[#8C96AA] mt-0.5">
            Automate pipeline executions from Git webhooks, cron schedules, or manual dispatch events.
          </p>
        </div>

        <DataTable
          data={state.triggers}
          columns={columns}
          rowKey={(t) => t.id}
          onRowClick={(t) => setInspectTrigger(t)}
        />
      </div>

      {/* Inspect Webhook Payload Modal */}
      {inspectTrigger && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#282F42] bg-[#121620] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">{inspectTrigger.name}</h3>
              <button
                type="button"
                onClick={() => setInspectTrigger(null)}
                className="text-[#8C96AA] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {inspectTrigger.webhookUrl && (
              <div>
                <label className="block text-xs text-[#8C96AA] mb-1">Webhook Endpoint</label>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={inspectTrigger.webhookUrl}
                    className="flex-1 px-3 py-1.5 rounded bg-[#0B0D12] border border-[#283044] text-xs font-mono text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(inspectTrigger.webhookUrl!);
                      addToast({ type: 'success', title: 'Webhook URL Copied' });
                    }}
                    className="px-2.5 py-1.5 rounded border border-[#283044] bg-[#181E2B] text-xs text-[#D5DAE6]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
            <div>
              <label className="block text-xs text-[#8C96AA] mb-1">Recent Event Payload</label>
              <pre className="p-3 rounded bg-[#0B0D12] border border-[#283044] text-xs font-mono text-emerald-300 overflow-x-auto">
                {inspectTrigger.lastPayload || '{\n  "info": "No webhook deliveries recorded yet. Click Test Trigger to simulate."\n}'}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Create/Edit Trigger Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-xl rounded-xl border border-[#282F42] bg-[#121620] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                {editing ? 'Edit Trigger' : 'Create Trigger'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="text-[#8C96AA] hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#C8D0E0] mb-1">Trigger Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#C8D0E0] mb-1">Trigger Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as TriggerType)}
                    className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                  >
                    <option value="GitHubWebhook">GitHub Webhook</option>
                    <option value="GitLabWebhook">GitLab Webhook</option>
                    <option value="BitbucketWebhook">Bitbucket Webhook</option>
                    <option value="Scheduled">Scheduled Trigger (Cron)</option>
                    <option value="Manual">Manual Trigger</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#C8D0E0] mb-1">Target Pipeline</label>
                <select
                  value={pipelineId}
                  onChange={(e) => setPipelineId(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white"
                >
                  {state.pipelines.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {type.includes('Webhook') && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#C8D0E0] mb-1">Repository</label>
                      <input
                        type="text"
                        value={repository}
                        onChange={(e) => setRepository(e.target.value)}
                        className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#C8D0E0] mb-1">Branch Conditions</label>
                      <input
                        type="text"
                        value={branchPattern}
                        onChange={(e) => setBranchPattern(e.target.value)}
                        className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 pt-1">
                    {['Push', 'Pull Request', 'New Branch'].map((ev) => (
                      <label key={ev} className="flex items-center gap-2 text-xs text-[#D5DAE6]">
                        <input
                          type="checkbox"
                          checked={events.includes(ev)}
                          onChange={() => toggleEvent(ev)}
                        />
                        <span>{ev} Events</span>
                      </label>
                    ))}
                  </div>
                </>
              )}

              {type === 'Scheduled' && (
                <div>
                  <label className="block text-xs text-[#C8D0E0] mb-1">Cron Expression (UTC)</label>
                  <input
                    type="text"
                    value={cronExpression}
                    onChange={(e) => setCronExpression(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-[#D5DAE6]">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                />
                <span>Enable trigger immediately</span>
              </label>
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
                Save Trigger
              </button>
            </div>
          </form>
        </div>
      )}
    </Layout>
  );
};
