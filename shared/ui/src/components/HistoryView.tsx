import React, { useMemo, useState } from "react";
import type { DictationEntry } from "../types";
import { formatRelativeTime } from "../types";
import { CheckIcon, CopyIcon, SearchIcon, TrashIcon } from "./Icons";

interface HistoryViewProps {
  history: DictationEntry[];
  onCopy: (text: string) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  onCopy,
  onDelete,
  onClearAll,
}) => {
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (item) =>
        item.cleanedText.toLowerCase().includes(q) ||
        item.rawText.toLowerCase().includes(q) ||
        (item.targetApp?.toLowerCase().includes(q) ?? false),
    );
  }, [history, query]);

  const handleCopy = (item: DictationEntry) => {
    onCopy(item.cleanedText);
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1400);
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">History</h1>
          <p className="page-subtitle">Stored locally on your device.</p>
        </div>
        {history.length > 0 && (
          <button type="button" className="secondary-btn" onClick={onClearAll}>
            Clear all
          </button>
        )}
      </header>

      <div className="search-wrap">
        <SearchIcon size={15} className="search-icon" />
        <input
          type="search"
          className="input search-input"
          placeholder="Search dictations…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="empty-card">
          <p className="empty-title">{history.length === 0 ? "No history yet" : "No matches"}</p>
          <p className="empty-desc">
            {history.length === 0
              ? "Your completed dictations will appear here for quick copying."
              : "Try a different search phrase."}
          </p>
        </div>
      ) : (
        <div className="card-list">
          {filtered.map((item) => (
            <article key={item.id} className="dictation-item">
              <p className="dictation-text">{item.cleanedText}</p>
              {item.rawText !== item.cleanedText && (
                <p className="dictation-raw">Raw: {item.rawText}</p>
              )}
              <div className="dictation-meta">
                <span className="dictation-info">
                  {formatRelativeTime(item.timestamp)} · {item.model}
                  {item.targetApp ? ` · ${item.targetApp}` : ""}
                  {item.cleanupLatencyMs > 0 ? ` · ${item.cleanupLatencyMs} ms cleanup` : ""}
                </span>
                <div className="dictation-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => handleCopy(item)}
                    aria-label="Copy cleaned text"
                  >
                    {copiedId === item.id ? <CheckIcon /> : <CopyIcon />}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => onDelete(item.id)}
                    aria-label="Delete dictation"
                  >
                    <TrashIcon />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
