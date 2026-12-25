import React, { useState } from "react";
import type {
  AppSettings,
  AppSnapshot,
  CleanupTone,
  HealthCheckResult,
  ModelTierId,
  ThemeMode,
  TriggerMode,
} from "../types";
import { CheckIcon, DownloadIcon, PlusIcon, TrashIcon } from "./Icons";

interface SettingsViewProps {
  snapshot: AppSnapshot;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onDownloadModel: (id: ModelTierId) => void;
  onDeleteModel: (id: ModelTierId) => void;
  onSelectModel: (id: ModelTierId) => void;
  onTestWorker: (url: string, apiKey: string) => Promise<HealthCheckResult>;
}

const TONES: Array<{ id: CleanupTone; label: string }> = [
  { id: "neutral", label: "Neutral" },
  { id: "casual", label: "Casual" },
  { id: "formal", label: "Formal" },
  { id: "concise", label: "Concise" },
];

const THEMES: Array<{ id: ThemeMode; label: string }> = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  snapshot,
  onUpdateSettings,
  onDownloadModel,
  onDeleteModel,
  onSelectModel,
  onTestWorker,
}) => {
  const { settings, models } = snapshot;
  const [newWord, setNewWord] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<HealthCheckResult | null>(null);

  const handleAddWord = (e: React.FormEvent) => {
    e.preventDefault();
    const word = newWord.trim();
    if (!word) return;
    if (!settings.dictionary.some((item) => item.toLowerCase() === word.toLowerCase())) {
      onUpdateSettings({ dictionary: [...settings.dictionary, word] });
    }
    setNewWord("");
  };

  const handleRemoveWord = (word: string) => {
    onUpdateSettings({ dictionary: settings.dictionary.filter((item) => item !== word) });
  };

  const handleTestWorker = async () => {
    setTesting(true);
    setTestResult(null);
    const result = await onTestWorker(settings.cleanupWorkerUrl, settings.cleanupApiKey);
    setTestResult(result);
    setTesting(false);
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Choose your Moonshine v2 accuracy tier and Cloudflare cleanup endpoint.
          </p>
        </div>
      </header>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Speech model</h2>
          <span className="section-meta">On-device · Moonshine v2</span>
        </div>
        <div className="model-grid">
          {models.map((model) => {
            const isActive = settings.selectedModel === model.id;
            return (
              <div
                key={model.id}
                className={`model-card ${isActive ? "is-active" : ""}`}
                onClick={() => model.downloaded && onSelectModel(model.id)}
                role="radio"
                aria-checked={isActive}
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && model.downloaded) {
                    e.preventDefault();
                    onSelectModel(model.id);
                  }
                }}
              >
                <div className="model-card-top">
                  <div>
                    <div className="model-title-row">
                      <span className="model-title">{model.accuracyLabel}</span>
                      <span className="model-size-tag">{model.sizeLabel}</span>
                      {model.bundled && <span className="model-size-tag">Built-in</span>}
                      {model.recommended && <span className="model-rec">Recommended</span>}
                    </div>
                    <p className="model-summary">{model.summary}</p>
                  </div>
                  <div className="model-controls" onClick={(e) => e.stopPropagation()}>
                    {model.isDownloading ? (
                      <span className="progress-label">{Math.round(model.downloadProgress)}%</span>
                    ) : model.downloaded ? (
                      <>
                        {isActive ? (
                          <span className="active-badge">
                            <CheckIcon size={13} /> Active
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="secondary-btn"
                            onClick={() => onSelectModel(model.id)}
                          >
                            Use
                          </button>
                        )}
                        {!model.bundled && (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Delete ${model.sizeLabel} model`}
                            onClick={() => onDeleteModel(model.id)}
                          >
                            <TrashIcon />
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        className="primary-btn"
                        onClick={() => onDownloadModel(model.id)}
                      >
                        <DownloadIcon size={14} />
                        <span>Download</span>
                      </button>
                    )}
                  </div>
                </div>
                {model.isDownloading && (
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${Math.max(3, model.downloadProgress)}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Text cleanup</h2>
          <span className="section-meta">DeepSeek V4.1 Flash · Thinking off</span>
        </div>
        <div className="panel">
          <div className="setting-row">
            <div>
              <div className="setting-label">Clean up dictation</div>
              <div className="setting-desc">
                Remove filler words, fix punctuation, and apply self-corrections before pasting.
              </div>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={settings.cleanupEnabled}
                onChange={(e) => onUpdateSettings({ cleanupEnabled: e.target.checked })}
              />
              <span className="slider" />
            </label>
          </div>

          <div className="setting-field">
            <label htmlFor="worker-url" className="field-label">
              Cloudflare Worker URL
            </label>
            <div className="field-inline">
              <input
                id="worker-url"
                type="url"
                className="input"
                placeholder="https://whisprgo-cleanup.your-subdomain.workers.dev"
                value={settings.cleanupWorkerUrl}
                onChange={(e) => onUpdateSettings({ cleanupWorkerUrl: e.target.value })}
              />
              <button
                type="button"
                className="secondary-btn"
                onClick={handleTestWorker}
                disabled={testing}
              >
                {testing ? "Testing…" : "Test"}
              </button>
            </div>
            {testResult && (
              <p className={`field-hint ${testResult.ok ? "is-ok" : "is-err"}`}>
                {testResult.ok
                  ? `Connected · ${testResult.model ?? "ready"} · thinking ${testResult.reasoningEffort ?? "none"} (${testResult.latencyMs ?? 0} ms)`
                  : `Connection failed: ${testResult.error}`}
              </p>
            )}
          </div>

          <div className="setting-field">
            <label htmlFor="worker-key" className="field-label">
              API Key <span className="optional">(optional)</span>
            </label>
            <input
              id="worker-key"
              type="password"
              className="input"
              placeholder="Bearer token if CLEANUP_API_KEY is set on your Worker"
              value={settings.cleanupApiKey}
              onChange={(e) => onUpdateSettings({ cleanupApiKey: e.target.value })}
            />
          </div>

          <div className="setting-field">
            <div className="field-label">Cleanup style</div>
            <div className="segmented">
              {TONES.map((tone) => (
                <button
                  key={tone.id}
                  type="button"
                  className={`seg-btn ${settings.cleanupTone === tone.id ? "is-active" : ""}`}
                  onClick={() => onUpdateSettings({ cleanupTone: tone.id })}
                >
                  {tone.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Shortcut & behavior</h2>
        </div>
        <div className="panel">
          <div className="setting-row">
            <div>
              <div className="setting-label">Global shortcut</div>
              <div className="setting-desc">Works in any app with a focused text field.</div>
            </div>
            <kbd className="kbd">{snapshot.hotkeyLabel}</kbd>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Activation mode</div>
              <div className="setting-desc">Hold while speaking, or tap once to start and stop.</div>
            </div>
            <div className="segmented segmented-sm">
              {(["hold", "toggle"] as TriggerMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`seg-btn ${settings.triggerMode === mode ? "is-active" : ""}`}
                  onClick={() => onUpdateSettings({ triggerMode: mode })}
                >
                  {mode === "hold" ? "Hold" : "Tap"}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Restore clipboard</div>
              <div className="setting-desc">Keep your copied items intact after inserting text.</div>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={settings.restoreClipboard}
                onChange={(e) => onUpdateSettings({ restoreClipboard: e.target.checked })}
              />
              <span className="slider" />
            </label>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Sound cues</div>
              <div className="setting-desc">Subtle chime on start and finish.</div>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                checked={settings.playChime}
                onChange={(e) => onUpdateSettings({ playChime: e.target.checked })}
              />
              <span className="slider" />
            </label>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Appearance</div>
              <div className="setting-desc">Choose light, dark, or match your system.</div>
            </div>
            <div className="segmented segmented-sm">
              {THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={`seg-btn ${settings.theme === theme.id ? "is-active" : ""}`}
                  onClick={() => onUpdateSettings({ theme: theme.id })}
                >
                  {theme.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Dictionary</h2>
          <span className="section-meta">Names & terms sent as cleanup hints</span>
        </div>
        <div className="panel">
          <form className="field-inline" onSubmit={handleAddWord}>
            <input
              type="text"
              className="input"
              placeholder="Add a word, name, or acronym…"
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
            />
            <button type="submit" className="secondary-btn">
              <PlusIcon size={14} />
              <span>Add</span>
            </button>
          </form>
          {settings.dictionary.length > 0 && (
            <div className="chip-list">
              {settings.dictionary.map((word) => (
                <span key={word} className="word-chip">
                  <span>{word}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${word}`}
                    onClick={() => handleRemoveWord(word)}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
