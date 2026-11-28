import React, { useState } from 'react';
import { Box, Copy, Search, ShieldCheck } from 'lucide-react';
import { Layout } from '../components/Layout';
import { DataTable, DataTableColumn } from '../components/DataTable';
import { useApp } from '../context/AppContext';
import { ArtifactItem } from '../types/cicd';
import { formatRelativeTime } from '../utils/formatters';

export const ArtifactsPage: React.FC = () => {
  const { state, activeProject, addToast } = useApp();
  const [search, setSearch] = useState('');

  const filtered = state.artifacts.filter((a) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      a.name.toLowerCase().includes(q) ||
      a.version.toLowerCase().includes(q) ||
      a.pipelineName.toLowerCase().includes(q)
    );
  });

  const columns: DataTableColumn<ArtifactItem>[] = [
    {
      key: 'name',
      header: 'Artifact Coordinates',
      render: (a) => (
        <div>
          <div className="font-semibold text-white flex items-center gap-1.5 font-mono">
            <Box className="w-3.5 h-3.5 text-[#38C6F4]" />
            <span>{a.name}</span>
          </div>
          <div className="text-[11px] font-mono text-[#7B859C] truncate max-w-sm">
            {a.digest}
          </div>
        </div>
      ),
    },
    { key: 'registry', header: 'Registry', render: (a) => a.registryType },
    {
      key: 'version',
      header: 'Version / Tag',
      render: (a) => <span className="font-mono text-xs text-white">{a.version}</span>,
    },
    {
      key: 'size',
      header: 'Size',
      align: 'right',
      render: (a) => <span className="font-mono tabular-nums text-[#9BA5BA]">{a.size}</span>,
    },
    {
      key: 'vulns',
      header: 'Trivy CVEs',
      render: (a) => (
        <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums">
          <ShieldCheck
            className={`w-3.5 h-3.5 ${
              a.vulnerabilities.critical > 0 || a.vulnerabilities.high > 0
                ? 'text-amber-400'
                : 'text-emerald-400'
            }`}
          />
          <span>
            {a.vulnerabilities.critical}C / {a.vulnerabilities.high}H / {a.vulnerabilities.medium}M
          </span>
        </div>
      ),
    },
    {
      key: 'created',
      header: 'Published',
      align: 'right',
      render: (a) => (
        <span className="text-xs text-[#8C96AA] tabular-nums">{formatRelativeTime(a.createdAt)}</span>
      ),
    },
    {
      key: 'pull',
      header: 'Pull Command',
      align: 'right',
      render: (a) => (
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(a.pullCommand);
            addToast({ type: 'success', title: 'Pull Command Copied', description: a.pullCommand });
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#283044] bg-[#161B26] hover:bg-[#1F2738] text-xs text-[#D5DAE6] cursor-pointer"
        >
          <Copy className="w-3 h-3" />
          <span>Copy Pull</span>
        </button>
      ),
    },
  ];

  return (
    <Layout
      breadcrumbs={[
        { label: activeProject.orgName, to: '/' },
        { label: activeProject.name, to: '/' },
        { label: 'Artifacts' },
      ]}
    >
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Artifacts Registry</h1>
          <p className="text-xs text-[#8C96AA] mt-0.5">
            Immutable container images, JARs, and build packages published by CI pipelines with vulnerability posture.
          </p>
        </div>

        <div className="relative w-72">
          <Search className="w-3.5 h-3.5 text-[#6B768C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search artifacts, versions..."
            className="w-full pl-8 pr-3 py-1.5 rounded-md bg-[#121620] border border-[#252B3B] text-xs text-white"
          />
        </div>

        <DataTable data={filtered} columns={columns} rowKey={(a) => a.id} />
      </div>
    </Layout>
  );
};
