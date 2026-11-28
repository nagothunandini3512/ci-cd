import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FolderGit2,
  Globe2,
  Layers,
  RefreshCw,
  Rocket,
  Server,
} from 'lucide-react';
import { Layout } from '../../components/Layout';
import { useGitOps } from '../../context/GitOpsContext';
import {
  DeploymentOutcomeIndicator,
  HealthStatusIndicator,
  SyncStatusIndicator,
} from '../../components/cd/GitOpsStatusBadge';
import { formatRelativeTime } from '../../utils/formatters';

interface OnboardingStep {
  number: 1 | 2 | 3 | 4 | 5;
  title: string;
  description: string;
  buttonLabel: string;
  to: string;
  completed: boolean;
  summaryText?: string;
  Icon: React.ElementType;
}

export const GitOpsOverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { gitops, syncApplication } = useGitOps();
  const [showCompletedChecklist, setShowCompletedChecklist] = useState(false);

  const hasSyncedDeployment = useMemo(
    () =>
      gitops.deployments.some((d) => d.status === 'Succeeded') ||
      gitops.applications.some((a) => a.syncStatus === 'Synced'),
    [gitops.applications, gitops.deployments]
  );

  const steps: OnboardingStep[] = useMemo(
    () => [
      {
        number: 1,
        title: 'Connect a Repository',
        description:
          'Connect a Git repository, Helm repository or OCI Helm registry containing your deployment configuration.',
        buttonLabel: 'Connect Repository',
        to: '/cd/repositories?action=create',
        completed: gitops.repositories.length > 0,
        summaryText:
          gitops.repositories.length > 0
            ? `${gitops.repositories.length} ${gitops.repositories.length === 1 ? 'repository' : 'repositories'} connected`
            : undefined,
        Icon: FolderGit2,
      },
      {
        number: 2,
        title: 'Register a Kubernetes Cluster',
        description:
          'Connect the Kubernetes cluster where your applications will be deployed.',
        buttonLabel: 'Register Cluster',
        to: '/cd/clusters?action=create',
        completed: gitops.clusters.length > 0,
        summaryText:
          gitops.clusters.length > 0
            ? `${gitops.clusters.length} ${gitops.clusters.length === 1 ? 'cluster' : 'clusters'} registered`
            : undefined,
        Icon: Server,
      },
      {
        number: 3,
        title: 'Create an Environment',
        description:
          'Organize your registered Kubernetes clusters into deployment environments such as Development, QA, Pre-Production or Production.',
        buttonLabel: 'Create Environment',
        to: '/cd/environments?action=create',
        completed: gitops.environments.length > 0,
        summaryText:
          gitops.environments.length > 0
            ? `${gitops.environments.length} ${gitops.environments.length === 1 ? 'environment' : 'environments'} configured`
            : undefined,
        Icon: Globe2,
      },
      {
        number: 4,
        title: 'Create a GitOps Application',
        description:
          'Configure your application deployment source, destination environment, Kubernetes namespace and synchronization policy.',
        buttonLabel: 'Create Application',
        to: '/cd/applications?action=create',
        completed: gitops.applications.length > 0,
        summaryText:
          gitops.applications.length > 0
            ? `${gitops.applications.length} ${gitops.applications.length === 1 ? 'application' : 'applications'} created`
            : undefined,
        Icon: Layers,
      },
      {
        number: 5,
        title: 'Deploy and Monitor',
        description:
          'Synchronize your application and monitor Kubernetes resource health, drift, logs and deployment history.',
        buttonLabel: 'View Applications',
        to: '/cd/applications',
        completed: hasSyncedDeployment,
        summaryText: hasSyncedDeployment
          ? `${gitops.deployments.length} deployment ${gitops.deployments.length === 1 ? 'event' : 'events'} recorded`
          : undefined,
        Icon: Rocket,
      },
    ],
    [
      gitops.applications.length,
      gitops.clusters.length,
      gitops.deployments.length,
      gitops.environments.length,
      gitops.repositories.length,
      hasSyncedDeployment,
    ]
  );

  const completedCount = steps.filter((s) => s.completed).length;
  const allCompleted = completedCount === steps.length;
  const nextRecommendedNumber = steps.find((s) => !s.completed)?.number ?? null;
  const progressPercent = Math.round((completedCount / steps.length) * 100);

  const renderOnboardingChecklist = () => (
    <div className="space-y-3">
      {steps.map((step) => {
        const Icon = step.Icon;
        const isNext = step.number === nextRecommendedNumber;
        return (
          <div
            key={step.number}
            className={`rounded-lg border px-5 py-4 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              isNext
                ? 'border-[#00ADE4]/70 bg-[#121B2B]'
                : step.completed
                ? 'border-emerald-500/25 bg-[#111720]'
                : 'border-[#232836] bg-[#121620]'
            }`}
          >
            <div className="flex items-start gap-4 min-w-0">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold tabular-nums shrink-0 mt-0.5 ${
                  step.completed
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40'
                    : isNext
                    ? 'bg-[#0278D5] text-white'
                    : 'bg-[#1A202E] text-[#8C96AA] border border-[#283044]'
                }`}
              >
                {step.completed ? <CheckCircle2 className="w-4 h-4" /> : step.number}
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      step.completed
                        ? 'text-emerald-400'
                        : isNext
                        ? 'text-[#38C6F4]'
                        : 'text-[#8C96AA]'
                    }`}
                  />
                  <h2 className="text-sm font-semibold text-white">
                    Step {step.number}: {step.title}
                  </h2>
                  {isNext && (
                    <span className="text-[11px] font-medium text-[#38C6F4]">
                      Recommended next step
                    </span>
                  )}
                  {step.completed && step.summaryText && (
                    <span className="text-[11px] text-emerald-400 tabular-nums">
                      · {step.summaryText}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#9BA5BA] leading-relaxed max-w-2xl">
                  {step.description}
                </p>
              </div>
            </div>

            <div className="shrink-0 sm:pl-4">
              <button
                type="button"
                onClick={() => navigate(step.to)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isNext
                    ? 'bg-[#0278D5] hover:bg-[#008CEB] text-white'
                    : step.completed
                    ? 'border border-[#2A3347] bg-[#161B26] hover:bg-[#1E2534] text-[#D5DAE6]'
                    : 'border border-[#2A3347] bg-[#161B26] hover:bg-[#1E2534] text-[#E6E9F0]'
                }`}
              >
                <span>{step.buttonLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <Layout breadcrumbs={[{ label: 'CD (GitOps)', to: '/cd' }, { label: 'Overview' }]}>
      <div className="max-w-5xl mx-auto space-y-6">
        {!allCompleted ? (
          <>
            {/* Guided GitOps Onboarding Header */}
            <div className="rounded-lg border border-[#232836] bg-[#121620] p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <h1 className="text-xl font-bold text-white tracking-tight">
                    Get Started with GitOps
                  </h1>
                  <p className="text-sm text-[#9BA5BA] max-w-2xl">
                    Connect your deployment source and Kubernetes clusters to start deploying and managing applications using GitOps.
                  </p>
                </div>

                <div className="shrink-0 text-left md:text-right">
                  <div className="text-xs font-semibold text-white tabular-nums">
                    {completedCount} of {steps.length} steps completed
                  </div>
                  <div className="w-52 h-1.5 rounded-full bg-[#1C2230] overflow-hidden mt-2">
                    <div
                      className="h-full bg-[#00ADE4] transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {renderOnboardingChecklist()}
          </>
        ) : (
          /* Clean, compact operational overview once all 5 steps are completed (strictly real user data) */
          <div className="space-y-6">
            <div className="rounded-lg border border-[#232836] bg-[#121620] p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-lg font-bold text-white tracking-tight">
                  GitOps Operations Overview
                </h1>
                <p className="text-xs text-[#9BA5BA] mt-1">
                  Active applications, environments, clusters, and recent reconciliations configured in your workspace.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCompletedChecklist((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#283145] bg-[#151A26] hover:bg-[#1C2333] text-xs font-medium text-[#D5DAE6] cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Setup Complete (5 of 5)</span>
                  {showCompletedChecklist ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/cd/applications?action=create')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-white text-xs font-semibold cursor-pointer"
                >
                  <span>Create Application</span>
                </button>
              </div>
            </div>

            {showCompletedChecklist && renderOnboardingChecklist()}

            {/* Compact Real Resource Summary Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                {
                  label: 'Applications',
                  value: gitops.applications.length,
                  to: '/cd/applications',
                },
                {
                  label: 'Environments',
                  value: gitops.environments.length,
                  to: '/cd/environments',
                },
                {
                  label: 'Registered Clusters',
                  value: gitops.clusters.length,
                  to: '/cd/clusters',
                },
                {
                  label: 'Connected Repositories',
                  value: gitops.repositories.length,
                  to: '/cd/repositories',
                },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className="rounded-lg border border-[#232836] bg-[#121620] hover:border-[#34405B] px-4 py-3.5 text-left transition-colors cursor-pointer"
                >
                  <div className="text-[11px] font-medium text-[#8C96AA]">{item.label}</div>
                  <div className="text-2xl font-bold text-white mt-1 tabular-nums">{item.value}</div>
                </button>
              ))}
            </div>

            {/* Active User Applications & Recent Deployments */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-lg border border-[#232836] bg-[#121620] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">
                    Applications ({gitops.applications.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate('/cd/applications')}
                    className="text-xs text-[#38C6F4] hover:underline cursor-pointer"
                  >
                    View All
                  </button>
                </div>
                <div className="divide-y divide-[#1E2332]">
                  {gitops.applications.map((app) => {
                    const env = gitops.environments.find((e) => e.id === app.environmentId);
                    const cluster = gitops.clusters.find((c) => c.id === app.clusterId);
                    return (
                      <div
                        key={app.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div
                          onClick={() => navigate(`/cd/applications/${app.id}`)}
                          className="min-w-0 cursor-pointer group"
                        >
                          <div className="text-xs font-semibold text-white group-hover:text-[#38C6F4] transition-colors">
                            {app.name}
                          </div>
                          <div className="text-[11px] text-[#8C96AA] mt-0.5">
                            {env?.name || '—'} · {cluster?.name || '—'} /{' '}
                            <span className="font-mono">{app.namespace}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <HealthStatusIndicator status={app.healthStatus} />
                          <SyncStatusIndicator status={app.syncStatus} />
                          <button
                            type="button"
                            onClick={() => syncApplication(app.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#273147] bg-[#161D2C] hover:bg-[#1E283D] text-[11px] font-medium text-[#E6E9F0] cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3 text-[#38C6F4]" />
                            <span>Sync</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 rounded-lg border border-[#232836] bg-[#121620] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#38C6F4]" />
                    <h2 className="text-sm font-semibold text-white">Recent Deployments</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/cd/history')}
                    className="text-xs text-[#38C6F4] hover:underline cursor-pointer"
                  >
                    History
                  </button>
                </div>
                <div className="divide-y divide-[#1E2332]">
                  {gitops.deployments.slice(0, 5).map((dep) => (
                    <div
                      key={dep.id}
                      onClick={() => navigate(`/cd/applications/${dep.applicationId}`)}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs cursor-pointer hover:bg-[#161B26] px-1.5 rounded"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          {dep.applicationName}
                        </div>
                        <div className="text-[11px] text-[#8C96AA] truncate">
                          {dep.environmentName} · rev <span className="font-mono">{dep.revision}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <DeploymentOutcomeIndicator status={dep.status} />
                        <span className="text-[11px] text-[#7B859C] tabular-nums">
                          {formatRelativeTime(dep.startedAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                  {gitops.deployments.length === 0 && (
                    <div className="py-6 text-center text-xs text-[#8C96AA]">
                      No deployments recorded yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};
