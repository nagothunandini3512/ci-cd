import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Copy,
  Download,
  Edit3,
  FileCode2,
  GitBranch,
  History,
  Layers,
  Link2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { Layout } from '../../components/Layout';
import {
  HealthStatusIndicator,
  SyncStatusIndicator,
} from '../../components/cd/GitOpsStatusBadge';
import { ResourceTreeCanvas } from '../../components/cd/ResourceTreeCanvas';
import { DiffViewer } from '../../components/cd/DiffViewer';
import { CiToCdIntegrationModal } from '../../components/cd/CiToCdIntegrationModal';
import { useGitOps } from '../../context/GitOpsContext';
import { generateArgoApplicationYaml } from '../../services/gitops/argoYamlGenerator';
import { downloadTextFile, formatRelativeTime, formatTimestamp } from '../../utils/formatters';

type DetailsTab =
  | 'overview'
  | 'tree'
  | 'resources'
  | 'logs'
  | 'events'
  | 'manifests'
  | 'diff'
  | 'history'
  | 'config';

export const GitOpsApplicationDetailsPage: React.FC = () => {
  const { appId } = useParams<{ appId: string }>();
  const navigate = useNavigate();
  const {
    gitops,
    updateApplication,
    syncApplication,
    refreshApplication,
    rollbackApplication,
    deleteApplication,
  } = useGitOps();

  const app = gitops.applications.find((a) => a.id === appId);
  const project = gitops.projects.find((p) => p.id === app?.projectId);
  const environment = gitops.environments.find((e) => e.id === app?.environmentId);
  const cluster = gitops.clusters.find((c) => c.id === app?.clusterId);
  const linkedCi = gitops.ciToCdLinks.find((l) => l.gitopsApplicationId === app?.id);

  const [activeTab, setActiveTab] = useState<DetailsTab>('tree');

  // Modals
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [syncPrune, setSyncPrune] = useState(true);
  const [syncDryRun, setSyncDryRun] = useState(false);

  const [rollbackModalOpen, setRollbackModalOpen] = useState(false);
  const [selectedHistoryId, setSelectedHistoryId] = useState('');

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteCascade, setDeleteCascade] = useState(true);

  const [ciLinkModalOpen, setCiLinkModalOpen] = useState(false);

  // Resources tab filter
  const [resourceSearch, setResourceSearch] = useState('');

  // Logs tab state
  const podNames = useMemo(() => (app ? Object.keys(app.podLogs) : []), [app]);
  const [selectedPod, setSelectedPod] = useState<string>(podNames[0] || '');
  const [selectedContainer, setSelectedContainer] = useState('main-container');
  const [logFollow, setLogFollow] = useState(true);
  const [logPrevious, setLogPrevious] = useState(false);
  const [logTimestamps, setLogTimestamps] = useState(true);
  const [logTailLines, setLogTailLines] = useState(100);
  const [logSearch, setLogSearch] = useState('');

  // Manifests & Diff tab state
  const [manifestSubView, setManifestSubView] = useState<'argo' | 'desired' | 'live'>('argo');
  const [diffResourceId, setDiffResourceId] = useState<string>('all');

  // Configuration tab editable revision
  const [editRevision, setEditRevision] = useState(app?.targetRevision || 'main');

  if (!app) {
    return (
      <Layout breadcrumbs={[{ label: 'CD (GitOps)', to: '/cd' }, { label: 'Applications', to: '/cd/applications' }, { label: 'Not Found' }]}>
        <div className="rounded-lg border border-[#232836] bg-[#121620] p-8 text-center space-y-3">
          <h2 className="text-base font-bold text-white">Application Not Found</h2>
          <button
            type="button"
            onClick={() => navigate('/cd/applications')}
            className="px-4 py-2 rounded-md bg-[#0278D5] text-white text-xs font-semibold cursor-pointer"
          >
            Back to Applications
          </button>
        </div>
      </Layout>
    );
  }

  const argoAppYaml = generateArgoApplicationYaml(
    app,
    project?.name || 'default',
    cluster?.apiEndpoint || 'https://kubernetes.default.svc'
  );

  const filteredResources = app.resources.filter((r) => {
    const q = resourceSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.kind.toLowerCase().includes(q) ||
      r.namespace.toLowerCase().includes(q)
    );
  });

  const activePodKey = selectedPod && app.podLogs[selectedPod] ? selectedPod : podNames[0] || '';
  const activePodLogLines = (app.podLogs[activePodKey] || [])
    .slice(-logTailLines)
    .filter((line) => !logSearch.trim() || line.toLowerCase().includes(logSearch.trim().toLowerCase()));

  const diffCandidates = app.resources.filter((r) =>
    diffResourceId === 'all' ? r.desiredManifest !== r.liveManifest : r.id === diffResourceId
  );

  return (
    <Layout
      breadcrumbs={[
        { label: 'CD (GitOps)', to: '/cd' },
        { label: 'Applications', to: '/cd/applications' },
        { label: app.name },
      ]}
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refreshApplication(app.id, false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#283145] bg-[#151A26] hover:bg-[#1C2333] text-xs font-medium text-[#D5DAE6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setSyncModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Sync</span>
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Application Summary Header */}
        <div className="rounded-lg border border-[#232836] bg-[#121620] p-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-lg font-bold text-white">{app.name}</h1>
                <HealthStatusIndicator status={app.healthStatus} />
                <SyncStatusIndicator status={app.syncStatus} />
                {app.managedByApplicationSetName && (
                  <button
                    type="button"
                    onClick={() => navigate('/cd/applicationsets')}
                    className="text-[11px] font-mono text-[#38C6F4] hover:underline cursor-pointer"
                  >
                    Managed by ApplicationSet: {app.managedByApplicationSetName}
                  </button>
                )}
              </div>
              <p className="text-xs text-[#8C96AA] mt-1">{app.description}</p>
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => refreshApplication(app.id, true)}
                className="px-2.5 py-1.5 rounded border border-[#283145] bg-[#161B26] hover:text-white text-xs text-[#C8D0E0] cursor-pointer"
              >
                Hard Refresh
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('config')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#283145] bg-[#161B26] hover:text-white text-xs text-[#C8D0E0] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('diff')}
                className="px-2.5 py-1.5 rounded border border-[#283145] bg-[#161B26] hover:text-white text-xs text-[#C8D0E0] cursor-pointer"
              >
                Diff
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('manifests')}
                className="px-2.5 py-1.5 rounded border border-[#283145] bg-[#161B26] hover:text-white text-xs text-[#C8D0E0] cursor-pointer"
              >
                Manifests
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedHistoryId(app.history[1]?.id || app.history[0]?.id || '');
                  setRollbackModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-amber-500/40 bg-amber-950/20 hover:bg-amber-950/35 text-xs text-amber-300 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rollback</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-rose-500/40 bg-rose-950/20 hover:bg-rose-950/35 text-xs text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t border-[#1E2434] text-xs">
            <div>
              <div className="text-[#7B859C]">Project</div>
              <div className="font-semibold text-white mt-0.5">{project?.name || '—'}</div>
            </div>
            <div>
              <div className="text-[#7B859C]">Environment</div>
              <div className="font-semibold text-white mt-0.5">{environment?.name || '—'}</div>
            </div>
            <div>
              <div className="text-[#7B859C]">Cluster & Namespace</div>
              <div className="font-mono text-[#E6E9F0] mt-0.5 truncate">
                {cluster?.name} / {app.namespace}
              </div>
            </div>
            <div>
              <div className="text-[#7B859C]">Source Type</div>
              <div className="font-semibold text-[#38C6F4] mt-0.5">{app.sourceType}</div>
            </div>
            <div>
              <div className="text-[#7B859C]">Current Revision</div>
              <div className="font-mono text-white mt-0.5 tabular-nums">{app.currentRevision}</div>
            </div>
            <div>
              <div className="text-[#7B859C]">Last Synced</div>
              <div className="text-[#E6E9F0] mt-0.5 tabular-nums">
                {formatRelativeTime(app.lastSyncedAt)}
              </div>
            </div>
          </div>
        </div>

        {/* 9 Tabs */}
        <div className="border-b border-[#232836] flex items-center gap-5 overflow-x-auto text-xs">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'tree', label: 'Resource Tree' },
            { id: 'resources', label: `Resources (${app.resources.length})` },
            { id: 'logs', label: 'Logs' },
            { id: 'events', label: `Events (${app.events.length})` },
            { id: 'manifests', label: 'Manifests' },
            { id: 'diff', label: 'Diff' },
            { id: 'history', label: `History (${app.history.length})` },
            { id: 'config', label: 'Configuration' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as DetailsTab)}
              className={`pb-3 font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'border-[#00ADE4] text-[#38C6F4]'
                  : 'border-transparent text-[#8C96AA] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Overview */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-lg border border-[#232836] bg-[#121620] p-4 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-white">Source Configuration ({app.sourceType})</h3>
              <div className="space-y-2.5">
                {app.sources.map((src, idx) => (
                  <div
                    key={src.id}
                    className="rounded border border-[#232A3C] bg-[#0E121B] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#38C6F4]">
                        Source #{idx + 1} · {src.sourceKind}
                      </span>
                      {src.ref && (
                        <span className="font-mono text-[11px] text-emerald-400">ref: ${src.ref}</span>
                      )}
                    </div>
                    <div className="font-mono text-[#D5DAE6] break-all">{src.repoUrl}</div>
                    <div className="text-[#8C96AA] font-mono">
                      revision: {src.targetRevision} · {src.chart ? `chart: ${src.chart}` : `path: ${src.path || '.'}`}
                    </div>
                    {src.valueFiles && src.valueFiles.length > 0 && (
                      <div className="text-[#8C96AA] font-mono">
                        valueFiles: {src.valueFiles.join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-[#232836] bg-[#121620] p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Sync Policy & CI-to-CD Linkage</h3>
                <button
                  type="button"
                  onClick={() => setCiLinkModalOpen(true)}
                  className="inline-flex items-center gap-1 text-[#38C6F4] hover:underline cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{linkedCi ? 'Manage CI Link' : 'Link CI Pipeline'}</span>
                </button>
              </div>
              <div className="rounded border border-[#232A3C] bg-[#0E121B] p-3 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#8C96AA]">Reconciliation Mode:</span>
                  <span className="font-semibold text-white">{app.syncPolicy.mode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C96AA]">Auto-Prune / Self-Heal:</span>
                  <span className="font-mono text-[#E6E9F0]">
                    prune={String(app.syncPolicy.autoPrune)} · selfHeal={String(app.syncPolicy.selfHeal)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8C96AA]">ImagePullSecret:</span>
                  <span className="font-mono text-[#E6E9F0]">{app.imagePullSecretName || 'None'}</span>
                </div>
              </div>

              {linkedCi && (
                <div className="rounded border border-[#0278D5]/40 bg-[#121D30] p-3 space-y-1">
                  <div className="font-semibold text-[#38C6F4]">Linked CI Pipeline: {linkedCi.ciPipelineName}</div>
                  <div className="font-mono text-[11px] text-[#D5DAE6]">
                    {linkedCi.targetFilePath} ({linkedCi.updateMethod}) · Last tag: {linkedCi.lastImageTag || '—'}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Resource Tree */}
        {activeTab === 'tree' && (
          <ResourceTreeCanvas
            application={app}
            onSelectPodForLogs={(podName) => {
              setSelectedPod(podName);
              setActiveTab('logs');
            }}
          />
        )}

        {/* Tab 3: Resources */}
        {activeTab === 'resources' && (
          <div className="space-y-3">
            <div className="relative w-72">
              <Search className="w-3.5 h-3.5 text-[#6B768C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={resourceSearch}
                onChange={(e) => setResourceSearch(e.target.value)}
                placeholder="Filter Kind, Name, Namespace..."
                className="pl-9 pr-3 py-2 w-full rounded-md border border-[#252C3D] bg-[#121620] text-xs text-white"
              />
            </div>
            <div className="rounded-lg border border-[#232836] bg-[#121620] overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#232836] bg-[#10131B] text-[#8C96AA]">
                    <th className="px-4 py-2.5 font-medium">Kind</th>
                    <th className="px-4 py-2.5 font-medium">Name</th>
                    <th className="px-4 py-2.5 font-medium">Namespace</th>
                    <th className="px-4 py-2.5 font-medium">Health</th>
                    <th className="px-4 py-2.5 font-medium">Sync</th>
                    <th className="px-4 py-2.5 font-medium">Summary</th>
                    <th className="px-4 py-2.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2332]">
                  {filteredResources.map((r) => (
                    <tr key={r.id} className="hover:bg-[#171C29]">
                      <td className="px-4 py-2.5 font-mono text-[#38C6F4]">{r.kind}</td>
                      <td className="px-4 py-2.5 font-semibold text-white">{r.name}</td>
                      <td className="px-4 py-2.5 font-mono text-[#9BA5BA]">{r.namespace}</td>
                      <td className="px-4 py-2.5">
                        <HealthStatusIndicator status={r.healthStatus} />
                      </td>
                      <td className="px-4 py-2.5">
                        <SyncStatusIndicator status={r.syncStatus} />
                      </td>
                      <td className="px-4 py-2.5 text-[#9BA5BA]">{r.summary}</td>
                      <td className="px-4 py-2.5 text-right">
                        {r.kind === 'Pod' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPod(r.name);
                              setActiveTab('logs');
                            }}
                            className="text-[#38C6F4] hover:underline cursor-pointer"
                          >
                            View Logs
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setDiffResourceId(r.id);
                              setActiveTab('diff');
                            }}
                            className="text-[#38C6F4] hover:underline cursor-pointer"
                          >
                            Inspect Diff
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 4: Logs */}
        {activeTab === 'logs' && (
          <div className="space-y-3">
            <div className="rounded-lg border border-[#232836] bg-[#121620] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={activePodKey}
                  onChange={(e) => setSelectedPod(e.target.value)}
                  className="rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs font-mono text-white"
                >
                  {podNames.map((p) => (
                    <option key={p} value={p}>
                      Pod: {p}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedContainer}
                  onChange={(e) => setSelectedContainer(e.target.value)}
                  className="rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs font-mono text-white"
                >
                  <option value="main-container">container: {app.name}</option>
                  <option value="otel-sidecar">container: otel-sidecar</option>
                </select>
                <select
                  value={logTailLines}
                  onChange={(e) => setLogTailLines(Number(e.target.value))}
                  className="rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs text-white"
                >
                  <option value={100}>Tail: 100 lines</option>
                  <option value={500}>Tail: 500 lines</option>
                  <option value={1000}>Tail: 1000 lines</option>
                </select>
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter log lines..."
                  className="rounded border border-[#262C3D] bg-[#0D1017] px-2.5 py-1.5 text-xs text-white w-48"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[#C8D0E0]">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={logFollow}
                    onChange={(e) => setLogFollow(e.target.checked)}
                  />
                  <span>Follow</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={logPrevious}
                    onChange={(e) => setLogPrevious(e.target.checked)}
                  />
                  <span>Previous</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={logTimestamps}
                    onChange={(e) => setLogTimestamps(e.target.checked)}
                  />
                  <span>Timestamps</span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `${activePodKey || app.name}.log`,
                      activePodLogLines.join('\n'),
                      'text/plain'
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#283145] bg-[#161B26] text-xs text-[#E6E9F0] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-[#232836] bg-[#0B0E14] p-4 font-mono text-xs leading-6 max-h-[480px] overflow-y-auto">
              {activePodLogLines.map((line, i) => {
                const displayLine = logTimestamps ? line : line.replace(/^\[[^\]]+\]\s*/, '');
                const tone = /FATAL|ERROR|OOMKilled/i.test(line)
                  ? 'text-rose-300'
                  : /WARN/i.test(line)
                  ? 'text-amber-300'
                  : 'text-[#D5DAE6]';
                return (
                  <div key={i} className={`whitespace-pre-wrap ${tone}`}>
                    {logPrevious ? `[prev] ${displayLine}` : displayLine}
                  </div>
                );
              })}
              {activePodLogLines.length === 0 && (
                <div className="text-[#8C96AA]">No log lines match your filter.</div>
              )}
            </div>
          </div>
        )}

        {/* Tab 5: Events */}
        {activeTab === 'events' && (
          <div className="rounded-lg border border-[#232836] bg-[#121620] divide-y divide-[#1E2332]">
            {app.events.map((ev) => (
              <div key={ev.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        ev.type === 'Warning' ? 'text-amber-400' : 'text-[#38C6F4]'
                      }`}
                    >
                      {ev.type === 'Warning' && <ShieldAlert className="w-3.5 h-3.5" />}
                      {ev.reason}
                    </span>
                    <span className="font-mono text-[#8C96AA]">
                      {ev.objectKind}/{ev.objectName}
                    </span>
                  </div>
                  <p className="text-[#E6E9F0]">{ev.message}</p>
                </div>
                <div className="text-right text-[11px] text-[#8C96AA] tabular-nums shrink-0">
                  <div>Count: {ev.count}</div>
                  <div>{formatRelativeTime(ev.lastSeen)}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tab 6: Manifests */}
        {activeTab === 'manifests' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                {(
                  [
                    { id: 'argo', label: 'Argo CD Application YAML' },
                    { id: 'desired', label: 'Desired Resource Manifests' },
                    { id: 'live', label: 'Live Cluster Manifests' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setManifestSubView(m.id)}
                    className={`px-3 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                      manifestSubView === m.id
                        ? 'border-[#00ADE4] bg-[#141F32] text-white'
                        : 'border-[#252C3D] bg-[#121620] text-[#8C96AA]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(argoAppYaml)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#283145] bg-[#151A26] text-xs text-[#D5DAE6] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy YAML</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile(`${app.name}-manifests.yaml`, argoAppYaml, 'text/yaml')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#283145] bg-[#151A26] text-xs text-[#D5DAE6] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
              </div>
            </div>

            {manifestSubView === 'argo' ? (
              <pre className="rounded-lg border border-[#232836] bg-[#0D1017] p-4 text-xs font-mono text-[#D5DAE6] overflow-x-auto leading-5">
                {argoAppYaml}
              </pre>
            ) : (
              <pre className="rounded-lg border border-[#232836] bg-[#0D1017] p-4 text-xs font-mono text-[#D5DAE6] overflow-x-auto leading-5">
                {app.resources
                  .map((r) =>
                    manifestSubView === 'desired' ? r.desiredManifest : r.liveManifest
                  )
                  .join('\n---\n')}
              </pre>
            )}
          </div>
        )}

        {/* Tab 7: Diff */}
        {activeTab === 'diff' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#9BA5BA]">
                Comparing live cluster state against desired Git revision ({app.targetRevision})
              </div>
              <select
                value={diffResourceId}
                onChange={(e) => setDiffResourceId(e.target.value)}
                className="rounded border border-[#252C3D] bg-[#121620] px-3 py-1.5 text-xs text-white"
              >
                <option value="all">Out-of-Sync Resources Only</option>
                {app.resources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.kind}/{r.name}
                  </option>
                ))}
              </select>
            </div>

            {diffCandidates.length === 0 ? (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/15 p-8 text-center text-xs text-emerald-300">
                All resources are currently in sync with desired Git state (zero diff).
              </div>
            ) : (
              diffCandidates.map((res) => (
                <DiffViewer
                  key={res.id}
                  liveYaml={res.liveManifest}
                  desiredYaml={res.desiredManifest}
                  resourceLabel={`${res.kind}/${res.name} (ns: ${res.namespace})`}
                />
              ))
            )}
          </div>
        )}

        {/* Tab 8: History */}
        {activeTab === 'history' && (
          <div className="rounded-lg border border-[#232836] bg-[#121620] overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#232836] bg-[#10131B] text-[#8C96AA]">
                  <th className="px-4 py-2.5 font-medium">Revision</th>
                  <th className="px-4 py-2.5 font-medium">Message</th>
                  <th className="px-4 py-2.5 font-medium">Author / Trigger</th>
                  <th className="px-4 py-2.5 font-medium">Deployed At</th>
                  <th className="px-4 py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2332]">
                {app.history.map((h) => (
                  <tr key={h.id} className="hover:bg-[#171C29]">
                    <td className="px-4 py-3 font-mono text-[#38C6F4] tabular-nums">
                      {h.shortRevision}
                    </td>
                    <td className="px-4 py-3 text-white">{h.message}</td>
                    <td className="px-4 py-3 text-[#9BA5BA]">
                      {h.author} · {h.triggeredBy}
                    </td>
                    <td className="px-4 py-3 text-[#8C96AA] tabular-nums">
                      {formatTimestamp(h.deployedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedHistoryId(h.id);
                          setRollbackModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-500/40 bg-amber-950/20 text-amber-300 text-[11px] cursor-pointer"
                      >
                        <History className="w-3 h-3" />
                        <span>Rollback</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 9: Configuration */}
        {activeTab === 'config' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-lg border border-[#232836] bg-[#121620] p-5 space-y-4 text-xs">
              <h3 className="text-sm font-semibold text-white">Sync Policy & Source Revision</h3>

              <div>
                <label className="block text-[#C8D0E0] mb-1">Target Git Revision / Chart Version</label>
                <input
                  type="text"
                  value={editRevision}
                  onChange={(e) => setEditRevision(e.target.value)}
                  className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 font-mono text-white"
                />
              </div>

              <div className="space-y-2 pt-2">
                <div className="font-medium text-[#C8D0E0]">Reconciliation Mode</div>
                <div className="flex gap-3">
                  {(['Manual', 'Automatic'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        updateApplication({
                          ...app,
                          syncPolicy: { ...app.syncPolicy, mode },
                        })
                      }
                      className={`px-3.5 py-2 rounded border text-xs font-medium cursor-pointer ${
                        app.syncPolicy.mode === mode
                          ? 'border-[#00ADE4] bg-[#141F32] text-white'
                          : 'border-[#262C3D] bg-[#0D1017] text-[#8C96AA]'
                      }`}
                    >
                      {mode} Sync
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-2 text-[#C8D0E0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={app.syncPolicy.autoPrune}
                    onChange={(e) =>
                      updateApplication({
                        ...app,
                        syncPolicy: { ...app.syncPolicy, autoPrune: e.target.checked },
                      })
                    }
                  />
                  <span>Auto Prune</span>
                </label>
                <label className="flex items-center gap-2 text-[#C8D0E0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={app.syncPolicy.selfHeal}
                    onChange={(e) =>
                      updateApplication({
                        ...app,
                        syncPolicy: { ...app.syncPolicy, selfHeal: e.target.checked },
                      })
                    }
                  />
                  <span>Self Heal</span>
                </label>
              </div>

              <button
                type="button"
                onClick={() =>
                  updateApplication({
                    ...app,
                    targetRevision: editRevision,
                    sources: app.sources.map((s, idx) =>
                      idx === 0 ? { ...s, targetRevision: editRevision } : s
                    ),
                  })
                }
                className="px-4 py-2 rounded bg-[#0278D5] hover:bg-[#008CEB] text-white font-semibold cursor-pointer"
              >
                Save Source Revision
              </button>
            </div>

            <div className="rounded-lg border border-[#232836] bg-[#121620] p-5 space-y-4 text-xs">
              <h3 className="text-sm font-semibold text-white">
                Container Registry ImagePullSecret & CI-to-CD
              </h3>

              <div>
                <label className="block text-[#C8D0E0] mb-1">
                  Assigned Container Registry Credential
                </label>
                <select
                  value={app.containerRegistryId || ''}
                  onChange={(e) => {
                    const reg = gitops.containerRegistries.find((r) => r.id === e.target.value);
                    updateApplication({
                      ...app,
                      containerRegistryId: e.target.value || undefined,
                      imagePullSecretName: reg?.imagePullSecretName,
                    });
                  }}
                  className="w-full rounded border border-[#262C3D] bg-[#0D1017] px-3 py-2 text-white"
                >
                  <option value="">None (Public Registry)</option>
                  {gitops.containerRegistries.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.imagePullSecretName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 border-t border-[#1E2434] flex items-center justify-between">
                <div>
                  <div className="font-semibold text-white">CI-to-CD Pipeline Integration</div>
                  <div className="text-[#8C96AA] mt-0.5">
                    {linkedCi
                      ? `${linkedCi.ciPipelineName} -> ${linkedCi.targetFilePath} (${linkedCi.updateMethod})`
                      : 'No CI pipeline linked yet.'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCiLinkModalOpen(true)}
                  className="px-3 py-1.5 rounded border border-[#283145] bg-[#161D2C] text-[#38C6F4] font-medium cursor-pointer"
                >
                  {linkedCi ? 'Configure' : 'Link CI Pipeline'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sync Options Modal */}
      {syncModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-lg border border-[#252C3D] bg-[#10131B] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Sync Application: {app.name}</h3>
              <button
                type="button"
                onClick={() => setSyncModalOpen(false)}
                className="p-1 text-[#8C96AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-[#C8D0E0]">
              <div className="rounded border border-[#232836] bg-[#141822] p-3 font-mono">
                Target Revision: {app.targetRevision} · Cluster: {cluster?.name} ({app.namespace})
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncPrune}
                  onChange={(e) => setSyncPrune(e.target.checked)}
                />
                <span>Prune orphaned resources removed from Git</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncDryRun}
                  onChange={(e) => setSyncDryRun(e.target.checked)}
                />
                <span>Dry-run only (validate without applying changes)</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSyncModalOpen(false)}
                className="px-3.5 py-2 rounded border border-[#283044] bg-[#151A26] text-xs text-[#C8D0E0] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  syncApplication(app.id, { prune: syncPrune, dryRun: syncDryRun });
                  setSyncModalOpen(false);
                }}
                className="px-4 py-2 rounded bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
              >
                {syncDryRun ? 'Run Dry-Run' : 'Synchronize'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rollback Modal */}
      {rollbackModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-lg border border-[#252C3D] bg-[#10131B] p-6 space-y-4">
            <h3 className="text-sm font-bold text-white">Rollback GitOps Application</h3>
            {app.syncPolicy.mode === 'Automatic' && (
              <div className="rounded border border-amber-500/40 bg-amber-950/25 p-3 flex items-start gap-2.5 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Auto-Sync Active:</span> Rolling back in Argo CD pauses Auto-Sync/Self-Heal so the cluster is not immediately re-synced to Git HEAD. For permanent GitOps rollback, also revert the Git commit.
                </div>
              </div>
            )}
            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#C8D0E0]">Select Target Revision</label>
              <select
                value={selectedHistoryId}
                onChange={(e) => setSelectedHistoryId(e.target.value)}
                className="w-full rounded border border-[#262C3D] bg-[#141822] px-3 py-2 text-xs text-white"
              >
                {app.history.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.shortRevision} — {h.message} ({formatRelativeTime(h.deployedAt)})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRollbackModalOpen(false)}
                className="px-3.5 py-2 rounded border border-[#283044] bg-[#151A26] text-xs text-[#C8D0E0] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  rollbackApplication(app.id, selectedHistoryId);
                  setRollbackModalOpen(false);
                }}
                className="px-4 py-2 rounded bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white cursor-pointer"
              >
                Execute Rollback
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal (Argo CD-only vs Cascade) */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-lg border border-[#252C3D] bg-[#10131B] p-6 space-y-4">
            <h3 className="text-sm font-bold text-white">Delete Application: {app.name}</h3>
            <div className="space-y-2.5 text-xs">
              <label
                className={`flex items-start gap-2.5 rounded border p-3 cursor-pointer ${
                  deleteCascade
                    ? 'border-rose-500/50 bg-rose-950/20'
                    : 'border-[#252C3D] bg-[#141822]'
                }`}
              >
                <input
                  type="radio"
                  name="delMode"
                  checked={deleteCascade}
                  onChange={() => setDeleteCascade(true)}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-semibold text-white">
                    Cascade Delete (Argo CD Application + Live Kubernetes Resources)
                  </div>
                  <div className="text-[#9BA5BA] mt-0.5">
                    Deletes the Argo CD Application and terminates its Deployments, Services, Pods, and Ingresses in {cluster?.name}/{app.namespace}.
                  </div>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 rounded border p-3 cursor-pointer ${
                  !deleteCascade
                    ? 'border-[#00ADE4] bg-[#131E30]'
                    : 'border-[#252C3D] bg-[#141822]'
                }`}
              >
                <input
                  type="radio"
                  name="delMode"
                  checked={!deleteCascade}
                  onChange={() => setDeleteCascade(false)}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-semibold text-white">
                    Non-Cascade Delete (Remove from Argo CD Only)
                  </div>
                  <div className="text-[#9BA5BA] mt-0.5">
                    Detaches the application from Argo CD control plane while leaving running Kubernetes workloads untouched.
                  </div>
                </div>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="px-3.5 py-2 rounded border border-[#283044] bg-[#151A26] text-xs text-[#C8D0E0] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteApplication(app.id, deleteCascade);
                  navigate('/cd/applications');
                }}
                className="px-4 py-2 rounded bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <CiToCdIntegrationModal
        open={ciLinkModalOpen}
        onClose={() => setCiLinkModalOpen(false)}
        defaultApplicationId={app.id}
      />
    </Layout>
  );
};
