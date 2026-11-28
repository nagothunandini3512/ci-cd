import React, { useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { downloadTextFile } from '../utils/formatters';

interface YAMLCodeEditorProps {
  value: string;
  onChange: (val: string) => void;
  onValidate: (val: string) => { valid: boolean; errors: string[] };
  onSave?: (val: string) => boolean;
  onReset?: () => void;
  language?: 'yaml' | 'groovy';
  filename?: string;
  readOnly?: boolean;
  height?: string;
}

export const YAMLCodeEditor: React.FC<YAMLCodeEditorProps> = ({
  value,
  onChange,
  onValidate,
  onSave,
  onReset,
  language = 'yaml',
  filename = 'pipeline.yaml',
  readOnly = false,
  height = 'calc(100vh - 220px)',
}) => {
  const [validationState, setValidationState] = useState<{
    checked: boolean;
    valid: boolean;
    errors: string[];
  }>({ checked: false, valid: true, errors: [] });
  const [copied, setCopied] = useState(false);
  const [activeLang, setActiveLang] = useState<'yaml' | 'groovy'>(language);
  const editorRef = useRef<any>(null);

  const handleValidate = () => {
    const res = onValidate(value);
    setValidationState({ checked: true, valid: res.valid, errors: res.errors });
    return res;
  };

  const handleSave = () => {
    const res = handleValidate();
    if (!res.valid) return;
    if (onSave) onSave(value);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(value);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex flex-col rounded-lg border border-[#232836] bg-[#10131B] overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 py-2.5 border-b border-[#232836] bg-[#141822] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-[#C8D0E0]">{filename}</span>
          <div className="flex items-center rounded-md bg-[#0E1118] border border-[#232836] p-0.5">
            <button
              type="button"
              onClick={() => setActiveLang('yaml')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                activeLang === 'yaml'
                  ? 'bg-[#202738] text-[#38C6F4]'
                  : 'text-[#8C96AA] hover:text-white'
              }`}
            >
              YAML
            </button>
            <button
              type="button"
              onClick={() => setActiveLang('groovy')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                activeLang === 'groovy'
                  ? 'bg-[#202738] text-[#38C6F4]'
                  : 'text-[#8C96AA] hover:text-white'
              }`}
            >
              Groovy
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleValidate}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#2A3144] bg-[#181D29] hover:bg-[#202737] text-xs font-medium text-[#D5DAE6] transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#00ADE4]" />
            <span>Validate</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#2A3144] bg-[#181D29] hover:bg-[#202737] text-xs font-medium text-[#D5DAE6] transition-colors cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <button
            type="button"
            onClick={() => downloadTextFile(filename, value, 'text/yaml')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#2A3144] bg-[#181D29] hover:bg-[#202737] text-xs font-medium text-[#D5DAE6] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>

          {onReset && !readOnly && (
            <button
              type="button"
              onClick={() => {
                onReset();
                setValidationState({ checked: false, valid: true, errors: [] });
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#2A3144] bg-[#181D29] hover:bg-[#202737] text-xs font-medium text-[#D5DAE6] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}

          {onSave && !readOnly && (
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0278D5] hover:bg-[#008CEB] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Apply & Save</span>
            </button>
          )}
        </div>
      </div>

      {/* Validation Result Banner */}
      {validationState.checked && (
        <div
          className={`px-4 py-2 border-b flex items-start gap-2 text-xs ${
            validationState.valid
              ? 'bg-emerald-950/30 border-emerald-800/40 text-emerald-300'
              : 'bg-rose-950/30 border-rose-800/40 text-rose-300'
          }`}
        >
          {validationState.valid ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>YAML schema is valid and synchronized with Visual Pipeline Studio.</span>
            </>
          ) : (
            <>
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                {validationState.errors.map((err, i) => (
                  <div key={i}>{err}</div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Monaco Editor */}
      <div style={{ height }} className="min-h-[420px]">
        <Editor
          height="100%"
          language={activeLang}
          value={value}
          onChange={(val) => {
            onChange(val ?? '');
            if (validationState.checked) {
              setValidationState({ checked: false, valid: true, errors: [] });
            }
          }}
          onMount={(editor, monaco) => {
            editorRef.current = editor;
            monaco.editor.defineTheme('harness-dark', {
              base: 'vs-dark',
              inherit: true,
              rules: [
                { token: 'type', foreground: '38C6F4' },
                { token: 'key', foreground: '7DD3FC' },
                { token: 'string', foreground: 'A7F3D0' },
                { token: 'number', foreground: 'FCD34D' },
              ],
              colors: {
                'editor.background': '#0D1017',
                'editor.lineHighlightBackground': '#161B26',
                'editorLineNumber.foreground': '#4A556E',
                'editorLineNumber.activeForeground': '#9BA5BA',
                'editor.selectionBackground': '#0278D544',
              },
            });
            monaco.editor.setTheme('harness-dark');
          }}
          options={{
            readOnly,
            minimap: { enabled: false },
            fontSize: 13,
            fontFamily: "'JetBrains Mono', monospace",
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            wordWrap: 'on',
            padding: { top: 14, bottom: 14 },
          }}
        />
      </div>
    </div>
  );
};
