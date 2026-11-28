import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { GitOpsProvider } from './context/GitOpsContext';
import { CreatePipelineWizard } from './components/CreatePipelineWizard';
import { RunPipelineModal } from './components/RunPipelineModal';
import { ToastContainer } from './components/ToastContainer';
import { HomePage } from './pages/HomePage';
import { PipelinesPage } from './pages/PipelinesPage';
import { PipelineStudioPage } from './pages/PipelineStudioPage';
import { ExecutionsPage } from './pages/ExecutionsPage';
import { ExecutionDetailsPage } from './pages/ExecutionDetailsPage';
import { RepositoriesPage } from './pages/RepositoriesPage';
import { ConnectorsPage } from './pages/ConnectorsPage';
import { SecretsPage } from './pages/SecretsPage';
import { TriggersPage } from './pages/TriggersPage';
import { EnvironmentsPage } from './pages/EnvironmentsPage';
import { InfrastructurePage } from './pages/InfrastructurePage';
import { ArtifactsPage } from './pages/ArtifactsPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { StageTemplatesPage } from './pages/StageTemplatesPage';
import { StageTemplateBuilderPage } from './pages/StageTemplateBuilderPage';
import { DelegatesPage } from './pages/DelegatesPage';
import { ProjectSettingsPage } from './pages/ProjectSettingsPage';
import { GitOpsOverviewPage } from './pages/cd/GitOpsOverviewPage';
import { GitOpsApplicationsPage } from './pages/cd/GitOpsApplicationsPage';
import { GitOpsApplicationDetailsPage } from './pages/cd/GitOpsApplicationDetailsPage';
import { GitOpsApplicationSetsPage } from './pages/cd/GitOpsApplicationSetsPage';
import { GitOpsEnvironmentsPage } from './pages/cd/GitOpsEnvironmentsPage';
import { GitOpsClustersPage } from './pages/cd/GitOpsClustersPage';
import { GitOpsRepositoriesPage } from './pages/cd/GitOpsRepositoriesPage';
import { GitOpsProjectsPage } from './pages/cd/GitOpsProjectsPage';
import { GitOpsDeploymentHistoryPage } from './pages/cd/GitOpsDeploymentHistoryPage';
import { GitOpsAuditLogsPage } from './pages/cd/GitOpsAuditLogsPage';

export default function App() {
  return (
    <AppProvider>
      <GitOpsProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/pipelines" element={<PipelinesPage />} />
            <Route path="/studio/:id" element={<PipelineStudioPage />} />
            <Route path="/studio/:id/branch/*" element={<PipelineStudioPage />} />
            <Route path="/stage-templates" element={<StageTemplatesPage />} />
            <Route path="/stage-templates/:templateId" element={<StageTemplateBuilderPage />} />
            <Route path="/executions" element={<ExecutionsPage />} />
            <Route path="/executions/:id" element={<ExecutionDetailsPage />} />
            <Route path="/repositories" element={<RepositoriesPage />} />
            <Route path="/connectors" element={<ConnectorsPage />} />
            <Route path="/secrets" element={<SecretsPage />} />
            <Route path="/triggers" element={<TriggersPage />} />
            <Route path="/environments" element={<EnvironmentsPage />} />
            <Route path="/infrastructure" element={<InfrastructurePage />} />
            <Route path="/artifacts" element={<ArtifactsPage />} />
            <Route path="/templates" element={<TemplatesPage />} />
            <Route path="/delegates" element={<DelegatesPage />} />
            <Route path="/settings" element={<ProjectSettingsPage />} />

            {/* CD (GitOps) Module Routes */}
            <Route path="/cd" element={<GitOpsOverviewPage />} />
            <Route path="/cd/applications" element={<GitOpsApplicationsPage />} />
            <Route path="/cd/applications/:appId" element={<GitOpsApplicationDetailsPage />} />
            <Route path="/cd/applicationsets" element={<GitOpsApplicationSetsPage />} />
            <Route path="/cd/environments" element={<GitOpsEnvironmentsPage />} />
            <Route path="/cd/clusters" element={<GitOpsClustersPage />} />
            <Route path="/cd/repositories" element={<GitOpsRepositoriesPage />} />
            <Route path="/cd/projects" element={<GitOpsProjectsPage />} />
            <Route path="/cd/history" element={<GitOpsDeploymentHistoryPage />} />
            <Route path="/cd/audit-logs" element={<GitOpsAuditLogsPage />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>

          <CreatePipelineWizard />
          <RunPipelineModal />
          <ToastContainer />
        </BrowserRouter>
      </GitOpsProvider>
    </AppProvider>
  );
}
