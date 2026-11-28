import React, { useMemo, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Cpu,
  Database,
  FileCode2,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  Lock,
  Network,
  RotateCcw,
  Search,
  Server,
  ShieldAlert,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { GitOpsApplication, GitOpsResourceNode } from '../../types/gitops';
import { HealthStatusIndicator, SyncStatusIndicator } from './GitOpsStatusBadge';
import { DiffViewer } from './DiffViewer';

interface ResourceTreeCanvasProps {
  application: GitOpsApplication;
  onSelectPodForLogs?: (podName: string) => void;
}

const KIND_ICON: Record<string, React.ElementType> = {
  Application: Layers,
  Deployment: Box,
  StatefulSet: Box,
  DaemonSet: Server,
  ReplicaSet: Cpu,
  Pod: Cpu,
  Service: Network,
  Ingress: Globe,
  ConfigMap: FileCode2,
  Secret: KeyRound,
  PersistentVolumeClaim: HardDrive,
  HorizontalPodAutoscaler: Database,
};

export const ResourceTreeCanvas: React.FC<ResourceTreeCanvasProps> = ({
  application,
  onSelectPodForLogs,
}) => {
  const [search, setSearch] = useState('');
  const [zoom, setZoom] = useState(1);
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [selectedResource, setSelectedResource] = useState<GitOpsResourceNode | null>(null);
  const [drawerTab, setDrawerTab] = useState<'summary' | 'live' | 'desired' | 'diff' | 'events'>('summary');

  const filteredResources = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return application.resources;
    return application.resources.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.kind.toLowerCase().includes(q) ||
        r.namespace.toLowerCase().includes(q)
    );
  }, [application.resources, search]);

  const topLevelNodes = useMemo(
    () =>
      filteredResources.filter(
        (r) => r.parentIds.length === 0 || !filteredResources.some((p) => r.parentIds.includes(p.id))
      ),
    [filteredResources]
  );

  const getChildren = (parentId: string) =>
    filteredResources.filter((r) => r.parentIds.includes(parentId));

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderNodeBranch = (node: GitOpsResourceNode, depth = 0): React.ReactNode => {
    const children = getChildren(node.id);
    const hasChildren = children.length > 0;
    const isCollapsed = Boolean(collapsedIds[node.id]);
    const Icon = KIND_ICON[node.kind] || Box;
    const isSelected = selectedResource?.id === node.id;

    return (
      <div key={node.id} className="flex items-start gap-4">
        <div className="relative flex items-center">
          {depth > 0 && (
            <div className="w-5 h-px bg-[#2C344A] -ml-4 shrink-0" />
          )}
          <div
            onClick={() => {
              setSelectedResource(node);
              setDrawerTab('summary');
            }}
            className={`w-[268px] rounded-lg border p-3 transition-colors cursor-pointer bg-[#131722] ${
              isSelected
                ? 'border-[#00ADE4] bg-[#161E2E]'
                : node.healthStatus === 'Degraded'
                ? 'border-rose-500/40 hover:border-rose-400/70'
                : node.syncStatus === 'OutOfSync'
                ? 'border-amber-500/40 hover:border-amber-400/70'
                : 'border-[#252C3D] hover:border-[#3A4560]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-md bg-[#1A2030] border border-[#293247] flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5 text-[#38C6F4]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-[#8C96AA] uppercase tracking-wider">
                    {node.kind}
                  </div>
                  <div className="text-xs font-semibold text-[#F1F4FA] truncate" title={node.name}>
                    {node.name}
                  </div>
                </div>
              </div>
              {hasChildren && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCollapse(node.id);
                  }}
                  className="p-1 rounded hover:bg-[#232A3C] text-[#8C96AA] hover:text-white cursor-pointer"
                  title={isCollapsed ? 'Expand child resources' : 'Collapse child resources'}
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-[#1E2434]">
              <HealthStatusIndicator status={node.healthStatus} />
              <SyncStatusIndicator status={node.syncStatus} />
            </div>

            <div className="mt-1.5 text-[11px] text-[#8C96AA] truncate" title={node.summary}>
              {node.summary}
            </div>
          </div>
        </div>

        {hasChildren && !isCollapsed && (
          <div className="flex flex-col gap-3 pl-2 border-l border-[#252C3D]">
            {children.map((child) => renderNodeBranch(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#232836] bg-[#121620] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6B768C] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter resources (Pod, Service, Deployment...)"
              className="pl-8 pr-3 py-1.5 w-72 rounded-md border border-[#262C3D] bg-[#0D1017] text-xs text-[#E6E9F0] placeholder-[#5E6880] focus:outline-none focus:border-[#00ADE4]"
            />
          </div>
          <span className="text-xs text-[#8C96AA] tabular-nums">
            {filteredResources.length} resource{filteredResources.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.1).toFixed(2))))}
            className="p-1.5 rounded-md border border-[#262C3D] bg-[#161B26] text-[#9BA5BA] hover:text-white cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-xs font-mono text-[#9BA5BA] w-12 text-center tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))}
            className="p-1.5 rounded-md border border-[#262C3D] bg-[#161B26] text-[#9BA5BA] hover:text-white cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setCollapsedIds({});
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#262C3D] bg-[#161B26] text-xs text-[#C8D0E0] hover:text-white cursor-pointer ml-1"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Interactive Tree Viewport */}
      <div className="relative rounded-lg border border-[#232836] canvas-grid-bg overflow-auto min-h-[480px] p-6">
        <div
          style={{ transform: `scale(${zoom})`, transformOrigin: 'top left' }}
          className="inline-flex items-start gap-6 transition-transform duration-150"
        >
          {/* Root Application Node */}
          <div className="w-[240px] shrink-0 rounded-lg border border-[#0278D5]/60 bg-[#121928] p-3.5">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-md bg-[#0278D5]/20 border border-[#0278D5]/40 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4 text-[#38C6F4]" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#38C6F4] uppercase tracking-wider">
                  Application
                </div>
                <div className="text-xs font-bold text-white truncate">{application.name}</div>
              </div>
            </div>
            <div className="mt-2.5 pt-2 border-t border-[#22304A] flex items-center justify-between gap-2">
              <HealthStatusIndicator status={application.healthStatus} />
              <SyncStatusIndicator status={application.syncStatus} />
            </div>
            <div className="mt-1.5 text-[11px] text-[#8C96AA] font-mono truncate">
              ns: {application.namespace} · rev: {application.currentRevision}
            </div>
          </div>

          {/* Child Resource Hierarchies */}
          <div className="flex flex-col gap-4 pl-4 border-l border-[#2B354D]">
            {topLevelNodes.map((node) => renderNodeBranch(node, 1))}
          </div>
        </div>
      </div>

      {/* Slide-out Resource Inspection Drawer */}
      {selectedResource && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[1px]">
          <div className="w-full max-w-2xl bg-[#10131B] border-l border-[#252C3D] h-full flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-[#232836] flex items-center justify-between gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#38C6F4] font-semibold">
                  {selectedResource.group ? `${selectedResource.group}/` : ''}
                  {selectedResource.version} · {selectedResource.kind}
                </div>
                <h3 className="text-base font-bold text-white mt-0.5">{selectedResource.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedResource(null)}
                className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1B2130] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedResource.kind === 'Secret' && (
              <div className="mx-5 mt-4 rounded-md border border-amber-500/30 bg-amber-950/20 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-200">
                <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Secret Values Redacted:</span> Centralized Argo CD
                  masks all Secret data keys in UI and API previews. Plaintext secret material is never
                  exposed.
                </div>
              </div>
            )}

            <div className="px-5 pt-3 border-b border-[#232836] flex items-center gap-4 text-xs">
              {(['summary', 'live', 'desired', 'diff', 'events'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setDrawerTab(tab)}
                  className={`pb-2.5 font-medium border-b-2 transition-colors capitalize cursor-pointer ${
                    drawerTab === tab
                      ? 'border-[#00ADE4] text-[#38C6F4]'
                      : 'border-transparent text-[#8C96AA] hover:text-white'
                  }`}
                >
                  {tab === 'live'
                    ? 'Live Manifest'
                    : tab === 'desired'
                    ? 'Desired Manifest'
                    : tab}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {drawerTab === 'summary' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#232836] bg-[#141822] p-4 text-xs">
                    <div>
                      <div className="text-[#8C96AA]">Health Status</div>
                      <div className="mt-1">
                        <HealthStatusIndicator status={selectedResource.healthStatus} />
                      </div>
                    </div>
                    <div>
                      <div className="text-[#8C96AA]">Sync Status</div>
                      <div className="mt-1">
                        <SyncStatusIndicator status={selectedResource.syncStatus} />
                      </div>
                    </div>
                    <div>
                      <div className="text-[#8C96AA]">Namespace</div>
                      <div className="mt-1 font-mono text-[#E6E9F0]">{selectedResource.namespace}</div>
                    </div>
                    <div>
                      <div className="text-[#8C96AA]">UID</div>
                      <div className="mt-1 font-mono text-[#E6E9F0] truncate">{selectedResource.uid}</div>
                    </div>
                    {selectedResource.nodeName && (
                      <div>
                        <div className="text-[#8C96AA]">Kubernetes Node</div>
                        <div className="mt-1 font-mono text-[#E6E9F0]">{selectedResource.nodeName}</div>
                      </div>
                    )}
                    {selectedResource.readyReplicas && (
                      <div>
                        <div className="text-[#8C96AA]">Ready Replicas</div>
                        <div className="mt-1 font-mono text-[#E6E9F0] tabular-nums">
                          {selectedResource.readyReplicas}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-[#232836] bg-[#141822] p-4 text-xs">
                    <div className="text-[#8C96AA] mb-1">Status Summary</div>
                    <div className="text-[#E6E9F0]">{selectedResource.summary}</div>
                  </div>

                  {selectedResource.kind === 'Pod' && onSelectPodForLogs && (
                    <button
                      type="button"
                      onClick={() => {
                        const name = selectedResource.name;
                        setSelectedResource(null);
                        onSelectPodForLogs(name);
                      }}
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold cursor-pointer"
                    >
                      <span>Open Pod Container Logs</span>
                    </button>
                  )}
                </div>
              )}

              {drawerTab === 'live' && (
                <pre className="rounded-lg border border-[#232836] bg-[#0D1017] p-4 text-xs font-mono text-[#D5DAE6] overflow-x-auto leading-5">
                  {selectedResource.liveManifest}
                </pre>
              )}

              {drawerTab === 'desired' && (
                <pre className="rounded-lg border border-[#232836] bg-[#0D1017] p-4 text-xs font-mono text-[#D5DAE6] overflow-x-auto leading-5">
                  {selectedResource.desiredManifest}
                </pre>
              )}

              {drawerTab === 'diff' && (
                <DiffViewer
                  liveYaml={selectedResource.liveManifest}
                  desiredYaml={selectedResource.desiredManifest}
                  resourceLabel={`${selectedResource.kind}/${selectedResource.name}`}
                />
              )}

              {drawerTab === 'events' && (
                <div className="space-y-2.5">
                  {selectedResource.events.length === 0 ? (
                    <div className="rounded-lg border border-[#232836] bg-[#141822] p-6 text-center text-xs text-[#8C96AA]">
                      No recent Kubernetes events recorded for this resource.
                    </div>
                  ) : (
                    selectedResource.events.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-lg border border-[#232836] bg-[#141822] p-3.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold ${
                              ev.type === 'Warning' ? 'text-amber-400' : 'text-[#38C6F4]'
                            }`}
                          >
                            {ev.type === 'Warning' && <ShieldAlert className="w-3.5 h-3.5" />}
                            {ev.reason}
                          </span>
                          <span className="text-[#8C96AA] tabular-nums">Count: {ev.count}</span>
                        </div>
                        <p className="text-[#D5DAE6]">{ev.message}</p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
