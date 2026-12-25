using System.ComponentModel;
using System.IO;
using System.Text.Json;
using System.Windows;
using Microsoft.Web.WebView2.Core;
using MoonFlow.App.Services;
using MoonFlow.Core.Models;

namespace MoonFlow.App;

public partial class MainWindow : Window
{
    private readonly DesktopController _controller;
    private bool _webReady;
    private bool _allowClose;

    public MainWindow(DesktopController controller)
    {
        InitializeComponent();
        _controller = controller;
        _controller.SnapshotChanged += OnSnapshotChanged;
        Loaded += OnLoaded;
    }

    public void ForceClose()
    {
        _allowClose = true;
        Close();
    }

    protected override void OnClosing(CancelEventArgs e)
    {
        if (!_allowClose)
        {
            e.Cancel = true;
            Hide();
            return;
        }
        _controller.SnapshotChanged -= OnSnapshotChanged;
        base.OnClosing(e);
    }

    private async void OnLoaded(object sender, RoutedEventArgs e)
    {
        await MainWebView.EnsureCoreWebView2Async();
        MainWebView.CoreWebView2.WebMessageReceived += OnWebMessageReceived;
        MainWebView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;

        var uiDir = Path.Combine(AppContext.BaseDirectory, "ui");
        if (Directory.Exists(uiDir))
        {
            MainWebView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                "moonflow.local",
                uiDir,
                CoreWebView2HostResourceAccessKind.Allow);
            MainWebView.CoreWebView2.Navigate("https://moonflow.local/index.html");
        }
        else
        {
            MainWebView.CoreWebView2.NavigateToString(
                "<html><body style='font-family:Segoe UI;padding:32px'><h2>Moonflow UI assets missing</h2><p>Build <code>shared/ui</code> first with <code>npm run build</code>.</p></body></html>");
        }

        _webReady = true;
        PostSnapshot(_controller.GetSnapshot());
    }

    private void OnSnapshotChanged(AppSnapshotDto snapshot)
    {
        if (!_webReady) return;
        Dispatcher.InvokeAsync(() => PostSnapshot(snapshot));
    }

    private void PostSnapshot(AppSnapshotDto snapshot)
    {
        var json = JsonSerializer.Serialize(new { type = "snapshot", payload = snapshot });
        MainWebView.CoreWebView2.PostWebMessageAsJson(json);
    }

    private void PostResponse(string requestId, object? payload)
    {
        var json = JsonSerializer.Serialize(new { type = "response", requestId, payload });
        MainWebView.CoreWebView2.PostWebMessageAsJson(json);
    }

    private async void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        using var doc = JsonDocument.Parse(e.WebMessageAsJson);
        var root = doc.RootElement;
        var requestId = root.TryGetProperty("requestId", out var idEl) ? idEl.GetString() ?? "" : "";
        var action = root.TryGetProperty("action", out var actEl) ? actEl.GetString() ?? "" : "";
        var payload = root.TryGetProperty("payload", out var payEl) ? payEl : default;

        switch (action)
        {
            case "getSnapshot":
                PostResponse(requestId, _controller.GetSnapshot());
                break;

            case "updateSettings":
                if (payload.ValueKind == JsonValueKind.Object && payload.TryGetProperty("patch", out var patch))
                {
                    _controller.UpdateSettings(settings => ApplySettingsPatch(settings, patch));
                }
                PostResponse(requestId, null);
                break;

            case "downloadModel":
                if (TryGetString(payload, "modelId", out var dlId))
                {
                    _ = _controller.DownloadModelAsync(dlId);
                }
                PostResponse(requestId, null);
                break;

            case "deleteModel":
                if (TryGetString(payload, "modelId", out var delId))
                {
                    _controller.DeleteModel(delId);
                }
                PostResponse(requestId, null);
                break;

            case "selectModel":
                if (TryGetString(payload, "modelId", out var selId))
                {
                    _controller.SelectModel(selId);
                }
                PostResponse(requestId, null);
                break;

            case "startDictation":
                _controller.StartDictation();
                PostResponse(requestId, null);
                break;

            case "stopDictation":
                _controller.StopDictation();
                PostResponse(requestId, null);
                break;

            case "copyText":
                if (TryGetString(payload, "text", out var text))
                {
                    System.Windows.Clipboard.SetText(text);
                }
                PostResponse(requestId, null);
                break;

            case "deleteHistoryItem":
                if (TryGetString(payload, "id", out var itemId))
                {
                    _controller.DeleteHistoryItem(itemId);
                }
                PostResponse(requestId, null);
                break;

            case "clearHistory":
                _controller.ClearHistory();
                PostResponse(requestId, null);
                break;

            case "testCleanupWorker":
                TryGetString(payload, "url", out var url);
                TryGetString(payload, "apiKey", out var apiKey);
                var health = await _controller.TestCleanupWorkerAsync(url, apiKey);
                PostResponse(requestId, health);
                break;

            case "openExternal":
                if (TryGetString(payload, "url", out var extUrl))
                {
                    _controller.OpenExternal(extUrl);
                }
                PostResponse(requestId, null);
                break;
        }
    }

    private static bool TryGetString(JsonElement obj, string prop, out string value)
    {
        value = "";
        if (obj.ValueKind == JsonValueKind.Object &&
            obj.TryGetProperty(prop, out var el) &&
            el.ValueKind == JsonValueKind.String)
        {
            value = el.GetString() ?? "";
            return true;
        }
        return false;
    }

    private static void ApplySettingsPatch(AppSettings s, JsonElement patch)
    {
        if (patch.TryGetProperty("selectedModel", out var v) && v.ValueKind == JsonValueKind.String)
            s.SelectedModel = v.GetString() ?? s.SelectedModel;
        if (patch.TryGetProperty("cleanupEnabled", out v) && (v.ValueKind == JsonValueKind.True || v.ValueKind == JsonValueKind.False))
            s.CleanupEnabled = v.GetBoolean();
        if (patch.TryGetProperty("cleanupWorkerUrl", out v) && v.ValueKind == JsonValueKind.String)
            s.CleanupWorkerUrl = v.GetString() ?? "";
        if (patch.TryGetProperty("cleanupApiKey", out v) && v.ValueKind == JsonValueKind.String)
            s.CleanupApiKey = v.GetString() ?? "";
        if (patch.TryGetProperty("cleanupTone", out v) && v.ValueKind == JsonValueKind.String)
            s.CleanupTone = v.GetString() ?? "neutral";
        if (patch.TryGetProperty("triggerMode", out v) && v.ValueKind == JsonValueKind.String)
            s.TriggerMode = v.GetString() ?? "hold";
        if (patch.TryGetProperty("playChime", out v) && (v.ValueKind == JsonValueKind.True || v.ValueKind == JsonValueKind.False))
            s.PlayChime = v.GetBoolean();
        if (patch.TryGetProperty("restoreClipboard", out v) && (v.ValueKind == JsonValueKind.True || v.ValueKind == JsonValueKind.False))
            s.RestoreClipboard = v.GetBoolean();
        if (patch.TryGetProperty("launchAtStartup", out v) && (v.ValueKind == JsonValueKind.True || v.ValueKind == JsonValueKind.False))
            s.LaunchAtStartup = v.GetBoolean();
        if (patch.TryGetProperty("theme", out v) && v.ValueKind == JsonValueKind.String)
            s.Theme = v.GetString() ?? "system";
        if (patch.TryGetProperty("dictionary", out v) && v.ValueKind == JsonValueKind.Array)
        {
            s.Dictionary = v.EnumerateArray()
                .Where(item => item.ValueKind == JsonValueKind.String)
                .Select(item => item.GetString() ?? "")
                .Where(item => !string.IsNullOrWhiteSpace(item))
                .ToList();
        }
    }
}
