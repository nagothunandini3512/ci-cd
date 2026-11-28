import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Plus,
  Save,
  Tag,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { STAGE_METADATA } from '../data/stepCatalog';
import {
  KeyValuePair,
  PipelineStage,
  PipelineStep,
} from '../types/cicd';
import { generateStepCommandPreview } from '../utils/commandGenerator';
import { slugifyIdentifier } from '../utils/formatters';
import { ContextualResourceTab } from './ContextualResourceModal';

interface ConfigurationDrawerProps {
  mode: 'stage' | 'step' | null;
  stage: PipelineStage | null;
  step: PipelineStep | null;
  onClose: () => void;
  onSaveStage: (updatedStage: PipelineStage) => void;
  onSaveStep: (stageId: string, updatedStep: PipelineStep) => void;
  onOpenResources?: (tab: ContextualResourceTab) => void;
}

type DrawerTab = 'config' | 'env';

const inputCls =
  'w-full px-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white';
const monoInputCls = `${inputCls} font-mono`;
const labelCls = 'block text-xs font-medium text-[#C8D0E0] mb-1.5';

const MAVEN_LIFECYCLE_GOALS = [
  'clean',
  'validate',
  'compile',
  'test',
  'package',
  'verify',
  'install',
  'deploy',
] as const;

const MAVEN_SHORTCUTS: string[][] = [
  ['clean', 'test'],
  ['clean', 'package'],
  ['clean', 'verify'],
  ['clean', 'install'],
  ['clean', 'deploy'],
];

const GRADLE_COMMON_TASKS = [
  'clean',
  'compileJava',
  'test',
  'build',
  'assemble',
  'check',
  'publish',
] as const;

export const ConfigurationDrawer: React.FC<ConfigurationDrawerProps> = ({
  mode,
  stage,
  step,
  onClose,
  onSaveStage,
  onSaveStep,
  onOpenResources,
}) => {
  const { state } = useApp();
  const [activeTab, setActiveTab] = useState<DrawerTab>('config');
  const [draftStage, setDraftStage] = useState<PipelineStage | null>(null);
  const [draftStep, setDraftStep] = useState<PipelineStep | null>(null);
  const [stageTagInput, setStageTagInput] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setActiveTab('config');
    setStageTagInput('');
    setError('');
    if (mode === 'stage' && stage) {
      setDraftStage(JSON.parse(JSON.stringify(stage)));
      setDraftStep(null);
    } else if (mode === 'step' && step) {
      setDraftStep(JSON.parse(JSON.stringify(step)));
      setDraftStage(null);
    } else {
      setDraftStage(null);
      setDraftStep(null);
    }
  }, [mode, stage, step]);

  if (!mode || (!draftStage && !draftStep)) return null;

  const updateStepCfg = (key: string, val: unknown) => {
    if (!draftStep) return;
    setDraftStep({
      ...draftStep,
      config: { ...draftStep.config, [key]: val },
    });
  };

  const updateStepCfgBatch = (patch: Record<string, unknown>) => {
    if (!draftStep) return;
    setDraftStep({
      ...draftStep,
      config: { ...draftStep.config, ...patch },
    });
  };

  const renderResourceLink = (tab: ContextualResourceTab, text: string) => {
    if (!onOpenResources) return null;
    return (
      <button
        type="button"
        onClick={() => onOpenResources(tab)}
        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#38C6F4] hover:underline cursor-pointer"
      >
        <span>{text}</span>
        <ExternalLink className="w-3 h-3" />
      </button>
    );
  };

  const renderKeyValues = (items: KeyValuePair[], onChange: (next: KeyValuePair[]) => void) => (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-[#C8D0E0]">Environment Variables</span>
          {renderResourceLink('secrets', 'Manage Secrets')}
        </div>
        <button
          type="button"
          onClick={() => onChange([...items, { key: '', value: '', isSecret: false }])}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#38C6F4] hover:underline cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Variable</span>
        </button>
      </div>
      {items.length === 0 && (
        <p className="text-xs text-[#6B768C] py-4 text-center border border-dashed border-[#242B3D] rounded-md">
          No variables configured at this scope.
        </p>
      )}
      {items.map((v, idx) => (
        <div key={idx} className="flex items-center gap-2">
          <input
            type="text"
            placeholder="KEY"
            value={v.key}
            onChange={(e) => {
              const next = [...items];
              next[idx] = { ...next[idx], key: e.target.value };
              onChange(next);
            }}
            className={monoInputCls}
          />
          <input
            type={v.isSecret ? 'password' : 'text'}
            placeholder="Value or <+secrets.getValue(...)>"
            value={v.value}
            onChange={(e) => {
              const next = [...items];
              next[idx] = { ...next[idx], value: e.target.value };
              onChange(next);
            }}
            className={monoInputCls}
          />
          <label className="flex items-center gap-1 text-[11px] text-[#8C96AA] shrink-0">
            <input
              type="checkbox"
              checked={Boolean(v.isSecret)}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...next[idx], isSecret: e.target.checked };
                onChange(next);
              }}
            />
            <span>Secret</span>
          </label>
          <button
            type="button"
            onClick={() => onChange(items.filter((_, i) => i !== idx))}
            className="p-1.5 text-[#6B768C] hover:text-rose-400 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );

  const addDraftStageTag = (raw: string) => {
    if (!draftStage) return;
    const cleaned = raw.trim().replace(/^,+|,+$/g, '');
    if (!cleaned) return;
    const parts = cleaned
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    const existing = draftStage.tags || [];
    const next = [...existing];
    for (const p of parts) {
      if (!next.some((t) => t.toLowerCase() === p.toLowerCase())) {
        next.push(p);
      }
    }
    setDraftStage({ ...draftStage, tags: next });
    setStageTagInput('');
  };

  const removeDraftStageTag = (tagToRemove: string) => {
    if (!draftStage) return;
    setDraftStage({
      ...draftStage,
      tags: (draftStage.tags || []).filter((t) => t !== tagToRemove),
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'stage' && draftStage) {
      if (!draftStage.name.trim()) {
        setError('Stage Name is required.');
        return;
      }
      const pending = stageTagInput.trim();
      const existingTags = draftStage.tags || [];
      const finalTags =
        pending && !existingTags.some((t) => t.toLowerCase() === pending.toLowerCase())
          ? [...existingTags, pending]
          : existingTags;
      onSaveStage({
        ...draftStage,
        name: draftStage.name.trim(),
        identifier: draftStage.identifier || slugifyIdentifier(draftStage.name),
        tags: finalTags,
      });
      onClose();
    } else if (mode === 'step' && draftStep && stage) {
      if (!draftStep.name.trim()) {
        setError('Step Name is required.');
        return;
      }
      onSaveStep(stage.id, {
        ...draftStep,
        name: draftStep.name.trim(),
        identifier: draftStep.identifier || slugifyIdentifier(draftStep.name),
      });
      onClose();
    }
  };

  const toggleGoalItem = (
    list: string[],
    item: string,
    key: 'mavenGoals' | 'gradleTasksList'
  ) => {
    const exists = list.includes(item);
    const next = exists ? list.filter((g) => g !== item) : [...list, item];
    updateStepCfg(key, next);
  };

  const moveGoalItem = (
    list: string[],
    idx: number,
    dir: -1 | 1,
    key: 'mavenGoals' | 'gradleTasksList'
  ) => {
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    [next[idx], next[target]] = [next[target], next[idx]];
    updateStepCfg(key, next);
  };

  const renderCommandPreviewBox = (s: PipelineStep) => {
    const preview = generateStepCommandPreview(s, state.connectors);
    return (
      <div className="p-3.5 rounded-lg border border-[#253047] bg-[#0B0E15] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#38C6F4]">
            <Terminal className="w-3.5 h-3.5" />
            <span>Generated Command Preview</span>
          </div>
          {preview.missingRequired.length > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-400">
              <AlertTriangle className="w-3 h-3" />
              <span>{preview.missingRequired.length} warning(s)</span>
            </span>
          )}
        </div>

        <pre className="p-2.5 rounded bg-[#07090E] border border-[#1E2434] text-[11px] font-mono text-[#E2E8F0] whitespace-pre-wrap break-all">
          {preview.command}
        </pre>

        {preview.jenkinsCommandBlock && (
          <div>
            <div className="text-[11px] font-medium text-[#8C96AA] mb-1">
              Jenkins Pipeline Execution (AWS Credentials Binding)
            </div>
            <pre className="p-2.5 rounded bg-[#07090E] border border-[#1E2434] text-[11px] font-mono text-emerald-300 whitespace-pre-wrap break-all">
              {preview.jenkinsCommandBlock}
            </pre>
          </div>
        )}

        {preview.sharedLibraryCall && (
          <div>
            <div className="text-[11px] font-medium text-[#8C96AA] mb-1">
              Jenkins Shared Library Call ({preview.sharedLibraryFile || 'Jenkins-shared-Library'})
            </div>
            <pre className="p-2.5 rounded bg-[#07090E] border border-[#1E2434] text-[11px] font-mono text-amber-300 whitespace-pre-wrap break-all">
              {preview.sharedLibraryCall}
            </pre>
          </div>
        )}

        {preview.missingRequired.length > 0 && (
          <div className="text-[11px] text-amber-300 space-y-0.5">
            {preview.missingRequired.map((m, i) => (
              <div key={i}>• {m}</div>
            ))}
          </div>
        )}

        {preview.notes && <p className="text-[11px] text-[#8C96AA] leading-relaxed">{preview.notes}</p>}
        {preview.requiresBackendNote && (
          <p className="text-[11px] text-[#7B859C] italic">{preview.requiresBackendNote}</p>
        )}
      </div>
    );
  };

  const renderStepSpecificFields = (s: PipelineStep) => {
    const c = s.config;
    switch (s.type) {
      // ========================
      // JAVA: MAVEN BUILD
      // ========================
      case 'MavenBuild': {
        const selectedGoals = c.mavenGoals || ['clean', 'test', 'package'];
        return (
          <div className="space-y-4">
            {/* Maven Settings */}
            <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
              <div className="text-xs font-semibold text-[#38C6F4]">Maven Settings</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Maven Version</label>
                  <select
                    value={c.mavenVersion || '3.9.6'}
                    onChange={(e) => updateStepCfg('mavenVersion', e.target.value)}
                    className={inputCls}
                  >
                    <option value="3.8.8">Maven 3.8.8</option>
                    <option value="3.9.6">Maven 3.9.6</option>
                    <option value="3.9.9">Maven 3.9.9</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>JDK Version</label>
                  <select
                    value={c.jdkVersion || '21'}
                    onChange={(e) => updateStepCfg('jdkVersion', e.target.value)}
                    className={inputCls}
                  >
                    <option value="11">JDK 11</option>
                    <option value="17">JDK 17</option>
                    <option value="21">JDK 21</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>pom.xml Path</label>
                  <input
                    type="text"
                    value={c.pomPath || 'pom.xml'}
                    onChange={(e) => updateStepCfg('pomPath', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Working Directory</label>
                  <input
                    type="text"
                    value={c.workingDirectory || '.'}
                    onChange={(e) => updateStepCfg('workingDirectory', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              </div>
            </div>

            {/* Maven Execution Section */}
            <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
              <div className="text-xs font-semibold text-[#38C6F4]">
                Maven Execution & Lifecycle Goals
              </div>

              <div>
                <label className={labelCls}>Quick Goal Combinations</label>
                <div className="flex flex-wrap gap-1.5">
                  {MAVEN_SHORTCUTS.map((combo) => {
                    const label = combo.join(' ');
                    const isSame =
                      selectedGoals.length === combo.length &&
                      combo.every((g, i) => selectedGoals[i] === g);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => updateStepCfg('mavenGoals', [...combo])}
                        className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-colors cursor-pointer ${
                          isSame
                            ? 'border-[#00ADE4] bg-[#00ADE4]/15 text-[#38C6F4]'
                            : 'border-[#283044] bg-[#0B0D12] text-[#9BA5BA] hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className={labelCls}>Select Lifecycle Goals</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {MAVEN_LIFECYCLE_GOALS.map((goal) => {
                    const active = selectedGoals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() => toggleGoalItem(selectedGoals, goal, 'mavenGoals')}
                        className={`px-2 py-1.5 rounded text-xs font-mono border transition-colors cursor-pointer ${
                          active
                            ? 'border-[#00ADE4] bg-[#00ADE4]/15 text-white'
                            : 'border-[#252C3D] bg-[#0B0D12] text-[#8C96AA] hover:text-white'
                        }`}
                      >
                        {goal}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className={labelCls}>Execution Order ({selectedGoals.length} selected)</label>
                {selectedGoals.length === 0 ? (
                  <p className="text-[11px] text-amber-400">
                    Select one or more Maven goals above.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {selectedGoals.map((g, idx) => (
                      <div
                        key={`${g}-${idx}`}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#242C3F]"
                      >
                        <span className="text-xs font-mono text-white tabular-nums">
                          {idx + 1}. {g}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveGoalItem(selectedGoals, idx, -1, 'mavenGoals')}
                            className="p-1 text-[#8C96AA] hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Move up"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === selectedGoals.length - 1}
                            onClick={() => moveGoalItem(selectedGoals, idx, 1, 'mavenGoals')}
                            className="p-1 text-[#8C96AA] hover:text-white disabled:opacity-30 cursor-pointer"
                            title="Move down"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Maven Profiles (-P)</label>
                  <input
                    type="text"
                    value={c.mavenProfiles || ''}
                    onChange={(e) => updateStepCfg('mavenProfiles', e.target.value)}
                    placeholder="prod,integration"
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Test Failure Handling</label>
                  <select
                    value={c.testFailureHandling || 'FailBuild'}
                    onChange={(e) => updateStepCfg('testFailureHandling', e.target.value)}
                    className={inputCls}
                  >
                    <option value="FailBuild">Fail Build on Test Failure</option>
                    <option value="IgnoreFailures">Ignore Test Failures</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#C8D0E0]">
                <input
                  type="checkbox"
                  checked={Boolean(c.skipTests)}
                  onChange={(e) => updateStepCfg('skipTests', e.target.checked)}
                />
                <span>Skip Tests (-DskipTests)</span>
              </label>

              <div>
                <label className={labelCls}>Additional Maven Arguments</label>
                <input
                  type="text"
                  value={c.additionalArgs || ''}
                  onChange={(e) => updateStepCfg('additionalArgs', e.target.value)}
                  placeholder="-B -U -T 1C"
                  className={monoInputCls}
                />
              </div>
            </div>

            {/* Environment Section */}
            <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#38C6F4]">Maven Environment</span>
                {renderResourceLink('secrets', 'Manage Secrets')}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Maven settings.xml Path</label>
                  <input
                    type="text"
                    value={c.mavenSettingsXml || ''}
                    onChange={(e) => updateStepCfg('mavenSettingsXml', e.target.value)}
                    placeholder="settings.xml"
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Repository Credentials Ref</label>
                  <input
                    type="text"
                    value={c.repoCredentialsRef || ''}
                    onChange={(e) => updateStepCfg('repoCredentialsRef', e.target.value)}
                    placeholder='<+secrets.getValue("nexus_publish_pwd")>'
                    className={monoInputCls}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('env')}
                className="text-[11px] text-[#38C6F4] hover:underline cursor-pointer"
              >
                Configure custom step Environment Variables ({s.envVariables.length}) →
              </button>
            </div>
          </div>
        );
      }

      // ========================
      // JAVA: GRADLE BUILD
      // ========================
      case 'GradleBuild': {
        const selectedTasks = c.gradleTasksList || ['clean', 'build'];
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="text-xs font-semibold text-[#38C6F4]">Gradle Build Configuration</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Gradle Version</label>
                <select
                  value={c.gradleVersion || '8.7'}
                  onChange={(e) => updateStepCfg('gradleVersion', e.target.value)}
                  className={inputCls}
                >
                  <option value="7.6">Gradle 7.6</option>
                  <option value="8.5">Gradle 8.5</option>
                  <option value="8.7">Gradle 8.7</option>
                  <option value="8.10">Gradle 8.10</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>JDK Version</label>
                <select
                  value={c.jdkVersion || '17'}
                  onChange={(e) => updateStepCfg('jdkVersion', e.target.value)}
                  className={inputCls}
                >
                  <option value="11">JDK 11</option>
                  <option value="17">JDK 17</option>
                  <option value="21">JDK 21</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>build.gradle Path</label>
                <input
                  type="text"
                  value={c.buildGradlePath || 'build.gradle'}
                  onChange={(e) => updateStepCfg('buildGradlePath', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Working Directory</label>
                <input
                  type="text"
                  value={c.workingDirectory || '.'}
                  onChange={(e) => updateStepCfg('workingDirectory', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>Gradle Tasks</label>
              <div className="grid grid-cols-4 gap-1.5">
                {GRADLE_COMMON_TASKS.map((t) => {
                  const active = selectedTasks.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleGoalItem(selectedTasks, t, 'gradleTasksList')}
                      className={`px-2 py-1.5 rounded text-xs font-mono border transition-colors cursor-pointer ${
                        active
                          ? 'border-[#00ADE4] bg-[#00ADE4]/15 text-white'
                          : 'border-[#252C3D] bg-[#0B0D12] text-[#8C96AA] hover:text-white'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedTasks.length > 0 && (
              <div className="space-y-1">
                <label className={labelCls}>Task Execution Order</label>
                {selectedTasks.map((t, idx) => (
                  <div
                    key={`${t}-${idx}`}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#0B0D12] border border-[#242C3F]"
                  >
                    <span className="text-xs font-mono text-white tabular-nums">
                      {idx + 1}. {t}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveGoalItem(selectedTasks, idx, -1, 'gradleTasksList')}
                        className="p-1 text-[#8C96AA] hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === selectedTasks.length - 1}
                        onClick={() => moveGoalItem(selectedTasks, idx, 1, 'gradleTasksList')}
                        className="p-1 text-[#8C96AA] hover:text-white disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Custom Tasks</label>
                <input
                  type="text"
                  value={c.customGradleTasks || ''}
                  onChange={(e) => updateStepCfg('customGradleTasks', e.target.value)}
                  placeholder="spotlessCheck jacocoTestReport"
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Gradle Properties (comma separated)</label>
                <input
                  type="text"
                  value={c.gradleProperties || ''}
                  onChange={(e) => updateStepCfg('gradleProperties', e.target.value)}
                  placeholder="env=prod,skipLint=false"
                  className={monoInputCls}
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>Additional Arguments</label>
              <input
                type="text"
                value={c.additionalArgs || ''}
                onChange={(e) => updateStepCfg('additionalArgs', e.target.value)}
                placeholder="--no-daemon --stacktrace"
                className={monoInputCls}
              />
            </div>
          </div>
        );
      }

      // ========================
      // PYTHON BUILD STEPS
      // ========================
      case 'PythonDependencyInstall':
      case 'PythonBuild':
      case 'PythonUnitTests':
      case 'PythonPackageCreation':
      case 'PythonPublish':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="text-xs font-semibold text-[#38C6F4]">Python Build Configuration</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Python Version</label>
                <select
                  value={c.pythonVersion || '3.12'}
                  onChange={(e) => updateStepCfg('pythonVersion', e.target.value)}
                  className={inputCls}
                >
                  <option value="3.10">Python 3.10</option>
                  <option value="3.11">Python 3.11</option>
                  <option value="3.12">Python 3.12</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Dependency Manager</label>
                <select
                  value={c.dependencyManager || 'pip'}
                  onChange={(e) => updateStepCfg('dependencyManager', e.target.value)}
                  className={inputCls}
                >
                  <option value="pip">pip</option>
                  <option value="Poetry">Poetry</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Manifest File</label>
                <input
                  type="text"
                  value={c.manifestFile || 'requirements.txt'}
                  onChange={(e) => updateStepCfg('manifestFile', e.target.value)}
                  placeholder="requirements.txt or pyproject.toml"
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Working Directory</label>
                <input
                  type="text"
                  value={c.workingDirectory || '.'}
                  onChange={(e) => updateStepCfg('workingDirectory', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>
                {s.type === 'PythonUnitTests' ? 'Test Command' : 'Execution Command'}
              </label>
              <input
                type="text"
                value={s.type === 'PythonUnitTests' ? c.testCommand || '' : c.buildCommand || ''}
                onChange={(e) =>
                  updateStepCfg(
                    s.type === 'PythonUnitTests' ? 'testCommand' : 'buildCommand',
                    e.target.value
                  )
                }
                className={monoInputCls}
              />
            </div>
            {s.type === 'PythonPublish' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className={labelCls}>Publish Registry / Repo</label>
                  <input
                    type="text"
                    value={c.publishRegistry || ''}
                    onChange={(e) => updateStepCfg('publishRegistry', e.target.value)}
                    placeholder="nexus-pypi"
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-[#C8D0E0]">Credentials Ref</label>
                    {renderResourceLink('secrets', 'Secrets')}
                  </div>
                  <input
                    type="text"
                    value={c.repoCredentialsRef || ''}
                    onChange={(e) => updateStepCfg('repoCredentialsRef', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              </div>
            )}
          </div>
        );

      // ========================
      // NODE.JS BUILD STEPS
      // ========================
      case 'NpmInstall':
      case 'YarnInstall':
      case 'NodeBuild':
      case 'NodeUnitTests':
      case 'NodePackageCreation':
      case 'NodePublish':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="text-xs font-semibold text-[#38C6F4]">Node.js Build Configuration</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Node Version</label>
                <select
                  value={c.nodeVersion || '20'}
                  onChange={(e) => updateStepCfg('nodeVersion', e.target.value)}
                  className={inputCls}
                >
                  <option value="18">Node 18 LTS</option>
                  <option value="20">Node 20 LTS</option>
                  <option value="22">Node 22 Current</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Package Manager</label>
                <select
                  value={c.packageManager || 'npm'}
                  onChange={(e) => updateStepCfg('packageManager', e.target.value)}
                  className={inputCls}
                >
                  <option value="npm">npm</option>
                  <option value="yarn">yarn</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>package.json Path</label>
                <input
                  type="text"
                  value={c.packageJsonPath || 'package.json'}
                  onChange={(e) => updateStepCfg('packageJsonPath', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Working Directory</label>
                <input
                  type="text"
                  value={c.workingDirectory || '.'}
                  onChange={(e) => updateStepCfg('workingDirectory', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>
                {s.type === 'NodeUnitTests' ? 'Test Command' : 'Execution Command'}
              </label>
              <input
                type="text"
                value={s.type === 'NodeUnitTests' ? c.testCommand || '' : c.buildCommand || ''}
                onChange={(e) =>
                  updateStepCfg(
                    s.type === 'NodeUnitTests' ? 'testCommand' : 'buildCommand',
                    e.target.value
                  )
                }
                className={monoInputCls}
              />
            </div>
            {s.type === 'NodePublish' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className={labelCls}>Registry URL</label>
                  <input
                    type="text"
                    value={c.publishRegistry || ''}
                    onChange={(e) => updateStepCfg('publishRegistry', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-[#C8D0E0]">Credentials Ref</label>
                    {renderResourceLink('secrets', 'Secrets')}
                  </div>
                  <input
                    type="text"
                    value={c.repoCredentialsRef || ''}
                    onChange={(e) => updateStepCfg('repoCredentialsRef', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              </div>
            )}
          </div>
        );

      // ========================
      // SECURITY: SONARQUBE & SAST
      // ========================
      case 'SonarQubeScan':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#38C6F4]">SonarQube Scan</span>
              {renderResourceLink('connectors', 'Manage Connectors')}
            </div>
            <div>
              <label className={labelCls}>SonarQube Connector</label>
              <select
                value={c.connectorRef || 'sonarqube_prod'}
                onChange={(e) => updateStepCfg('connectorRef', e.target.value)}
                className={inputCls}
              >
                {state.connectors
                  .filter((cn) => cn.type === 'SonarQube')
                  .map((cn) => (
                    <option key={cn.id} value={cn.identifier}>
                      {cn.name} ({cn.identifier})
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Project Key *</label>
                <input
                  type="text"
                  value={c.projectKey || ''}
                  onChange={(e) => updateStepCfg('projectKey', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Project Name</label>
                <input
                  type="text"
                  value={c.projectName || ''}
                  onChange={(e) => updateStepCfg('projectName', e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Source Directory</label>
                <input
                  type="text"
                  value={c.sourceDirectory || 'src/'}
                  onChange={(e) => updateStepCfg('sourceDirectory', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Scanner Configuration</label>
                <select
                  value={c.scannerConfig || 'sonar-scanner'}
                  onChange={(e) => updateStepCfg('scannerConfig', e.target.value)}
                  className={inputCls}
                >
                  <option value="sonar-scanner">SonarScanner CLI</option>
                  <option value="maven">Maven Sonar Plugin (mvn sonar:sonar)</option>
                  <option value="gradle">Gradle Sonar Plugin (./gradlew sonar)</option>
                </select>
              </div>
            </div>
            <div>
              <label className={labelCls}>Additional Arguments</label>
              <input
                type="text"
                value={c.additionalArgs || ''}
                onChange={(e) => updateStepCfg('additionalArgs', e.target.value)}
                placeholder="-Dsonar.exclusions=**/generated/**"
                className={monoInputCls}
              />
            </div>
          </div>
        );

      case 'QualityGate':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-teal-400">SonarQube Quality Gate</span>
              {renderResourceLink('connectors', 'Manage Connectors')}
            </div>
            <div>
              <label className={labelCls}>SonarQube Connector</label>
              <select
                value={c.connectorRef || 'sonarqube_prod'}
                onChange={(e) => updateStepCfg('connectorRef', e.target.value)}
                className={inputCls}
              >
                {state.connectors
                  .filter((cn) => cn.type === 'SonarQube')
                  .map((cn) => (
                    <option key={cn.id} value={cn.identifier}>
                      {cn.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Project Key *</label>
                <input
                  type="text"
                  value={c.projectKey || ''}
                  onChange={(e) => updateStepCfg('projectKey', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Quality Gate Timeout</label>
                <input
                  type="text"
                  value={c.qualityGateTimeout || '5m'}
                  onChange={(e) => updateStepCfg('qualityGateTimeout', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#C8D0E0]">
              <input
                type="checkbox"
                checked={c.failOnQualityGateError !== false}
                onChange={(e) => updateStepCfg('failOnQualityGateError', e.target.checked)}
              />
              <span>Fail Pipeline if Quality Gate Fails</span>
            </label>
          </div>
        );

      case 'SASTScan':
      case 'SecretDetection':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="text-xs font-semibold text-amber-400">Static Security Analysis</div>
            {s.type === 'SASTScan' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>SAST Engine</label>
                  <select
                    value={c.sastEngine || 'Semgrep'}
                    onChange={(e) => updateStepCfg('sastEngine', e.target.value)}
                    className={inputCls}
                  >
                    <option value="Semgrep">Semgrep</option>
                    <option value="Checkmarx">Checkmarx</option>
                    <option value="Snyk">Snyk Code</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Ruleset Path / Profile</label>
                  <input
                    type="text"
                    value={c.rulesetPath || 'p/security-audit'}
                    onChange={(e) => updateStepCfg('rulesetPath', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              </div>
            )}
            <div>
              <label className={labelCls}>Source Directory</label>
              <input
                type="text"
                value={c.sourceDirectory || '.'}
                onChange={(e) => updateStepCfg('sourceDirectory', e.target.value)}
                className={monoInputCls}
              />
            </div>
          </div>
        );

      // ========================
      // TRIVY (STRICT MAPPING TO vars/trivyScan.groovy)
      // ONLY: scanType, target, reportName
      // ========================
      case 'TrivyFSScan':
      case 'TrivyImageScan': {
        const currentScanType = c.scanType || (s.type === 'TrivyImageScan' ? 'image' : 'fs');
        const currentReportName = c.reportName || `trivy-${currentScanType}-report.html`;
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-400">
                Trivy Scan (vars/trivyScan.groovy)
              </span>
              <span className="text-[11px] font-mono text-[#7B859C]">--format table</span>
            </div>

            <div>
              <label className={labelCls}>Scan Type</label>
              <select
                value={currentScanType}
                onChange={(e) => {
                  const nextType = e.target.value as 'fs' | 'image';
                  const prevDefault = `trivy-${currentScanType}-report.html`;
                  const nextReport =
                    !c.reportName || c.reportName === prevDefault
                      ? `trivy-${nextType}-report.html`
                      : c.reportName;
                  const nextTarget =
                    !c.target || c.target === '.' || c.target === 'myapp:1.0'
                      ? nextType === 'image'
                        ? 'myapp:1.0'
                        : '.'
                      : c.target;
                  updateStepCfgBatch({
                    scanType: nextType,
                    reportName: nextReport,
                    target: nextTarget,
                  });
                }}
                className={inputCls}
              >
                <option value="fs">fs — Filesystem Scan</option>
                <option value="image">image — Container Image Scan</option>
              </select>
            </div>

            <div>
              <label className={labelCls}>
                Target * ({currentScanType === 'image' ? 'Image Name & Tag' : 'Directory Path'})
              </label>
              <input
                type="text"
                value={c.target ?? (currentScanType === 'image' ? 'myapp:1.0' : '.')}
                onChange={(e) => updateStepCfg('target', e.target.value)}
                placeholder={currentScanType === 'image' ? 'myapp:1.0' : '.'}
                className={monoInputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Report Name</label>
              <input
                type="text"
                value={currentReportName}
                onChange={(e) => updateStepCfg('reportName', e.target.value)}
                placeholder={`trivy-${currentScanType}-report.html`}
                className={monoInputCls}
              />
            </div>
          </div>
        );
      }

      // ========================
      // ARTIFACT MANAGEMENT
      // ========================
      case 'MavenDeployNexus': {
        const goals = c.mavenGoals || ['clean', 'deploy'];
        return (
          <div className="space-y-4">
            <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
              <div className="text-xs font-semibold text-indigo-400">Maven Settings</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Maven Version</label>
                  <select
                    value={c.mavenVersion || '3.9.6'}
                    onChange={(e) => updateStepCfg('mavenVersion', e.target.value)}
                    className={inputCls}
                  >
                    <option value="3.8.8">Maven 3.8.8</option>
                    <option value="3.9.6">Maven 3.9.6</option>
                    <option value="3.9.9">Maven 3.9.9</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>JDK Version</label>
                  <select
                    value={c.jdkVersion || '21'}
                    onChange={(e) => updateStepCfg('jdkVersion', e.target.value)}
                    className={inputCls}
                  >
                    <option value="11">JDK 11</option>
                    <option value="17">JDK 17</option>
                    <option value="21">JDK 21</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>pom.xml Path</label>
                  <input
                    type="text"
                    value={c.pomPath || 'pom.xml'}
                    onChange={(e) => updateStepCfg('pomPath', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Working Directory</label>
                  <input
                    type="text"
                    value={c.workingDirectory || '.'}
                    onChange={(e) => updateStepCfg('workingDirectory', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-400">
                  Nexus Repository Configuration
                </span>
                {renderResourceLink('connectors', 'Manage Connectors')}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Nexus Connector</label>
                  <select
                    value={c.connectorRef || 'nexus_releases'}
                    onChange={(e) => updateStepCfg('connectorRef', e.target.value)}
                    className={inputCls}
                  >
                    {state.connectors
                      .filter((cn) => cn.type === 'Nexus')
                      .map((cn) => (
                        <option key={cn.id} value={cn.identifier}>
                          {cn.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Nexus Repository *</label>
                  <input
                    type="text"
                    value={c.nexusRepo || 'maven-releases'}
                    onChange={(e) => updateStepCfg('nexusRepo', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Nexus Repository URL</label>
                <input
                  type="text"
                  value={c.nexusRepoUrl || ''}
                  onChange={(e) => updateStepCfg('nexusRepoUrl', e.target.value)}
                  placeholder="https://nexus.acme-internal.io/repository/maven-releases/"
                  className={monoInputCls}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-[#C8D0E0]">
                    Credentials Reference
                  </label>
                  {renderResourceLink('secrets', 'Manage Secrets')}
                </div>
                <input
                  type="text"
                  value={c.uploadCredentialsRef || ''}
                  onChange={(e) => updateStepCfg('uploadCredentialsRef', e.target.value)}
                  placeholder='<+secrets.getValue("nexus_publish_pwd")>'
                  className={monoInputCls}
                />
              </div>
            </div>

            <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
              <div className="text-xs font-semibold text-indigo-400">Maven Deploy Goals & Options</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Maven Goals (space separated)</label>
                  <input
                    type="text"
                    value={goals.join(' ')}
                    onChange={(e) =>
                      updateStepCfg(
                        'mavenGoals',
                        e.target.value.split(/\s+/).filter(Boolean)
                      )
                    }
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>settings.xml Path</label>
                  <input
                    type="text"
                    value={c.mavenSettingsXml || 'settings.xml'}
                    onChange={(e) => updateStepCfg('mavenSettingsXml', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Maven Profile</label>
                  <input
                    type="text"
                    value={c.mavenProfiles || ''}
                    onChange={(e) => updateStepCfg('mavenProfiles', e.target.value)}
                    placeholder="release"
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Version Override</label>
                  <input
                    type="text"
                    value={c.versionOverride || ''}
                    onChange={(e) => updateStepCfg('versionOverride', e.target.value)}
                    placeholder="1.14.0"
                    className={monoInputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Additional Maven Arguments</label>
                <input
                  type="text"
                  value={c.additionalArgs || ''}
                  onChange={(e) => updateStepCfg('additionalArgs', e.target.value)}
                  placeholder="-B -DskipTests"
                  className={monoInputCls}
                />
              </div>
            </div>
          </div>
        );
      }

      case 'GradlePublishNexus':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-indigo-400">
                Gradle Publish to Nexus
              </span>
              {renderResourceLink('connectors', 'Manage Connectors')}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Nexus Connector</label>
                <select
                  value={c.connectorRef || 'nexus_releases'}
                  onChange={(e) => updateStepCfg('connectorRef', e.target.value)}
                  className={inputCls}
                >
                  {state.connectors
                    .filter((cn) => cn.type === 'Nexus')
                    .map((cn) => (
                      <option key={cn.id} value={cn.identifier}>
                        {cn.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Nexus Repository *</label>
                <input
                  type="text"
                  value={c.nexusRepo || 'maven-releases'}
                  onChange={(e) => updateStepCfg('nexusRepo', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Repository URL</label>
              <input
                type="text"
                value={c.nexusRepoUrl || ''}
                onChange={(e) => updateStepCfg('nexusRepoUrl', e.target.value)}
                className={monoInputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>build.gradle Path</label>
                <input
                  type="text"
                  value={c.buildGradlePath || 'build.gradle'}
                  onChange={(e) => updateStepCfg('buildGradlePath', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Publish Task</label>
                <input
                  type="text"
                  value={c.publishTask || 'publish'}
                  onChange={(e) => updateStepCfg('publishTask', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Version</label>
                <input
                  type="text"
                  value={c.version || '1.0.0'}
                  onChange={(e) => updateStepCfg('version', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-[#C8D0E0]">Credentials Ref</label>
                  {renderResourceLink('secrets', 'Secrets')}
                </div>
                <input
                  type="text"
                  value={c.uploadCredentialsRef || ''}
                  onChange={(e) => updateStepCfg('uploadCredentialsRef', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Additional Arguments</label>
              <input
                type="text"
                value={c.additionalArgs || ''}
                onChange={(e) => updateStepCfg('additionalArgs', e.target.value)}
                className={monoInputCls}
              />
            </div>
          </div>
        );

      case 'UploadGenericArtifact':
      case 'DownloadGenericArtifact':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-indigo-400">
                {s.type === 'UploadGenericArtifact'
                  ? 'Generic Artifact Upload'
                  : 'Download Generic Artifact'}
              </span>
              {renderResourceLink('connectors', 'Manage Connectors')}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Nexus / Artifact Connector</label>
                <select
                  value={c.connectorRef || 'nexus_releases'}
                  onChange={(e) => updateStepCfg('connectorRef', e.target.value)}
                  className={inputCls}
                >
                  {state.connectors
                    .filter((cn) => cn.type === 'Nexus' || cn.type === 'AWS')
                    .map((cn) => (
                      <option key={cn.id} value={cn.identifier}>
                        {cn.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Repository</label>
                <input
                  type="text"
                  value={c.nexusRepo || 'raw-releases'}
                  onChange={(e) => updateStepCfg('nexusRepo', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Repository URL</label>
              <input
                type="text"
                value={c.nexusRepoUrl || ''}
                onChange={(e) => updateStepCfg('nexusRepoUrl', e.target.value)}
                className={monoInputCls}
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={labelCls}>Artifact Name *</label>
                <input
                  type="text"
                  value={c.artifactName || ''}
                  onChange={(e) => updateStepCfg('artifactName', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Version</label>
                <input
                  type="text"
                  value={c.version || '1.0.0'}
                  onChange={(e) => updateStepCfg('version', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Packaging</label>
                <select
                  value={c.packaging || 'ZIP'}
                  onChange={(e) => updateStepCfg('packaging', e.target.value)}
                  className={inputCls}
                >
                  <option value="ZIP">ZIP</option>
                  <option value="TAR">TAR</option>
                  <option value="TGZ">TGZ</option>
                  <option value="BIN">BIN</option>
                  <option value="JAR">JAR</option>
                  <option value="WAR">WAR</option>
                </select>
              </div>
            </div>
            {s.type === 'UploadGenericArtifact' ? (
              <>
                <div>
                  <label className={labelCls}>File Path *</label>
                  <input
                    type="text"
                    value={c.filePath || ''}
                    onChange={(e) => updateStepCfg('filePath', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-[#C8D0E0]">Credentials Ref</label>
                    {renderResourceLink('secrets', 'Secrets')}
                  </div>
                  <input
                    type="text"
                    value={c.uploadCredentialsRef || ''}
                    onChange={(e) => updateStepCfg('uploadCredentialsRef', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              </>
            ) : (
              <div>
                <label className={labelCls}>Download Destination</label>
                <input
                  type="text"
                  value={c.downloadDestination || './artifacts/'}
                  onChange={(e) => updateStepCfg('downloadDestination', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            )}
          </div>
        );

      // ========================
      // CONTAINERIZATION (ONLY TWO STEPS)
      // ========================
      case 'DockerBuildAndTag':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="text-xs font-semibold text-cyan-400">Docker Build & Tag</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Dockerfile Path</label>
                <input
                  type="text"
                  value={c.dockerfilePath || 'Dockerfile'}
                  onChange={(e) => updateStepCfg('dockerfilePath', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Build Context</label>
                <input
                  type="text"
                  value={c.buildContext || '.'}
                  onChange={(e) => updateStepCfg('buildContext', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Image Name *</label>
                <input
                  type="text"
                  value={c.imageName || ''}
                  onChange={(e) => updateStepCfg('imageName', e.target.value)}
                  placeholder="myapp"
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Image Tag *</label>
                <input
                  type="text"
                  value={c.imageTag || ''}
                  onChange={(e) => updateStepCfg('imageTag', e.target.value)}
                  placeholder="1.0"
                  className={monoInputCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Target Stage (Multi-stage)</label>
                <input
                  type="text"
                  value={c.targetStage || ''}
                  onChange={(e) => updateStepCfg('targetStage', e.target.value)}
                  placeholder="runtime"
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Docker Engine / Runtime</label>
                <select
                  value={c.dockerEngineConfig || 'BuildKit'}
                  onChange={(e) => updateStepCfg('dockerEngineConfig', e.target.value)}
                  className={inputCls}
                >
                  <option value="BuildKit">BuildKit (Default)</option>
                  <option value="DockerSocket">Docker Socket Daemon</option>
                  <option value="DockerBuildx">Docker Buildx (Multi-arch)</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Build Cache</label>
                <select
                  value={c.buildCache || 'enabled'}
                  onChange={(e) => updateStepCfg('buildCache', e.target.value)}
                  className={inputCls}
                >
                  <option value="enabled">Layer Cache Enabled</option>
                  <option value="no-cache">Disable Cache (--no-cache)</option>
                  <option value="cache-from">Remote Cache (--cache-from)</option>
                </select>
              </div>
              {c.buildCache === 'cache-from' && (
                <div>
                  <label className={labelCls}>Cache Repository</label>
                  <input
                    type="text"
                    value={c.cacheRepo || ''}
                    onChange={(e) => updateStepCfg('cacheRepo', e.target.value)}
                    placeholder="registry.example.com/myapp:cache"
                    className={monoInputCls}
                  />
                </div>
              )}
            </div>
            <div>
              <label className={labelCls}>Build Arguments (comma separated KEY=VAL)</label>
              <input
                type="text"
                value={c.buildArgs || ''}
                onChange={(e) => updateStepCfg('buildArgs', e.target.value)}
                placeholder="NODE_ENV=production,APP_VERSION=1.0"
                className={monoInputCls}
              />
            </div>
          </div>
        );

      case 'DockerPush':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-cyan-400">Docker Push</span>
              {renderResourceLink('connectors', 'Manage Connectors')}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Container Registry Connector</label>
                <select
                  value={c.registryConnector || 'docker_ghcr'}
                  onChange={(e) => updateStepCfg('registryConnector', e.target.value)}
                  className={inputCls}
                >
                  {state.connectors
                    .filter((cn) => cn.type === 'DockerRegistry' || cn.type === 'AWS')
                    .map((cn) => (
                      <option key={cn.id} value={cn.identifier}>
                        {cn.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Registry URL</label>
                <input
                  type="text"
                  value={c.registryUrl || ''}
                  onChange={(e) => updateStepCfg('registryUrl', e.target.value)}
                  placeholder="registry.example.com"
                  className={monoInputCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Image Name *</label>
                <input
                  type="text"
                  value={c.imageName || ''}
                  onChange={(e) => {
                    const nextImg = e.target.value;
                    if (!c.repository || c.repository === 'myapp' || c.repository === c.imageName) {
                      updateStepCfgBatch({ imageName: nextImg, repository: nextImg });
                    } else {
                      updateStepCfg('imageName', nextImg);
                    }
                  }}
                  placeholder="myapp"
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Image Tag *</label>
                <input
                  type="text"
                  value={c.imageTag || ''}
                  onChange={(e) => updateStepCfg('imageTag', e.target.value)}
                  placeholder="1.0"
                  className={monoInputCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Repository Path</label>
                <input
                  type="text"
                  value={c.repository || ''}
                  onChange={(e) => updateStepCfg('repository', e.target.value)}
                  placeholder="org/myapp"
                  className={monoInputCls}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-[#C8D0E0]">Credentials Ref</label>
                  {renderResourceLink('secrets', 'Secrets')}
                </div>
                <input
                  type="text"
                  value={c.credentialsRef || ''}
                  onChange={(e) => updateStepCfg('credentialsRef', e.target.value)}
                  placeholder='<+secrets.getValue("ghcr_push_token")>'
                  className={monoInputCls}
                />
              </div>
            </div>
          </div>
        );

      // ========================
      // DEPLOYMENT STEPS
      // ========================
      case 'KubernetesDeploy':
      case 'KubernetesApply':
      case 'KubernetesRollback':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-400">
                Kubernetes Rollout Configuration
              </span>
              {renderResourceLink('infrastructure', 'Manage Infrastructure')}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Target Cluster</label>
                <input
                  type="text"
                  value={c.cluster || ''}
                  onChange={(e) => updateStepCfg('cluster', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Namespace</label>
                <input
                  type="text"
                  value={c.namespace || 'default'}
                  onChange={(e) => updateStepCfg('namespace', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            {s.type !== 'KubernetesRollback' && (
              <div>
                <label className={labelCls}>Manifest Path</label>
                <input
                  type="text"
                  value={c.manifestPath || ''}
                  onChange={(e) => updateStepCfg('manifestPath', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            )}
            {s.type !== 'KubernetesApply' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Deployment Name</label>
                  <input
                    type="text"
                    value={c.deploymentName || ''}
                    onChange={(e) => updateStepCfg('deploymentName', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
                {s.type === 'KubernetesRollback' ? (
                  <div>
                    <label className={labelCls}>Rollback Revision (0 = previous)</label>
                    <input
                      type="text"
                      value={c.rollbackRevision || '0'}
                      onChange={(e) => updateStepCfg('rollbackRevision', e.target.value)}
                      className={monoInputCls}
                    />
                  </div>
                ) : (
                  <div>
                    <label className={labelCls}>Replicas</label>
                    <input
                      type="number"
                      min={1}
                      value={c.replicas ?? 2}
                      onChange={(e) => updateStepCfg('replicas', Number(e.target.value))}
                      className={monoInputCls}
                    />
                  </div>
                )}
              </div>
            )}
            {s.type === 'KubernetesDeploy' && (
              <div>
                <label className={labelCls}>Container Image</label>
                <input
                  type="text"
                  value={c.containerImage || ''}
                  onChange={(e) => updateStepCfg('containerImage', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            )}
          </div>
        );

      case 'HelmDeploy':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-400">
                Helm Upgrade / Install
              </span>
              {renderResourceLink('environments', 'Environments')}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Helm Release Name</label>
                <input
                  type="text"
                  value={c.helmRelease || ''}
                  onChange={(e) => updateStepCfg('helmRelease', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Namespace</label>
                <input
                  type="text"
                  value={c.namespace || 'default'}
                  onChange={(e) => updateStepCfg('namespace', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Helm Chart URI / Path *</label>
              <input
                type="text"
                value={c.helmChart || ''}
                onChange={(e) => updateStepCfg('helmChart', e.target.value)}
                className={monoInputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Values File</label>
              <input
                type="text"
                value={c.helmValuesFile || ''}
                onChange={(e) => updateStepCfg('helmValuesFile', e.target.value)}
                className={monoInputCls}
              />
            </div>
          </div>
        );

      case 'ArgoCDSync':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-400">
                Argo CD GitOps Sync
              </span>
              {renderResourceLink('connectors', 'Connectors')}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Argo CD Connector</label>
                <select
                  value={c.connectorRef || 'argocd_prod'}
                  onChange={(e) => updateStepCfg('connectorRef', e.target.value)}
                  className={inputCls}
                >
                  {state.connectors
                    .filter((cn) => cn.type === 'ArgoCD')
                    .map((cn) => (
                      <option key={cn.id} value={cn.identifier}>
                        {cn.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Application Name *</label>
                <input
                  type="text"
                  value={c.argoAppName || ''}
                  onChange={(e) => updateStepCfg('argoAppName', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>GitOps Repository URL</label>
              <input
                type="text"
                value={c.repoUrl || ''}
                onChange={(e) => updateStepCfg('repoUrl', e.target.value)}
                className={monoInputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Target Revision</label>
                <input
                  type="text"
                  value={c.targetRevision || 'main'}
                  onChange={(e) => updateStepCfg('targetRevision', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Sync Strategy</label>
                <select
                  value={c.syncStrategy || 'AutomatedWithPrune'}
                  onChange={(e) => updateStepCfg('syncStrategy', e.target.value)}
                  className={inputCls}
                >
                  <option value="Automated">Automated</option>
                  <option value="AutomatedWithPrune">Automated + Prune</option>
                  <option value="Manual">Manual Sync Trigger</option>
                </select>
              </div>
            </div>
          </div>
        );

      case 'DeploymentVerification':
      case 'HealthCheck':
      case 'HTTPRequest':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="text-xs font-semibold text-[#38C6F4]">HTTP & Verification Settings</div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Method</label>
                <select
                  value={c.httpMethod || 'GET'}
                  onChange={(e) => updateStepCfg('httpMethod', e.target.value)}
                  className={inputCls}
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                  <option value="DELETE">DELETE</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className={labelCls}>Endpoint URL *</label>
                <input
                  type="text"
                  value={c.httpUrl || ''}
                  onChange={(e) => updateStepCfg('httpUrl', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Expected Status Code</label>
                <input
                  type="number"
                  value={c.expectedStatus ?? 200}
                  onChange={(e) => updateStepCfg('expectedStatus', Number(e.target.value))}
                  className={monoInputCls}
                />
              </div>
              {s.type === 'DeploymentVerification' && (
                <div>
                  <label className={labelCls}>Verification Duration</label>
                  <input
                    type="text"
                    value={c.verificationDuration || '5m'}
                    onChange={(e) => updateStepCfg('verificationDuration', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              )}
            </div>
            <div>
              <label className={labelCls}>Headers (JSON)</label>
              <input
                type="text"
                value={c.headers || ''}
                onChange={(e) => updateStepCfg('headers', e.target.value)}
                className={monoInputCls}
              />
            </div>
          </div>
        );

      // ========================
      // INFRASTRUCTURE STEPS
      // ========================
      case 'GitCheckout':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-sky-400">Git Repository Checkout</span>
              {renderResourceLink('connectors', 'Manage Connectors')}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Git Connector</label>
                <select
                  value={c.connectorRef || 'github_enterprise_conn'}
                  onChange={(e) => updateStepCfg('connectorRef', e.target.value)}
                  className={inputCls}
                >
                  {state.connectors
                    .filter((cn) => ['GitHub', 'GitLab', 'Bitbucket'].includes(cn.type))
                    .map((cn) => (
                      <option key={cn.id} value={cn.identifier}>
                        {cn.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Branch</label>
                <input
                  type="text"
                  value={c.branch || 'main'}
                  onChange={(e) => updateStepCfg('branch', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Repository URL</label>
              <input
                type="text"
                value={c.repoUrl || ''}
                onChange={(e) => updateStepCfg('repoUrl', e.target.value)}
                className={monoInputCls}
              />
            </div>
          </div>
        );

      case 'TerraformInit':
      case 'TerraformFormat':
      case 'TerraformValidate':
      case 'TerraformPlan':
      case 'TerraformApply':
      case 'TerraformDestroy': {
        const needsAwsCreds =
          s.type === 'TerraformInit' ||
          s.type === 'TerraformPlan' ||
          s.type === 'TerraformApply' ||
          s.type === 'TerraformDestroy';
        const awsConnectors = state.connectors.filter((cn) => cn.type === 'AWS');
        const showVarFileControls =
          s.type === 'TerraformPlan' ||
          s.type === 'TerraformDestroy' ||
          (s.type === 'TerraformApply' && c.usePlanFile === false);
        const varMode = c.varFileMode || (c.varFile ? 'always' : 'none');

        return (
          <div className="space-y-4">
            <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
              <div className="text-xs font-semibold text-emerald-400">Terraform Configuration</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Terraform Version</label>
                  <input
                    type="text"
                    value={c.terraformVersion || '1.9.5'}
                    onChange={(e) => updateStepCfg('terraformVersion', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Working Directory</label>
                  <input
                    type="text"
                    value={c.workingDirectory || 'terraform/prod'}
                    onChange={(e) => updateStepCfg('workingDirectory', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              </div>
              {s.type === 'TerraformFormat' && (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs text-[#C8D0E0]">
                    <input
                      type="checkbox"
                      checked={c.fmtCheckOnly !== false}
                      onChange={(e) => updateStepCfg('fmtCheckOnly', e.target.checked)}
                    />
                    <span>Check Formatting Only (-check)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-[#C8D0E0]">
                    <input
                      type="checkbox"
                      checked={c.fmtRecursive !== false}
                      onChange={(e) => updateStepCfg('fmtRecursive', e.target.checked)}
                    />
                    <span>Recursive Subdirectories (-recursive)</span>
                  </label>
                </div>
              )}
              {s.type === 'TerraformInit' && (
                <div>
                  <label className={labelCls}>Backend Config File (-backend-config)</label>
                  <input
                    type="text"
                    value={c.backendConfig || ''}
                    onChange={(e) => updateStepCfg('backendConfig', e.target.value)}
                    placeholder="backend-prod.hcl"
                    className={monoInputCls}
                  />
                </div>
              )}
              {s.type === 'TerraformApply' && (
                <label className="flex items-center gap-2 text-xs text-[#C8D0E0]">
                  <input
                    type="checkbox"
                    checked={c.usePlanFile !== false}
                    onChange={(e) => updateStepCfg('usePlanFile', e.target.checked)}
                  />
                  <span>Apply Saved Plan Output File (tfplan)</span>
                </label>
              )}
              {(s.type === 'TerraformPlan' ||
                (s.type === 'TerraformApply' && c.usePlanFile !== false)) && (
                <div>
                  <label className={labelCls}>Plan Output File</label>
                  <input
                    type="text"
                    value={c.planOutFile || 'tfplan'}
                    onChange={(e) => updateStepCfg('planOutFile', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              )}
              {showVarFileControls && (
                <div className="space-y-2.5 pt-1 border-t border-[#1D2333]">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>.tfvars File Handling</label>
                      <select
                        value={varMode}
                        onChange={(e) =>
                          updateStepCfg(
                            'varFileMode',
                            e.target.value as 'none' | 'always' | 'if-available'
                          )
                        }
                        className={inputCls}
                      >
                        <option value="if-available">Use .tfvars if file exists</option>
                        <option value="always">Always pass -var-file</option>
                        <option value="none">Do not use .tfvars</option>
                      </select>
                    </div>
                    {varMode !== 'none' && (
                      <div>
                        <label className={labelCls}>Variables File (-var-file)</label>
                        <input
                          type="text"
                          value={c.varFile ?? ''}
                          onChange={(e) => updateStepCfg('varFile', e.target.value)}
                          placeholder="terraform.tfvars or prod.tfvars"
                          className={monoInputCls}
                        />
                      </div>
                    )}
                  </div>
                  {varMode === 'if-available' && (
                    <p className="text-[11px] text-[#8C96AA]">
                      Checks if the .tfvars file exists in the working directory before passing{' '}
                      <code className="text-[#38C6F4] font-mono">-var-file</code>, so the step succeeds even when no .tfvars file is present.
                    </p>
                  )}
                </div>
              )}
              {(s.type === 'TerraformApply' || s.type === 'TerraformDestroy') && (
                <label className="flex items-center gap-2 text-xs text-[#C8D0E0]">
                  <input
                    type="checkbox"
                    checked={Boolean(c.autoApprove)}
                    onChange={(e) => updateStepCfg('autoApprove', e.target.checked)}
                  />
                  <span>Auto Approve (-auto-approve)</span>
                </label>
              )}
            </div>

            {needsAwsCreds && (
              <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-400">
                    AWS Credentials & Target Region
                  </span>
                  <div className="flex items-center gap-3">
                    {renderResourceLink('connectors', 'Manage Connectors')}
                    {renderResourceLink('secrets', 'Secrets')}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Authentication Method</label>
                    <select
                      value={c.awsAuthMode || 'jenkins_aws_credentials'}
                      onChange={(e) => updateStepCfg('awsAuthMode', e.target.value)}
                      className={inputCls}
                    >
                      <option value="jenkins_aws_credentials">
                        Jenkins AWS Credentials (Access / Secret Key)
                      </option>
                      <option value="iam_instance_role">
                        Jenkins Agent IAM Role / OIDC Profile
                      </option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>AWS Region</label>
                    <input
                      type="text"
                      value={c.awsRegion || 'us-east-1'}
                      onChange={(e) => updateStepCfg('awsRegion', e.target.value)}
                      placeholder="us-east-1"
                      className={monoInputCls}
                    />
                  </div>
                </div>

                {(c.awsAuthMode || 'jenkins_aws_credentials') === 'jenkins_aws_credentials' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>AWS Connector</label>
                      <select
                        value={c.awsConnectorRef || ''}
                        onChange={(e) => {
                          const connId = e.target.value;
                          const found = awsConnectors.find((cn) => cn.identifier === connId);
                          updateStepCfgBatch({
                            awsConnectorRef: connId,
                            ...(found?.config?.region ? { awsRegion: found.config.region } : {}),
                            ...(connId
                              ? {
                                  awsCredentialsId:
                                    found?.config?.jenkinsCredentialsId || connId,
                                }
                              : {}),
                          });
                        }}
                        className={inputCls}
                      >
                        <option value="">Custom Jenkins Credential ID</option>
                        {awsConnectors.map((cn) => (
                          <option key={cn.id} value={cn.identifier}>
                            {cn.name} ({cn.config?.region || 'us-east-1'})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Jenkins AWS Credentials ID *</label>
                      <input
                        type="text"
                        value={c.awsCredentialsId || ''}
                        onChange={(e) => updateStepCfg('awsCredentialsId', e.target.value)}
                        placeholder="aws-prod-credentials"
                        className={monoInputCls}
                      />
                    </div>
                  </div>
                )}
                <p className="text-[11px] text-[#8C96AA]">
                  {(c.awsAuthMode || 'jenkins_aws_credentials') === 'iam_instance_role'
                    ? 'Relies on the Jenkins build agent IAM role or OIDC web identity with AWS_DEFAULT_REGION injected.'
                    : 'Wraps Terraform execution in Jenkins AmazonWebServicesCredentialsBinding (AWS_ACCESS_KEY_ID & AWS_SECRET_ACCESS_KEY).'}
                </p>
              </div>
            )}
          </div>
        );
      }

      case 'CloudFormationValidate':
      case 'CloudFormationLint':
      case 'CloudFormationPackage':
      case 'CloudFormationChangeSet':
      case 'CloudFormationDeploy':
      case 'CloudFormationDelete': {
        const awsConnectors = state.connectors.filter((cn) => cn.type === 'AWS');
        const needsAwsCreds = s.type !== 'CloudFormationLint';
        return (
          <div className="space-y-4">
            <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
              <div className="text-xs font-semibold text-amber-400">
                AWS CloudFormation Configuration
              </div>
              {s.type !== 'CloudFormationDelete' && (
                <div>
                  <label className={labelCls}>Template File Path *</label>
                  <input
                    type="text"
                    value={c.cfnTemplateFile || 'infra/template.yaml'}
                    onChange={(e) => updateStepCfg('cfnTemplateFile', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                {s.type !== 'CloudFormationLint' && (
                  <div>
                    <label className={labelCls}>AWS Region</label>
                    <input
                      type="text"
                      value={c.cfnRegion || c.awsRegion || 'us-east-1'}
                      onChange={(e) =>
                        updateStepCfgBatch({ cfnRegion: e.target.value, awsRegion: e.target.value })
                      }
                      className={monoInputCls}
                    />
                  </div>
                )}
                {(s.type === 'CloudFormationChangeSet' ||
                  s.type === 'CloudFormationDeploy' ||
                  s.type === 'CloudFormationDelete') && (
                  <div>
                    <label className={labelCls}>Stack Name *</label>
                    <input
                      type="text"
                      value={c.cfnStackName || 'acme-infra-prod'}
                      onChange={(e) => updateStepCfg('cfnStackName', e.target.value)}
                      className={monoInputCls}
                    />
                  </div>
                )}
              </div>
              {s.type === 'CloudFormationPackage' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>S3 Artifacts Bucket *</label>
                    <input
                      type="text"
                      value={c.cfnS3Bucket || 'acme-cfn-artifacts'}
                      onChange={(e) => updateStepCfg('cfnS3Bucket', e.target.value)}
                      className={monoInputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Output Template File</label>
                    <input
                      type="text"
                      value={c.cfnOutputTemplateFile || 'packaged-template.yaml'}
                      onChange={(e) => updateStepCfg('cfnOutputTemplateFile', e.target.value)}
                      className={monoInputCls}
                    />
                  </div>
                </div>
              )}
              {(s.type === 'CloudFormationChangeSet' || s.type === 'CloudFormationDeploy') && (
                <>
                  <div>
                    <label className={labelCls}>IAM Capabilities</label>
                    <input
                      type="text"
                      value={c.cfnCapabilities || 'CAPABILITY_IAM CAPABILITY_NAMED_IAM'}
                      onChange={(e) => updateStepCfg('cfnCapabilities', e.target.value)}
                      className={monoInputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Parameter Overrides</label>
                    <input
                      type="text"
                      value={c.cfnParameterOverrides || ''}
                      onChange={(e) => updateStepCfg('cfnParameterOverrides', e.target.value)}
                      placeholder="Environment=prod InstanceType=t3.medium"
                      className={monoInputCls}
                    />
                  </div>
                </>
              )}
            </div>

            {needsAwsCreds && (
              <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-400">
                    AWS Credentials Binding
                  </span>
                  <div className="flex items-center gap-3">
                    {renderResourceLink('connectors', 'Manage Connectors')}
                    {renderResourceLink('secrets', 'Secrets')}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Authentication Method</label>
                    <select
                      value={c.awsAuthMode || 'jenkins_aws_credentials'}
                      onChange={(e) => updateStepCfg('awsAuthMode', e.target.value)}
                      className={inputCls}
                    >
                      <option value="jenkins_aws_credentials">Jenkins AWS Credentials</option>
                      <option value="iam_instance_role">Agent IAM Role / OIDC</option>
                    </select>
                  </div>
                  {(c.awsAuthMode || 'jenkins_aws_credentials') === 'jenkins_aws_credentials' && (
                    <div>
                      <label className={labelCls}>AWS Connector</label>
                      <select
                        value={c.awsConnectorRef || ''}
                        onChange={(e) => {
                          const connId = e.target.value;
                          const found = awsConnectors.find((cn) => cn.identifier === connId);
                          updateStepCfgBatch({
                            awsConnectorRef: connId,
                            ...(found?.config?.region
                              ? { cfnRegion: found.config.region, awsRegion: found.config.region }
                              : {}),
                            ...(connId
                              ? {
                                  awsCredentialsId:
                                    found?.config?.jenkinsCredentialsId || connId,
                                }
                              : {}),
                          });
                        }}
                        className={inputCls}
                      >
                        <option value="">Custom Jenkins Credential ID</option>
                        {awsConnectors.map((cn) => (
                          <option key={cn.id} value={cn.identifier}>
                            {cn.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                {(c.awsAuthMode || 'jenkins_aws_credentials') === 'jenkins_aws_credentials' && (
                  <div>
                    <label className={labelCls}>Jenkins AWS Credentials ID *</label>
                    <input
                      type="text"
                      value={c.awsCredentialsId || ''}
                      onChange={(e) => updateStepCfg('awsCredentialsId', e.target.value)}
                      placeholder="aws-prod-credentials"
                      className={monoInputCls}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        );
      }

      case 'AnsiblePlaybook':
      case 'AnsibleInventory':
      case 'AnsibleValidation':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="text-xs font-semibold text-cyan-400">Ansible Configuration</div>
            {s.type !== 'AnsibleInventory' && (
              <div>
                <label className={labelCls}>Playbook Path *</label>
                <input
                  type="text"
                  value={c.ansiblePlaybookPath || 'playbooks/site.yml'}
                  onChange={(e) => updateStepCfg('ansiblePlaybookPath', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            )}
            <div>
              <label className={labelCls}>Inventory Path</label>
              <input
                type="text"
                value={c.ansibleInventoryPath || 'inventory/prod.ini'}
                onChange={(e) => updateStepCfg('ansibleInventoryPath', e.target.value)}
                className={monoInputCls}
              />
            </div>
            {s.type === 'AnsiblePlaybook' && (
              <>
                <div>
                  <label className={labelCls}>Host Limit (--limit)</label>
                  <input
                    type="text"
                    value={c.ansibleLimit || ''}
                    onChange={(e) => updateStepCfg('ansibleLimit', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-[#C8D0E0]">
                  <input
                    type="checkbox"
                    checked={Boolean(c.ansibleCheckMode)}
                    onChange={(e) => updateStepCfg('ansibleCheckMode', e.target.checked)}
                  />
                  <span>Dry Run Check Mode (--check)</span>
                </label>
              </>
            )}
          </div>
        );

      case 'ClusterConfiguration':
      case 'NamespaceManagement':
      case 'KubernetesResourceDeployment':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-indigo-400">
                Kubernetes Infrastructure
              </span>
              {renderResourceLink('infrastructure', 'Manage Infrastructure')}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Cluster Name</label>
                <input
                  type="text"
                  value={c.cluster || 'eks-us-east-prod-01'}
                  onChange={(e) => updateStepCfg('cluster', e.target.value)}
                  className={monoInputCls}
                />
              </div>
              {s.type !== 'ClusterConfiguration' && (
                <div>
                  <label className={labelCls}>Namespace</label>
                  <input
                    type="text"
                    value={c.namespace || 'platform-core'}
                    onChange={(e) => updateStepCfg('namespace', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              )}
            </div>
            {s.type === 'KubernetesResourceDeployment' && (
              <div>
                <label className={labelCls}>Manifest Path</label>
                <input
                  type="text"
                  value={c.manifestPath || 'infra/k8s/'}
                  onChange={(e) => updateStepCfg('manifestPath', e.target.value)}
                  className={monoInputCls}
                />
              </div>
            )}
          </div>
        );

      case 'IaCSecurityScanning':
      case 'ConfigurationValidation':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="text-xs font-semibold text-amber-400">
              Infrastructure Security & Validation
            </div>
            {s.type === 'IaCSecurityScanning' && (
              <div>
                <label className={labelCls}>IaC Scanner</label>
                <select
                  value={c.iacScanner || 'tfsec'}
                  onChange={(e) => updateStepCfg('iacScanner', e.target.value)}
                  className={inputCls}
                >
                  <option value="tfsec">tfsec (Terraform)</option>
                  <option value="checkov">Checkov (Terraform / CloudFormation)</option>
                  <option value="cfn_nag">cfn_nag (AWS CloudFormation)</option>
                  <option value="trivy-config">Trivy Config</option>
                </select>
              </div>
            )}
            <div>
              <label className={labelCls}>Target Directory</label>
              <input
                type="text"
                value={c.sourceDirectory || '.'}
                onChange={(e) => updateStepCfg('sourceDirectory', e.target.value)}
                className={monoInputCls}
              />
            </div>
          </div>
        );

      // ========================
      // LLM & ML STEPS
      // ========================
      case 'ModelDownload':
      case 'ModelPackaging':
      case 'ModelValidation':
      case 'ContainerImageBuild':
      case 'ModelServingDeployment':
      case 'InferenceTesting':
      case 'DatasetPreparation':
      case 'ModelTraining':
      case 'ModelEvaluation':
      case 'MLModelPackaging':
      case 'ModelRegistry':
      case 'ModelDeployment':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="text-xs font-semibold text-violet-400">
              AI / ML Workload Configuration
            </div>
            {(s.type === 'ModelDownload' ||
              s.type === 'ModelPackaging' ||
              s.type === 'ModelRegistry') && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Model Name</label>
                  <input
                    type="text"
                    value={c.modelName || ''}
                    onChange={(e) => updateStepCfg('modelName', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Model Format</label>
                  <select
                    value={c.modelFormat || 'SafeTensors'}
                    onChange={(e) => updateStepCfg('modelFormat', e.target.value)}
                    className={inputCls}
                  >
                    <option value="SafeTensors">SafeTensors</option>
                    <option value="GGUF">GGUF</option>
                    <option value="ONNX">ONNX</option>
                    <option value="PyTorch">PyTorch</option>
                    <option value="MLflow">MLflow</option>
                  </select>
                </div>
              </div>
            )}
            {s.type === 'ContainerImageBuild' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Image Name</label>
                  <input
                    type="text"
                    value={c.imageName || 'llm-serving-api'}
                    onChange={(e) => updateStepCfg('imageName', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Image Tag</label>
                  <input
                    type="text"
                    value={c.imageTag || '1.0.0'}
                    onChange={(e) => updateStepCfg('imageTag', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              </div>
            )}
            {(s.type === 'ModelServingDeployment' || s.type === 'ModelDeployment') && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Serving Runtime</label>
                  <select
                    value={c.servingRuntime || 'vLLM'}
                    onChange={(e) => updateStepCfg('servingRuntime', e.target.value)}
                    className={inputCls}
                  >
                    <option value="vLLM">vLLM</option>
                    <option value="TGI">Hugging Face TGI</option>
                    <option value="Triton">NVIDIA Triton</option>
                    <option value="KServe">KServe</option>
                    <option value="BentoML">BentoML</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Namespace</label>
                  <input
                    type="text"
                    value={c.namespace || 'llm-prod'}
                    onChange={(e) => updateStepCfg('namespace', e.target.value)}
                    className={monoInputCls}
                  />
                </div>
              </div>
            )}
            <div>
              <label className={labelCls}>Execution Command / Endpoint / URI</label>
              <input
                type="text"
                value={
                  c.command ||
                  c.buildCommand ||
                  c.trainingScript ||
                  c.inferenceEndpoint ||
                  c.datasetUri ||
                  ''
                }
                onChange={(e) => {
                  const field =
                    s.type === 'ModelTraining'
                      ? 'trainingScript'
                      : s.type === 'InferenceTesting'
                      ? 'inferenceEndpoint'
                      : s.type === 'ModelPackaging' || s.type === 'MLModelPackaging'
                      ? 'buildCommand'
                      : 'command';
                  updateStepCfg(field, e.target.value);
                }}
                className={monoInputCls}
              />
            </div>
          </div>
        );

      // ========================
      // APPROVAL STEPS
      // ========================
      case 'ManualApproval':
      case 'EnvironmentApproval':
      case 'DeploymentApproval':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="text-xs font-semibold text-orange-400">Approval Governance Settings</div>
            <div>
              <label className={labelCls}>Approval Name</label>
              <input
                type="text"
                value={c.approvalName || ''}
                onChange={(e) => updateStepCfg('approvalName', e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Approvers (comma separated)</label>
              <input
                type="text"
                value={(c.approvers || []).join(', ')}
                onChange={(e) =>
                  updateStepCfg(
                    'approvers',
                    e.target.value
                      .split(',')
                      .map((v) => v.trim())
                      .filter(Boolean)
                  )
                }
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Minimum Approvals</label>
                <input
                  type="number"
                  min={1}
                  value={c.minApprovals ?? 1}
                  onChange={(e) => updateStepCfg('minApprovals', Number(e.target.value))}
                  className={monoInputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Rejection Strategy</label>
                <select
                  value={c.rejectionStrategy || 'Abort'}
                  onChange={(e) => updateStepCfg('rejectionStrategy', e.target.value)}
                  className={inputCls}
                >
                  <option value="Abort">Abort Pipeline</option>
                  <option value="Rollback">Rollback Changes</option>
                  <option value="Ignore">Ignore & Continue</option>
                </select>
              </div>
            </div>
            <div>
              <label className={labelCls}>Approval Message / Instructions</label>
              <textarea
                rows={3}
                value={c.approvalMessage || ''}
                onChange={(e) => updateStepCfg('approvalMessage', e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        );

      // ========================
      // CUSTOM / UTILITY STEPS
      // ========================
      case 'Wait':
        return (
          <div className="p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <label className={labelCls}>Wait Duration (e.g., 30s, 5m)</label>
            <input
              type="text"
              value={c.waitDuration || '30s'}
              onChange={(e) => updateStepCfg('waitDuration', e.target.value)}
              className={monoInputCls}
            />
          </div>
        );

      case 'ConditionalExecutionStep':
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="text-xs font-semibold text-[#38C6F4]">Conditional Gate</div>
            <div>
              <label className={labelCls}>JEXL Condition Expression</label>
              <input
                type="text"
                value={c.conditionExpression || '<+pipeline.branch> == "main"'}
                onChange={(e) => updateStepCfg('conditionExpression', e.target.value)}
                className={monoInputCls}
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#C8D0E0]">
              <input
                type="checkbox"
                checked={Boolean(c.failIfConditionFalse)}
                onChange={(e) => updateStepCfg('failIfConditionFalse', e.target.checked)}
              />
              <span>Fail step if condition evaluates to false</span>
            </label>
          </div>
        );

      default:
        return (
          <div className="space-y-3 p-3.5 rounded-lg border border-[#232939] bg-[#0E121B]">
            <div className="text-xs font-semibold text-[#38C6F4]">Command Execution</div>
            <div>
              <label className={labelCls}>Shell</label>
              <select
                value={c.shell || 'bash'}
                onChange={(e) => updateStepCfg('shell', e.target.value)}
                className={inputCls}
              >
                <option value="bash">bash</option>
                <option value="sh">sh</option>
                <option value="pwsh">pwsh</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>
                {s.type === 'ExecuteCommand' || s.type === 'RunCommand' ? 'Command' : 'Command / Script'}
              </label>
              <textarea
                rows={6}
                value={
                  s.type === 'ExecuteCommand' || s.type === 'RunCommand'
                    ? c.command || ''
                    : c.script || c.command || ''
                }
                onChange={(e) =>
                  updateStepCfg(
                    s.type === 'ExecuteCommand' || s.type === 'RunCommand' ? 'command' : 'script',
                    e.target.value
                  )
                }
                placeholder="Enter command to run..."
                className={monoInputCls}
              />
            </div>
          </div>
        );
    }
  };

  return (
    <div className="w-[520px] max-w-full shrink-0 border-l border-[#232939] bg-[#121620] flex flex-col h-full shadow-2xl">
      {/* Drawer Header */}
      <div className="px-5 py-4 border-b border-[#212737] bg-[#151A26] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-[#38C6F4]">
            {mode === 'stage' && draftStage
              ? 'Stage Configuration'
              : `${draftStep?.category} · ${draftStep?.type}`}
          </div>
          <h3 className="text-sm font-semibold text-white truncate mt-0.5">
            {mode === 'stage' ? draftStage?.name : draftStep?.name}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-md text-[#8C96AA] hover:text-white hover:bg-[#1E2434] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Step Mode: ONLY Configuration & Environment Variables tabs */}
      {mode === 'step' && (
        <div className="px-5 border-b border-[#1E2332] bg-[#0F131C] flex items-center gap-5">
          {(
            [
              { id: 'config', label: 'Configuration' },
              { id: 'env', label: 'Environment Variables' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === t.id
                  ? 'border-[#00ADE4] text-[#38C6F4]'
                  : 'border-transparent text-[#8C96AA] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSave} className="flex-1 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="px-3 py-2 rounded-md bg-rose-950/40 border border-rose-800/50 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* STAGE MODE: ONLY Stage Name and Tags */}
          {mode === 'stage' && draftStage && (
            <div className="space-y-5">
              <div>
                <label className={labelCls}>
                  Stage Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={draftStage.name}
                  onChange={(e) => setDraftStage({ ...draftStage, name: e.target.value })}
                  placeholder="Enter stage name"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Tags</label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-[#6B768C] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={stageTagInput}
                      onChange={(e) => setStageTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          addDraftStageTag(stageTagInput);
                        }
                      }}
                      placeholder="Add a tag and press Enter"
                      className="w-full pl-8 pr-3 py-2 rounded-md bg-[#0B0D12] border border-[#283044] focus:border-[#00ADE4] focus:outline-none text-xs text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => addDraftStageTag(stageTagInput)}
                    disabled={!stageTagInput.trim()}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] disabled:opacity-40 text-xs font-medium text-[#D5DAE6] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                {(draftStage.tags || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {(draftStage.tags || []).map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#182032] border border-[#2A354F] text-xs font-mono text-[#38C6F4]"
                      >
                        <span>{tag}</span>
                        <button
                          type="button"
                          onClick={() => removeDraftStageTag(tag)}
                          className="text-[#7B859C] hover:text-rose-400 cursor-pointer"
                          aria-label={`Remove ${tag}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP MODE: ONLY Configuration & Environment Variables */}
          {mode === 'step' && draftStep && (
            <>
              {activeTab === 'config' && (
                <div className="space-y-4">
                  <div>
                    <label className={labelCls}>
                      Step Name <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={draftStep.name}
                      onChange={(e) => setDraftStep({ ...draftStep, name: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  {renderStepSpecificFields(draftStep)}
                  {renderCommandPreviewBox(draftStep)}
                </div>
              )}

              {activeTab === 'env' &&
                renderKeyValues(draftStep.envVariables, (next) =>
                  setDraftStep({ ...draftStep, envVariables: next })
                )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#212737] bg-[#151A26] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-md border border-[#2B3347] bg-[#181E2B] hover:bg-[#222A3C] text-xs font-medium text-[#D5DAE6] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>
        </div>
      </form>
    </div>
  );
};
