import React, { useEffect, useMemo, useState } from "react";
import { getBridge } from "./bridge";
import type { AppSnapshot } from "./types";
import { HomeView } from "./components/HomeView";
import { SettingsView } from "./components/SettingsView";
import { HistoryView } from "./components/HistoryView";
import { OverlayPill } from "./components/OverlayPill";
import { ClockIcon, HomeIcon, SlidersIcon } from "./components/Icons";

type Tab = "home" | "history" | "settings";

export const App: React.FC = () => {
  const bridge = useMemo(() => getBridge(), []);
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [tab, setTab] = useState<Tab>("home");

  const isOverlayMode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("mode") === "overlay";
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = bridge.subscribe((next) => {
      if (active) setSnapshot(next);
    });
    bridge.getSnapshot().then((initial) => {
      if (active && initial) setSnapshot(initial);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [bridge]);

  useEffect(() => {
    const theme = snapshot?.settings.theme ?? "system";
    if (theme === "system") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", theme);
    }
  }, [snapshot?.settings.theme]);

  useEffect(() => {
    if (isOverlayMode) {
      document.body.classList.add("overlay-mode");
    } else {
      document.body.classList.remove("overlay-mode");
    }
  }, [isOverlayMode]);

  if (!snapshot) {
    return null;
  }

  if (isOverlayMode) {
    return (
      <div className="overlay-root">
        <OverlayPill
          phase={snapshot.phase}
          audioLevel={snapshot.audioLevel}
          hotkeyLabel={snapshot.hotkeyLabel}
          compact
          onClick={() => {
            if (snapshot.phase === "listening") {
              bridge.stopDictation();
            } else if (snapshot.phase === "idle" || snapshot.phase === "error") {
              bridge.startDictation();
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">Moonflow</span>
        </div>

        <nav className="nav">
          <button
            type="button"
            className={`nav-item ${tab === "home" ? "is-active" : ""}`}
            onClick={() => setTab("home")}
          >
            <HomeIcon size={17} />
            <span>Home</span>
          </button>
          <button
            type="button"
            className={`nav-item ${tab === "history" ? "is-active" : ""}`}
            onClick={() => setTab("history")}
          >
            <ClockIcon size={17} />
            <span>History</span>
          </button>
          <button
            type="button"
            className={`nav-item ${tab === "settings" ? "is-active" : ""}`}
            onClick={() => setTab("settings")}
          >
            <SlidersIcon size={17} />
            <span>Settings</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="hotkey-hint">
            <span className="hotkey-hint-label">Shortcut</span>
            <kbd className="kbd kbd-sm">{snapshot.hotkeyLabel}</kbd>
          </div>
        </div>
      </aside>

      <main className="main">
        {tab === "home" && (
          <HomeView
            snapshot={snapshot}
            onStart={() => bridge.startDictation()}
            onStop={() => bridge.stopDictation()}
            onCopy={(text) => bridge.copyText(text)}
            onOpenSettings={() => setTab("settings")}
            onOpenHistory={() => setTab("history")}
          />
        )}
        {tab === "history" && (
          <HistoryView
            history={snapshot.history}
            onCopy={(text) => bridge.copyText(text)}
            onDelete={(id) => bridge.deleteHistoryItem(id)}
            onClearAll={() => bridge.clearHistory()}
          />
        )}
        {tab === "settings" && (
          <SettingsView
            snapshot={snapshot}
            onUpdateSettings={(patch) => bridge.updateSettings(patch)}
            onDownloadModel={(id) => bridge.downloadModel(id)}
            onDeleteModel={(id) => bridge.deleteModel(id)}
            onSelectModel={(id) => bridge.selectModel(id)}
            onTestWorker={(url, apiKey) => bridge.testCleanupWorker(url, apiKey)}
          />
        )}
      </main>
    </div>
  );
};
