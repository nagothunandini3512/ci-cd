import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FolderGit2,
  FolderKanban,
  GitBranch,
  Globe2,
  History,
  Home,
  Layers,
  LayoutDashboard,
  Rocket,
  Server,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const CI_NAV_ITEMS = [
  { label: 'Home', to: '/', icon: Home, exact: true },
  { label: 'Pipelines', to: '/pipelines', icon: GitBranch },
];

const STAGE_TEMPLATES_NAV_ITEMS = [
  { label: 'Stage Template Library', to: '/stage-templates', icon: FolderKanban },
];

const CD_NAV_ITEMS = [
  { label: 'Overview', to: '/cd', icon: LayoutDashboard, exact: true },
  { label: 'Applications', to: '/cd/applications', icon: Box },
  { label: 'Application Sets', to: '/cd/applicationsets', icon: Layers },
  { label: 'Environments', to: '/cd/environments', icon: Globe2 },
  { label: 'Clusters', to: '/cd/clusters', icon: Server },
  { label: 'Repositories', to: '/cd/repositories', icon: FolderGit2 },
  { label: 'Projects', to: '/cd/projects', icon: ShieldCheck },
  { label: 'Deployment History', to: '/cd/history', icon: History },
  { label: 'Audit Logs', to: '/cd/audit-logs', icon: Activity },
];

export const Sidebar: React.FC<SidebarProps> = ({ collapsed, onToggleCollapse }) => {
  const { state, activeProject, setActiveProjectId } = useApp();
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const isCDMode = location.pathname.startsWith('/cd');
  const isStageTemplatesMode = location.pathname.startsWith('/stage-templates');
  const activeModule: 'ci' | 'cd' | 'templates' = isCDMode
    ? 'cd'
    : isStageTemplatesMode
    ? 'templates'
    : 'ci';

  const moduleMeta = {
    ci: {
      title: 'Continuous Integration',
      subtitle: 'Builds & Jenkins Pipelines',
    },
    cd: {
      title: 'GitOps Continuous Delivery',
      subtitle: 'Centralized Argo CD',
    },
    templates: {
      title: 'Stage Templates',
      subtitle: 'Reusable CI Stage Library',
    },
  }[activeModule];

  return (
    <aside className="shrink-0 flex h-full select-none">
      {/* Primary Vertical Module Navigation Rail (Harness-inspired) */}
      <div className="w-[74px] shrink-0 bg-[#0A0C11] border-r border-[#1C2130] flex flex-col items-center py-3 justify-between">
        <div className="w-full flex flex-col items-center gap-3">
          {/* Brand Mark */}
          <button
            type="button"
            onClick={() => navigate(activeModule === 'cd' ? '/cd' : '/')}
            className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#00ADE4] to-[#0278D5] flex items-center justify-center shadow-sm cursor-pointer"
            title="Harness CI/CD Platform"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 3L4 7.5V16.5L12 21L20 16.5V7.5L12 3Z"
                stroke="white"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path d="M12 12L20 7.5M12 12V21M12 12L4 7.5" stroke="white" strokeWidth="1.8" />
            </svg>
          </button>

          <div className="w-8 h-px bg-[#1D2231]" />

          {/* 3 Independent Modules */}
          <nav aria-label="Platform Modules" className="w-full px-1.5 space-y-1.5">
            <button
              type="button"
              onClick={() => navigate('/')}
              title="CI — Continuous Integration"
              className={`w-full flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                activeModule === 'ci'
                  ? 'bg-[#00ADE4]/15 text-[#38C6F4] border border-[#00ADE4]/30'
                  : 'text-[#8C96AA] hover:text-[#F1F4FA] hover:bg-[#151A25] border border-transparent'
              }`}
            >
              <Workflow className="w-4 h-4 shrink-0" />
              <span className="leading-tight whitespace-nowrap">CI</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/cd')}
              title="CD — GitOps Continuous Delivery"
              className={`w-full flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                activeModule === 'cd'
                  ? 'bg-[#00ADE4]/15 text-[#38C6F4] border border-[#00ADE4]/30'
                  : 'text-[#8C96AA] hover:text-[#F1F4FA] hover:bg-[#151A25] border border-transparent'
              }`}
            >
              <Rocket className="w-4 h-4 shrink-0" />
              <span className="leading-tight whitespace-nowrap">CD</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/stage-templates')}
              title="Stage Templates"
              className={`w-full flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                activeModule === 'templates'
                  ? 'bg-[#00ADE4]/15 text-[#38C6F4] border border-[#00ADE4]/30'
                  : 'text-[#8C96AA] hover:text-[#F1F4FA] hover:bg-[#151A25] border border-transparent'
              }`}
            >
              <FolderKanban className="w-4 h-4 shrink-0" />
              <span className="leading-tight text-center">Templates</span>
            </button>
          </nav>
        </div>

        {/* Collapse / Expand Secondary Sidebar */}
        <button
          type="button"
          onClick={onToggleCollapse}
          className="p-2 rounded-md text-[#7B859C] hover:text-white hover:bg-[#171C28] transition-colors cursor-pointer"
          title={collapsed ? 'Expand contextual sidebar' : 'Collapse contextual sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Secondary Contextual Sidebar */}
      {!collapsed && (
        <div className="w-56 bg-[#0E1118] border-r border-[#1F2432] flex flex-col">
          {/* Active Module Header */}
          <div className="h-14 px-3.5 border-b border-[#1F2432] flex flex-col justify-center">
            <div className="text-xs font-bold text-white truncate">{moduleMeta.title}</div>
            <div className="text-[11px] text-[#7B859C] truncate">{moduleMeta.subtitle}</div>
          </div>

          {/* Organization -> Project Switcher */}
          <div className="px-3 py-3 border-b border-[#1F2432] relative">
            <div className="text-[11px] font-medium text-[#6B768C] mb-1 truncate">
              {activeProject.orgName}
            </div>
            <button
              type="button"
              onClick={() => setProjectMenuOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md bg-[#151924] border border-[#252B3B] hover:border-[#343D54] text-left transition-colors cursor-pointer"
            >
              <span className="text-xs font-semibold text-[#F1F4FA] truncate">
                {activeProject.name}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#7B859C] shrink-0" />
            </button>

            {projectMenuOpen && (
              <div className="absolute left-3 right-3 top-[68px] z-30 rounded-md border border-[#2B3347] bg-[#161B26] shadow-xl py-1">
                {state.projects.map((proj) => (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => {
                      setActiveProjectId(proj.id);
                      setProjectMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs transition-colors flex items-center justify-between cursor-pointer ${
                      proj.id === activeProject.id
                        ? 'bg-[#00ADE4]/15 text-[#00ADE4] font-semibold'
                        : 'text-[#C8D0E0] hover:bg-[#1E2433]'
                    }`}
                  >
                    <span className="truncate">{proj.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Contextual Navigation Items */}
          <nav className="flex-1 overflow-y-auto px-2 py-2.5 space-y-0.5">
            {activeModule === 'cd' &&
              CD_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.exact}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#00ADE4]/12 text-[#38C6F4]'
                          : 'text-[#9BA5BA] hover:text-[#F1F4FA] hover:bg-[#171C28]'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}

            {activeModule === 'ci' &&
              CI_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isPipelineContext =
                  item.to === '/pipelines' &&
                  (location.pathname.startsWith('/pipelines') ||
                    location.pathname.startsWith('/studio') ||
                    location.pathname.startsWith('/executions'));
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.exact}
                    className={({ isActive }) => {
                      const active = isActive || isPipelineContext;
                      return `flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#00ADE4]/12 text-[#38C6F4]'
                          : 'text-[#9BA5BA] hover:text-[#F1F4FA] hover:bg-[#171C28]'
                      }`;
                    }}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}

            {activeModule === 'templates' &&
              STAGE_TEMPLATES_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = location.pathname.startsWith('/stage-templates');
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#00ADE4]/12 text-[#38C6F4]'
                        : 'text-[#9BA5BA] hover:text-[#F1F4FA] hover:bg-[#171C28]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
          </nav>
        </div>
      )}
    </aside>
  );
};
