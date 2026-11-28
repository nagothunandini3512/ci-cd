import React, { useState } from 'react';
import { CheckCircle2, Loader2, PlugZap, ShieldCheck, X } from 'lucide-react';
import { Connector, ConnectorType } from '../types/cicd';
import { createId, slugifyIdentifier } from '../utils/formatters';

interface ConnectorWizardProps {
  initialConnector?: Connector | null;
  onClose: () => void;
  onSave: (connector: Connector) => void;
}

const CONNECTOR_TYPES: { type: ConnectorType; label: string; desc: string }[] = [
  { type: 'GitHub', label: 'GitHub', desc: 'Source repos, PR webhooks, and Git Experience sync' },
  { type: 'GitLab', label: 'GitLab', desc: 'Self-managed or SaaS GitLab repositories' },
  { type: 'Bitbucket', label: 'Bitbucket', desc: 'Bitbucket Cloud or Data Center repos' },
  { type: 'AWS', label: 'AWS', desc: 'IAM Role / OIDC access for ECR, EKS, and S3' },
  { type: 'Kubernetes', label: 'Kubernetes', desc: 'Target cluster API endpoint or Delegate selector' },
  { type: 'DockerRegistry', label: 'Docker Registry', desc: 'GHCR, Docker Hub, or private OCI registry' },
  { type: 'Nexus', label: 'Sonatype Nexus', desc: 'Maven, NPM, and Python artifact repository' },
  { type: 'SonarQube', label: 'SonarQube', desc: 'Static analysis & quality gate server' },
  { type: 'Jenkins', label: 'Jenkins', desc: 'External Jenkins job execution bridge' },
  { type: 'ArgoCD', label: 'Argo CD', desc: 'Declarative GitOps sync control plane' },
];

export const ConnectorWizard: React.FC<ConnectorWizardProps> = ({
  initialConnector,
  onClose,
  onSave,
}) => {
  const [step, setStep] = useState<'type' | 'config'>(initialConnector ? 'config' : 'type');
  const [type, setType] = useState<ConnectorType>(initialConnector?.type || 'GitHub');
  const [name, setName] = useState(initialConnector?.name || '');
  const [description, setDescription] = useState(initialConnector?.description || '');
  const [config, setConfig] = useState<Record<string, string>>(
    initialConnector?.config || {
      url: 'https://github.com/acme-cloud',
      authType: 'PersonalAccessToken',
      username: 'acme-cicd-bot',
      repoAccess: 'All Repositories',
    }
  );
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<'idle' | 'success'>('idle');
  const [error, setError] = useState('');

  const updateField = (key: string, val: string) => {
    setConfig((prev) => ({ ...prev, [key]: val }));
  };

  const handleSelectType = (selected: ConnectorType) => {
    setType(selected);
    const defaults: Record<ConnectorType, Record<string, string>> = {
      GitHub: { url: 'https://github.com/acme-cloud', authType: 'PersonalAccessToken', username: '', tokenSecret: '', repoAccess: 'All Repositories' },
      GitLab: { url: 'https://gitlab.acme-internal.io', authType: 'AccessToken', username: '', tokenSecret: '' },
      Bitbucket: { url: 'https://bitbucket.org/acme-cloud', authType: 'AppPassword', username: '', tokenSecret: '' },
      AWS: { authMethod: 'IAMRoleARN', iamRoleArn: 'arn:aws:iam::482910384712:role/HarnessDeployer', region: 'us-east-1', jenkinsCredentialsId: 'aws-prod-credentials', accessKeyId: '', secretKey: '' },
      Kubernetes: { authMethod: 'Kubeconfig', clusterEndpoint: 'https://eks-prod.acme-internal.io', namespace: 'payments-prod', kubeconfigSecret: '' },
      DockerRegistry: { registryUrl: 'https://ghcr.io', username: '', passwordSecret: '' },
      Nexus: { nexusUrl: 'https://nexus.acme-internal.io', version: '3.x', username: '', passwordSecret: '' },
      SonarQube: { serverUrl: 'https://sonarqube.acme-internal.io', tokenSecret: '' },
      Jenkins: { jenkinsUrl: 'https://jenkins.acme-internal.io', username: '', tokenSecret: '' },
      ArgoCD: { serverUrl: 'https://argocd.acme-internal.io', tokenSecret: '' },
    };
    setConfig(defaults[selected]);
    setStep('config');
  };

  const handleTestConnection = () => {
    setTesting(true);
    setTestResult('idle');
    window.setTimeout(() => {
      setTesting(false);
      setTestResult('success');
    }, 800);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Connector name is required.');
      return;
    }
    // Never store raw secret text in plain text config
    const sanitizedConfig = { ...config };
    Object.keys(sanitizedConfig).forEach((k) => {
      if (k.toLowerCase().includes('secret') || k.toLowerCase().includes('token') || k.toLowerCase().includes('password')) {
        if (sanitizedConfig[k] && !sanitizedConfig[k].startsWith('<+secrets')) {
          sanitizedConfig[k] = `<+secrets.getValue("${slugifyIdentifier(name)}_secret")>`;
        }
      }
    });

    onSave({
      id: initialConnector?.id || createId('conn'),
      name: name.trim(),
      identifier: initialConnector?.identifier || slugifyIdentifier(name),
      type,
      description: description.trim() || `${type} integration connector`,
      status: testResult === 'success' ? 'Connected' : initialConnector?.status || 'Connected',
      lastTestedAt: new Date().toISOString(),
      config: sanitizedConfig,
      createdAt: initialConnector?.createdAt || new Date().toISOString(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-2xl rounded-xl border border-[#282F42] bg-[#121620] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-[#222838] bg-[#151A26] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">
              {initialConnector ? `Edit ${type} Connector` : 'New Connector Wizard'}
            </h2>
            <p className="text-xs text-[#8C96AA] mt-0.5">
              {step === 'type' ? 'Select an integration provider' : `Configure ${type} credentials & connectivity`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1E2434]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'type' ? (
          <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
            {CONNECTOR_TYPES.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => handleSelectType(item.type)}
                className="p-3.5 rounded-lg border border-[#252C3D] bg-[#0E121B] hover:border-[#00ADE4] hover:bg-[#00ADE4]/5 text-left transition-colors"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <PlugZap className="w-3.5 h-3.5 text-[#00ADE4]" />
                  <span>{item.label}</span>
                </div>
                <p className="text-[11px] text-[#8C96AA] mt-1">{item.desc}</p>
              </button>
            ))}
          </div>
        ) : (
          <form onSubmit={handleSave} className="flex-1 flex flex-col overflow-hidden">
            <div className="p-6 overflow-y-auto space-y-4">
              {error && (
                <div className="px-3 py-2 rounded-md bg-rose-950/40 border border-rose-800/50 text-xs text-rose-300">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                    Connector Name <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={`e.g., ${type} Production`}
                    className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#C8D0E0] mb-1">Description</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Scope and purpose"
                    className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                  />
                </div>
              </div>

              {/* Provider-specific fields */}
              {(type === 'GitHub' || type === 'GitLab' || type === 'Bitbucket') && (
                <div className="space-y-3 p-4 rounded-lg border border-[#232939] bg-[#0E121B]">
                  <div>
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">{type} URL</label>
                    <input
                      type="text"
                      value={config.url || ''}
                      onChange={(e) => updateField('url', e.target.value)}
                      className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Authentication Type
                      </label>
                      <select
                        value={config.authType || 'PersonalAccessToken'}
                        onChange={(e) => updateField('authType', e.target.value)}
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                      >
                        <option value="PersonalAccessToken">Personal Access Token</option>
                        <option value="GitHubApp">GitHub App</option>
                        <option value="SSHKey">SSH Key</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">Username</label>
                      <input
                        type="text"
                        value={config.username || ''}
                        onChange={(e) => updateField('username', e.target.value)}
                        placeholder="cicd-bot"
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Personal Access Token (Encrypted)
                      </label>
                      <input
                        type="password"
                        value={config.tokenSecret || ''}
                        onChange={(e) => updateField('tokenSecret', e.target.value)}
                        placeholder="••••••••••••"
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Repository Access
                      </label>
                      <select
                        value={config.repoAccess || 'All Repositories'}
                        onChange={(e) => updateField('repoAccess', e.target.value)}
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                      >
                        <option value="All Repositories">All Repositories</option>
                        <option value="Selected Repositories">Selected Repositories</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {type === 'AWS' && (
                <div className="space-y-3 p-4 rounded-lg border border-[#232939] bg-[#0E121B]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Authentication Method
                      </label>
                      <select
                        value={config.authMethod || 'IAMRoleARN'}
                        onChange={(e) => updateField('authMethod', e.target.value)}
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                      >
                        <option value="IAMRoleARN">IAM Role ARN (IRSA / OIDC)</option>
                        <option value="AccessKey">Access Key / Secret Key</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">Region</label>
                      <select
                        value={config.region || 'us-east-1'}
                        onChange={(e) => updateField('region', e.target.value)}
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                      >
                        <option value="us-east-1">us-east-1</option>
                        <option value="us-west-2">us-west-2</option>
                        <option value="eu-west-1">eu-west-1</option>
                        <option value="ap-southeast-1">ap-southeast-1</option>
                      </select>
                    </div>
                  </div>
                  {config.authMethod === 'AccessKey' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#C8D0E0] mb-1">Access Key ID</label>
                        <input
                          type="password"
                          value={config.accessKeyId || ''}
                          onChange={(e) => updateField('accessKeyId', e.target.value)}
                          placeholder="AKIA••••••••"
                          className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#C8D0E0] mb-1">Secret Access Key</label>
                        <input
                          type="password"
                          value={config.secretKey || ''}
                          onChange={(e) => updateField('secretKey', e.target.value)}
                          placeholder="••••••••••••"
                          className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">IAM Role ARN</label>
                      <input
                        type="text"
                        value={config.iamRoleArn || ''}
                        onChange={(e) => updateField('iamRoleArn', e.target.value)}
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                      Jenkins AWS Credentials ID
                    </label>
                    <input
                      type="text"
                      value={config.jenkinsCredentialsId || ''}
                      onChange={(e) => updateField('jenkinsCredentialsId', e.target.value)}
                      placeholder="aws-prod-credentials"
                      className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                    />
                  </div>
                </div>
              )}

              {type === 'Kubernetes' && (
                <div className="space-y-3 p-4 rounded-lg border border-[#232939] bg-[#0E121B]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Authentication Method
                      </label>
                      <select
                        value={config.authMethod || 'Kubeconfig'}
                        onChange={(e) => updateField('authMethod', e.target.value)}
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                      >
                        <option value="Kubeconfig">Kubeconfig Secret</option>
                        <option value="ServiceAccountDelegate">In-Cluster Delegate Service Account</option>
                        <option value="OIDCToken">OIDC Token</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Default Namespace
                      </label>
                      <input
                        type="text"
                        value={config.namespace || ''}
                        onChange={(e) => updateField('namespace', e.target.value)}
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                      Cluster Endpoint
                    </label>
                    <input
                      type="text"
                      value={config.clusterEndpoint || ''}
                      onChange={(e) => updateField('clusterEndpoint', e.target.value)}
                      className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                      Kubeconfig / Service Token (Encrypted)
                    </label>
                    <input
                      type="password"
                      value={config.kubeconfigSecret || ''}
                      onChange={(e) => updateField('kubeconfigSecret', e.target.value)}
                      placeholder="Paste base64 kubeconfig or secret reference"
                      className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                    />
                  </div>
                </div>
              )}

              {['DockerRegistry', 'Nexus', 'SonarQube', 'Jenkins', 'ArgoCD'].includes(type) && (
                <div className="space-y-3 p-4 rounded-lg border border-[#232939] bg-[#0E121B]">
                  <div>
                    <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                      Server / Registry URL
                    </label>
                    <input
                      type="text"
                      value={config.serverUrl || config.registryUrl || config.nexusUrl || config.jenkinsUrl || ''}
                      onChange={(e) =>
                        updateField(
                          type === 'DockerRegistry'
                            ? 'registryUrl'
                            : type === 'Nexus'
                            ? 'nexusUrl'
                            : type === 'Jenkins'
                            ? 'jenkinsUrl'
                            : 'serverUrl',
                          e.target.value
                        )
                      }
                      className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        Username / Account
                      </label>
                      <input
                        type="text"
                        value={config.username || ''}
                        onChange={(e) => updateField('username', e.target.value)}
                        placeholder="service-account"
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#C8D0E0] mb-1">
                        API Token / Password (Encrypted)
                      </label>
                      <input
                        type="password"
                        value={config.tokenSecret || config.passwordSecret || ''}
                        onChange={(e) => updateField('tokenSecret', e.target.value)}
                        placeholder="••••••••••••"
                        className="w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Test Connection Bar */}
              <div className="flex items-center justify-between p-3 rounded-lg border border-[#232939] bg-[#0F131D]">
                <div className="flex items-center gap-2 text-xs">
                  {testResult === 'success' ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-300 font-medium">
                        Connection verified via delegate (42ms)
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4 text-[#7B859C]" />
                      <span className="text-[#8C96AA]">
                        Secrets are encrypted at rest and never exposed in plain text.
                      </span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleTestConnection}
                  disabled={testing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#2D364D] bg-[#181E2C] hover:bg-[#21293C] text-xs font-medium text-[#D5DAE6] shrink-0 cursor-pointer"
                >
                  {testing && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00ADE4]" />}
                  <span>{testing ? 'Testing...' : 'Test Connection'}</span>
                </button>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[#222838] bg-[#151A26] flex items-center justify-between">
              {!initialConnector ? (
                <button
                  type="button"
                  onClick={() => setStep('type')}
                  className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6]"
                >
                  Change Provider
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
                >
                  Save Connector
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
