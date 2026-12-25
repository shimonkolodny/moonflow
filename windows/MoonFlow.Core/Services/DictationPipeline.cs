using System.Diagnostics;
using MoonFlow.Core.Models;
using MoonFlow.Core.Native;

namespace MoonFlow.Core.Services;

/// <summary>
/// Orchestrates background dictation: record -> on-device Moonshine v2 transcription (NO live typing)
/// -> Cloudflare Worker cleanup (DeepSeek V4.1 Flash 1214, thinking off) -> single final insertion.
/// </summary>
public sealed class DictationPipeline
{
    private readonly IMoonshineEngine _engine;
    private readonly CleanupClient _cleanupClient;
    private readonly SemaphoreSlim _gate = new(1, 1);
    private Stopwatch? _durationWatch;

    public event Action<string, string>? PhaseChanged;

    public bool IsRecording { get; private set; }

    public DictationPipeline(IMoonshineEngine engine, CleanupClient cleanupClient)
    {
        _engine = engine;
        _cleanupClient = cleanupClient;
    }

    public void StartSession(string modelId, string modelDir, uint modelArch)
    {
        if (IsRecording) return;
        if (!_engine.IsLoaded || !string.Equals(_engine.LoadedModelId, modelId, StringComparison.OrdinalIgnoreCase))
        {
            _engine.LoadModel(modelId, modelDir, modelArch);
        }
        _engine.BeginSession();
        _durationWatch = Stopwatch.StartNew();
        IsRecording = true;
        PhaseChanged?.Invoke("listening", "Listening locally…");
    }

    public void PushAudio(float[] samples, int sampleCount, int sampleRate)
    {
        if (!IsRecording || sampleCount <= 0) return;
        _engine.PushAudio(samples, sampleCount, sampleRate);
    }

    public async Task<DictationEntry?> StopAndProcessAsync(
        AppSettings settings,
        Func<string, Task> insertTextAsync,
        string? targetApp = null,
        CancellationToken cancellationToken = default)
    {
        if (!IsRecording) return null;
        await _gate.WaitAsync(cancellationToken);
        try
        {
            IsRecording = false;
            var durationMs = _durationWatch?.ElapsedMilliseconds ?? 0;
            _durationWatch = null;

            PhaseChanged?.Invoke("transcribing", "Finalizing Moonshine v2…");
            var rawText = _engine.EndSessionAndTranscribe().Trim();
            if (string.IsNullOrEmpty(rawText))
            {
                PhaseChanged?.Invoke("idle", "No speech detected");
                return null;
            }

            string finalText = rawText;
            bool wasCleaned = false;
            long cleanupLatencyMs = 0;

            if (settings.CleanupEnabled && !string.IsNullOrWhiteSpace(settings.CleanupWorkerUrl))
            {
                PhaseChanged?.Invoke("cleaning", "Polishing with DeepSeek…");
                var cleanup = await _cleanupClient.CleanupAsync(rawText, settings, targetApp, cancellationToken);
                finalText = cleanup.Text;
                wasCleaned = cleanup.WasCleaned;
                cleanupLatencyMs = cleanup.LatencyMs;
            }

            PhaseChanged?.Invoke("pasting", "Inserting text…");
            await insertTextAsync(finalText);

            var entry = new DictationEntry(
                Id: Guid.NewGuid().ToString("N"),
                Timestamp: DateTimeOffset.UtcNow.ToString("O"),
                RawText: rawText,
                CleanedText: finalText,
                WasCleaned: wasCleaned,
                Model: settings.SelectedModel,
                DurationMs: durationMs,
                CleanupLatencyMs: cleanupLatencyMs,
                TargetApp: targetApp);

            PhaseChanged?.Invoke("idle", "Ready");
            return entry;
        }
        finally
        {
            _gate.Release();
        }
    }
}
