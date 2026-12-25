import React from "react";
import type { DictationPhase } from "../types";

interface OverlayPillProps {
  phase: DictationPhase;
  audioLevel: number;
  hotkeyLabel?: string;
  compact?: boolean;
  onClick?: () => void;
}

const BAR_WEIGHTS = [0.42, 0.72, 1.0, 0.85, 0.56];

export const OverlayPill: React.FC<OverlayPillProps> = ({
  phase,
  audioLevel,
  hotkeyLabel = "Ctrl + Win",
  compact = false,
  onClick,
}) => {
  const isListening = phase === "listening";
  const isBusy = phase === "transcribing" || phase === "cleaning" || phase === "pasting";
  const isError = phase === "error";

  const label =
    phase === "listening"
      ? "Listening"
      : phase === "transcribing"
        ? "Transcribing"
        : phase === "cleaning"
          ? "Polishing"
          : phase === "pasting"
            ? "Inserting"
            : phase === "error"
              ? "Error"
              : hotkeyLabel;

  return (
    <button
      type="button"
      className={`pill ${compact ? "pill-compact" : ""} pill-${phase}`}
      onClick={onClick}
      aria-label={`WhisprGo status: ${label}`}
    >
      <span className={`pill-dot ${isListening ? "is-live" : ""} ${isError ? "is-err" : ""}`} />
      {isListening ? (
        <span className="pill-bars" aria-hidden="true">
          {BAR_WEIGHTS.map((weight, i) => {
            const level = Math.max(0.18, Math.min(1, audioLevel * weight + 0.15));
            return (
              <span
                key={i}
                className="pill-bar"
                style={{ transform: `scaleY(${level.toFixed(2)})` }}
              />
            );
          })}
        </span>
      ) : isBusy ? (
        <span className="pill-spinner" aria-hidden="true" />
      ) : null}
      <span className="pill-label">{label}</span>
    </button>
  );
};
