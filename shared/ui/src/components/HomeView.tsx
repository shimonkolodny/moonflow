import React, { useState } from "react";
import type { AppSnapshot, DictationEntry } from "../types";
import { formatRelativeTime } from "../types";
import { OverlayPill } from "./OverlayPill";
import { CheckIcon, CopyIcon, MicIcon, SparkleIcon } from "./Icons";

interface HomeViewProps {
  snapshot: AppSnapshot;
  onStart: () => void;
  onStop: () => void;
  onCopy: (text: string) => void;
  onOpenSettings: () => void;
  onOpenHistory: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  snapshot,
  onStart,
  onStop,
  onCopy,
  onOpenSettings,
  onOpenHistory,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showRawId, setShowRawId] = useState<string | null>(null);

  const activeModel = snapshot.models.find((m) => m.id === snapshot.settings.selectedModel);
  const isListening = snapshot.phase === "listening";
  const isBusy =
    snapshot.phase === "transcribing" ||
    snapshot.phase === "cleaning" ||
    snapshot.phase === "pasting";
  const recent = snapshot.history.slice(0, 4);
  const workerConfigured = Boolean(snapshot.settings.cleanupWorkerUrl.trim());

  const handleCopy = (entry: DictationEntry) => {
    onCopy(entry.cleanedText);
    setCopiedId(entry.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === entry.id ? null : prev)), 1400);
  };

  const toggleDictation = () => {
    if (isListening) {
      onStop();
    } else if (!isBusy) {
      onStart();
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">Dictation</h1>
          <p className="page-subtitle">
            {snapshot.settings.triggerMode === "hold" ? "Hold" : "Tap"}{" "}
            <kbd className="kbd">{snapshot.hotkeyLabel}</kbd> anywhere to speak, release to insert
            polished text.
          </p>
        </div>
        <button type="button" className="status-chip" onClick={onOpenSettings}>
          <span className="status-dot" />
          <span>
            {activeModel ? `${activeModel.accuracyLabel} (${activeModel.sizeLabel})` : "Select model"}
          </span>
        </button>
      </header>

      <section className="hero-card">
        <div className="hero-row">
          <div className="hero-copy">
            <div className="hero-kicker">Background capture · No live typing</div>
            <p className="hero-desc">
              Moonshine v2 transcribes quietly on-device while you talk, then{" "}
              {snapshot.settings.cleanupEnabled
                ? "DeepSeek V4.1 Flash cleans up filler words before inserting."
                : "the raw transcript is inserted directly."}
            </p>
          </div>
          <button
            type="button"
            className={`mic-btn ${isListening ? "is-listening" : ""}`}
            onClick={toggleDictation}
            disabled={isBusy}
          >
            <MicIcon size={17} />
            <span>
              {isListening
                ? "Stop & Insert"
                : isBusy
                  ? snapshot.phase === "cleaning"
                    ? "Polishing…"
                    : "Finalizing…"
                  : "Test dictation"}
            </span>
          </button>
        </div>

        <div className="hero-footer">
          <OverlayPill
            phase={snapshot.phase}
            audioLevel={snapshot.audioLevel}
            hotkeyLabel={snapshot.hotkeyLabel}
            onClick={toggleDictation}
          />
          <div className="meta-pills">
            <span className="meta-pill">
              <SparkleIcon size={13} />
              {snapshot.settings.cleanupEnabled
                ? workerConfigured
                  ? "Cleanup ready"
                  : "Add Worker URL in Settings"
                : "Cleanup off"}
            </span>
          </div>
        </div>
      </section>

      {snapshot.phase === "error" && snapshot.statusMessage && (
        <div className="notice notice-error" role="alert">
          {snapshot.statusMessage}
        </div>
      )}

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Recent</h2>
          {snapshot.history.length > 0 && (
            <button type="button" className="text-btn" onClick={onOpenHistory}>
              View all
            </button>
          )}
        </div>

        {recent.length === 0 ? (
          <div className="empty-card">
            <p className="empty-title">No dictations yet</p>
            <p className="empty-desc">
              Hold <kbd className="kbd">{snapshot.hotkeyLabel}</kbd> in any text box to get started.
            </p>
          </div>
        ) : (
          <div className="card-list">
            {recent.map((entry) => {
              const showingRaw = showRawId === entry.id;
              return (
                <article key={entry.id} className="dictation-item">
                  <p className="dictation-text">
                    {showingRaw ? entry.rawText : entry.cleanedText}
                  </p>
                  <div className="dictation-meta">
                    <span className="dictation-info">
                      {formatRelativeTime(entry.timestamp)}
                      {entry.targetApp ? ` · ${entry.targetApp}` : ""}
                      {entry.wasCleaned ? " · Cleaned" : " · Raw"}
                    </span>
                    <div className="dictation-actions">
                      {entry.rawText !== entry.cleanedText && (
                        <button
                          type="button"
                          className="ghost-btn"
                          onClick={() => setShowRawId(showingRaw ? null : entry.id)}
                        >
                          {showingRaw ? "Cleaned" : "Raw"}
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => handleCopy(entry)}
                        aria-label="Copy transcript"
                      >
                        {copiedId === entry.id ? <CheckIcon /> : <CopyIcon />}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
