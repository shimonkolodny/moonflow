using System.Text.Json.Serialization;

namespace WhisprGo.Core.Models;

public sealed class AppSettings
{
    [JsonPropertyName("selectedModel")]
    public string SelectedModel { get; set; } = "tiny";

    [JsonPropertyName("cleanupEnabled")]
    public bool CleanupEnabled { get; set; } = true;

    [JsonPropertyName("cleanupWorkerUrl")]
    public string CleanupWorkerUrl { get; set; } = "https://whisprgo-cleanup.shimonkolodny.workers.dev";

    [JsonPropertyName("cleanupApiKey")]
    public string CleanupApiKey { get; set; } = "";

    [JsonPropertyName("cleanupTone")]
    public string CleanupTone { get; set; } = "neutral";

    [JsonPropertyName("triggerMode")]
    public string TriggerMode { get; set; } = "hold";

    [JsonPropertyName("playChime")]
    public bool PlayChime { get; set; } = true;

    [JsonPropertyName("restoreClipboard")]
    public bool RestoreClipboard { get; set; } = true;

    [JsonPropertyName("launchAtStartup")]
    public bool LaunchAtStartup { get; set; } = true;

    [JsonPropertyName("dictionary")]
    public List<string> Dictionary { get; set; } = ["WhisprGo", "Moonshine", "Cloudflare", "WebView2"];

    [JsonPropertyName("theme")]
    public string Theme { get; set; } = "system";

    public AppSettings Clone() => new()
    {
        SelectedModel = SelectedModel,
        CleanupEnabled = CleanupEnabled,
        CleanupWorkerUrl = CleanupWorkerUrl,
        CleanupApiKey = CleanupApiKey,
        CleanupTone = CleanupTone,
        TriggerMode = TriggerMode,
        PlayChime = PlayChime,
        RestoreClipboard = RestoreClipboard,
        LaunchAtStartup = LaunchAtStartup,
        Dictionary = [.. Dictionary],
        Theme = Theme,
    };
}

public sealed record DictationEntry(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("timestamp")] string Timestamp,
    [property: JsonPropertyName("rawText")] string RawText,
    [property: JsonPropertyName("cleanedText")] string CleanedText,
    [property: JsonPropertyName("wasCleaned")] bool WasCleaned,
    [property: JsonPropertyName("model")] string Model,
    [property: JsonPropertyName("durationMs")] long DurationMs,
    [property: JsonPropertyName("cleanupLatencyMs")] long CleanupLatencyMs,
    [property: JsonPropertyName("targetApp")] string? TargetApp = null);

public sealed record ModelStateDto(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("accuracyLabel")] string AccuracyLabel,
    [property: JsonPropertyName("sizeLabel")] string SizeLabel,
    [property: JsonPropertyName("modelName")] string ModelName,
    [property: JsonPropertyName("modelArch")] uint ModelArch,
    [property: JsonPropertyName("downloadBytes")] long DownloadBytes,
    [property: JsonPropertyName("summary")] string Summary,
    [property: JsonPropertyName("recommended")] bool Recommended,
    [property: JsonPropertyName("downloaded")] bool Downloaded,
    [property: JsonPropertyName("downloadProgress")] double DownloadProgress,
    [property: JsonPropertyName("isDownloading")] bool IsDownloading,
    [property: JsonPropertyName("bundled")] bool Bundled = false);

public sealed record AppSnapshotDto(
    [property: JsonPropertyName("platform")] string Platform,
    [property: JsonPropertyName("phase")] string Phase,
    [property: JsonPropertyName("audioLevel")] double AudioLevel,
    [property: JsonPropertyName("statusMessage")] string StatusMessage,
    [property: JsonPropertyName("hotkeyLabel")] string HotkeyLabel,
    [property: JsonPropertyName("accessibilityReady")] bool AccessibilityReady,
    [property: JsonPropertyName("microphoneReady")] bool MicrophoneReady,
    [property: JsonPropertyName("overlayRunning")] bool OverlayRunning,
    [property: JsonPropertyName("settings")] AppSettings Settings,
    [property: JsonPropertyName("models")] IReadOnlyList<ModelStateDto> Models,
    [property: JsonPropertyName("history")] IReadOnlyList<DictationEntry> History);

public sealed record HealthCheckResult(
    [property: JsonPropertyName("ok")] bool Ok,
    [property: JsonPropertyName("model")] string? Model = null,
    [property: JsonPropertyName("reasoningEffort")] string? ReasoningEffort = null,
    [property: JsonPropertyName("latencyMs")] long? LatencyMs = null,
    [property: JsonPropertyName("error")] string? Error = null);
