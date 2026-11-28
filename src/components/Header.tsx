import React from 'react';
import { useLocation } from 'react-router-dom';
import { Bell, Plus } from 'lucide-react';
import { Breadcrumb, BreadcrumbSegment } from './Breadcrumb';
import { useApp } from '../context/AppContext';

interface HeaderProps {
  breadcrumbs: BreadcrumbSegment[];
  actions?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({ breadcrumbs, actions }) => {
  const { activeProject, setCreateWizardOpen, toasts } = useApp();
  const location = useLocation();
  const isCD = location.pathname.startsWith('/cd');

  return (
    <header className="h-14 shrink-0 border-b border-[#1F2432] bg-[#10131B] px-6 flex items-center justify-between gap-4">
      <div className="min-w-0 flex-1 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <Breadcrumb items={breadcrumbs} />
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {actions ? (
          actions
        ) : !isCD ? (
          <button
            type="button"
            onClick={() => setCreateWizardOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Pipeline</span>
          </button>
        ) : null}

        <div className="h-5 w-px bg-[#232938]" />

        <div className="hidden md:flex items-center gap-1.5 text-xs text-[#8C96AA] whitespace-nowrap shrink-0">
          <span>{activeProject.orgName}</span>
          <span className="text-[#4B5468]">/</span>
          <span className="text-[#D5DAE6] font-medium">{activeProject.name}</span>
        </div>

        <div className="relative p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#191E2A] transition-colors shrink-0" title="Notifications">
          <Bell className="w-4 h-4" />
          {toasts.length > 0 && (
            <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#00ADE4]" />
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-full bg-[#1E2638] border border-[#2F3A54] flex items-center justify-center text-[11px] font-semibold text-[#38C6F4]">
            ER
          </div>
          <span className="hidden sm:inline text-xs font-medium text-[#C8D0E0] whitespace-nowrap">
            Elena Rostova
          </span>
        </div>
      </div>
    </header>
  );
};
