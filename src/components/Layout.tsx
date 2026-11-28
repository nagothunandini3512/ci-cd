import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { BreadcrumbSegment } from './Breadcrumb';

interface LayoutProps {
  breadcrumbs: BreadcrumbSegment[];
  headerActions?: React.ReactNode;
  children: React.ReactNode;
  noPadding?: boolean;
}

export const Layout: React.FC<LayoutProps> = ({
  breadcrumbs,
  headerActions,
  children,
  noPadding = false,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#0B0D12] text-[#E6E9F0]">
      <Sidebar collapsed={collapsed} onToggleCollapse={() => setCollapsed((v) => !v)} />
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <Header breadcrumbs={breadcrumbs} actions={headerActions} />
        <main className={`flex-1 overflow-y-auto ${noPadding ? 'flex flex-col overflow-hidden' : 'p-6'}`}>
          {children}
        </main>
      </div>
    </div>
  );
};
