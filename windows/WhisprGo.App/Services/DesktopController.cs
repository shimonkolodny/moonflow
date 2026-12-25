using System.Diagnostics;
using System.IO;
using System.Media;
using WhisprGo.App.Native;
using WhisprGo.Core.Models;
using WhisprGo.Core.Services;

namespace WhisprGo.App.Services;

public sealed class DesktopController : IDisposable
{
    private readonly SettingsStore _settingsStore;
    private readonly ModelManager _modelManager;
    private readonly CleanupClient _cleanupClient;
    private readonly MoonshineNativeEngine _engine;
    private readonly DictationPipeline _pipeline;
    private readonly WasapiAudioRecorder _recorder;
    private readonly TextInjector _injector;
    private readonly GlobalHotkeyHook _hotkey;

    private AppSettings _settings;
    private List<DictationEntry> _history;
    private string _phase = "idle";
    private string _statusMessage = "Ready";
    private double _audioLevel;
    private string? _targetAppTitle;
    private DateTime _lastLevelEmit = DateTime.MinValue;

    public event Action<AppSnapshotDto>? SnapshotChanged;

    public DesktopController()
    {
        var dataRoot = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "WhisprGo");
        _settingsStore = new SettingsStore(dataRoot);
        _settings = _settingsStore.LoadSettings();
        _history = _settingsStore.LoadHistory();

        var bundledModelsDir = Path.Combine(AppContext.BaseDirectory, "models");
        _modelManager = new ModelManager(Path.Combine(dataRoot, "models"), bundledModelsRootDir: bundledModelsDir);
        _modelManager.StateChanged += EmitSnapshot;

        _cleanupClient = new CleanupClient();
        _engine = new MoonshineNativeEngine();
        _pipeline = new DictationPipeline(_engine, _cleanupClient);
        _pipeline.PhaseChanged += (phase, message) =>
        {
            _phase = phase;
            _statusMessage = message;
            EmitSnapshot();
        };

        _injector = new TextInjector();
        _recorder = new WasapiAudioRecorder(
            onSamples: (samples, count) => _pipeline.PushAudio(samples, count, AudioResampler.TargetSampleRate),
            onLevel: level =>
            {
                _audioLevel = level;
                var now = DateTime.UtcNow;
                if ((now - _lastLevelEmit).TotalMilliseconds >= 65 || level == 0)
                {
                    _lastLevelEmit = now;
                    EmitSnapshot();
                }
            });

        _hotkey = new GlobalHotkeyHook();
        _hotkey.HotkeyPressed += OnHotkeyPressed;
        _hotkey.HotkeyReleased += OnHotkeyReleased;
    }

    public void Start() => _hotkey.Start();

    public AppSnapshotDto GetSnapshot()
    {
        return new AppSnapshotDto(
            Platform: "windows",
            Phase: _phase,
            AudioLevel: _audioLevel,
            StatusMessage: _statusMessage,
            HotkeyLabel: "Ctrl + Win",
            AccessibilityReady: true,
            MicrophoneReady: true,
            OverlayRunning: true,
            Settings: _settings.Clone(),
            Models: _modelManager.GetStates(),
            History: [.. _history]);
    }

    public void UpdateSettings(Action<AppSettings> mutate)
    {
        mutate(_settings);
        _settingsStore.SaveSettings(_settings);
        EmitSnapshot();
    }

    public void SelectModel(string modelId)
    {
        var spec = MoonshineModels.FindById(modelId);
        _settings.SelectedModel = spec.Id;
        _settingsStore.SaveSettings(_settings);
        EmitSnapshot();
    }

    public Task DownloadModelAsync(string modelId) => Task.Run(async () =>
    {
        try
        {
            await _modelManager.DownloadAsync(modelId);
            SelectModel(modelId);
        }
        catch (Exception ex)
        {
            _phase = "error";
            _statusMessage = $"Model download failed: {ex.Message}";
            EmitSnapshot();
        }
    });

    public void DeleteModel(string modelId)
    {
        _modelManager.Delete(modelId);
        EmitSnapshot();
    }

    public void DeleteHistoryItem(string id)
    {
        _history.RemoveAll(h => h.Id == id);
        _settingsStore.SaveHistory(_history);
        EmitSnapshot();
    }

    public void ClearHistory()
    {
        _history.Clear();
        _settingsStore.SaveHistory(_history);
        EmitSnapshot();
    }

    public Task<HealthCheckResult> TestCleanupWorkerAsync(string url, string apiKey)
        => _cleanupClient.CheckHealthAsync(url, apiKey);

    public void OpenExternal(string url)
    {
        if (Uri.TryCreate(url, UriKind.Absolute, out var uri) &&
            (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
        {
            Process.Start(new ProcessStartInfo(uri.ToString()) { UseShellExecute = true });
        }
    }

    public void StartDictation()
    {
        if (_pipeline.IsRecording) return;

        var spec = MoonshineModels.FindById(_settings.SelectedModel);
        if (!_modelManager.IsDownloaded(spec.Id))
        {
            _phase = "error";
            _statusMessage = $"Download the {spec.AccuracyLabel} ({spec.SizeLabel}) model in Settings first.";
            EmitSnapshot();
            return;
        }

        try
        {
            _targetAppTitle = TextInjector.GetActiveWindowTitle();
            if (_settings.PlayChime) SystemSounds.Asterisk.Play();
            _pipeline.StartSession(spec.Id, _modelManager.GetModelDirectory(spec.Id), spec.ModelArch);
            _recorder.Start();
        }
        catch (Exception ex)
        {
            _recorder.Stop();
            _phase = "error";
            _statusMessage = ex.Message;
            EmitSnapshot();
        }
    }

    public void StopDictation()
    {
        if (!_pipeline.IsRecording) return;
        _recorder.Stop();
        var targetApp = _targetAppTitle;
        _targetAppTitle = null;

        _ = Task.Run(async () =>
        {
            try
            {
                var entry = await _pipeline.StopAndProcessAsync(
                    _settings.Clone(),
                    text => _injector.InsertTextAsync(text, _settings.RestoreClipboard),
                    targetApp: targetApp);

                if (entry != null)
                {
                    if (_settings.PlayChime) SystemSounds.Exclamation.Play();
                    _history.Insert(0, entry);
                    if (_history.Count > 200) _history.RemoveAt(_history.Count - 1);
                    _settingsStore.SaveHistory(_history);
                    EmitSnapshot();
                }
            }
            catch (Exception ex)
            {
                _phase = "error";
                _statusMessage = ex.Message;
                EmitSnapshot();
            }
        });
    }

    private void OnHotkeyPressed()
    {
        if (string.Equals(_settings.TriggerMode, "toggle", StringComparison.OrdinalIgnoreCase))
        {
            if (_pipeline.IsRecording) StopDictation();
            else StartDictation();
        }
        else
        {
            StartDictation();
        }
    }

    private void OnHotkeyReleased()
    {
        if (!string.Equals(_settings.TriggerMode, "toggle", StringComparison.OrdinalIgnoreCase))
        {
            StopDictation();
        }
    }

    private void EmitSnapshot() => SnapshotChanged?.Invoke(GetSnapshot());

    public void Dispose()
    {
        _hotkey.Dispose();
        _recorder.Dispose();
        _engine.Dispose();
    }
}
