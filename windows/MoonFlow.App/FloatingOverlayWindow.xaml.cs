using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;
using MoonFlow.Core.Models;

namespace MoonFlow.App;

public partial class FloatingOverlayWindow : Window
{
    private const int GWL_EXSTYLE = -20;
    private const int WS_EX_NOACTIVATE = 0x08000000;
    private const int WS_EX_TOOLWINDOW = 0x00000080;

    private bool _webReady;
    private AppSnapshotDto? _pendingSnapshot;

    public FloatingOverlayWindow()
    {
        InitializeComponent();
        SourceInitialized += OnSourceInitialized;
        Loaded += OnLoaded;
    }

    private void OnSourceInitialized(object? sender, EventArgs e)
    {
        var hwnd = new WindowInteropHelper(this).Handle;
        var exStyle = GetWindowLong(hwnd, GWL_EXSTYLE);
        // Never steal focus from the app the user is typing in
        SetWindowLong(hwnd, GWL_EXSTYLE, exStyle | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW);
        PositionBottomCenter();
    }

    private async void OnLoaded(object sender, RoutedEventArgs e)
    {
        await OverlayWebView.EnsureCoreWebView2Async();
        var uiDir = Path.Combine(AppContext.BaseDirectory, "ui");
        if (Directory.Exists(uiDir))
        {
            OverlayWebView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                "moonflow.local",
                uiDir,
                CoreWebView2HostResourceAccessKind.Allow);
            OverlayWebView.CoreWebView2.Navigate("https://moonflow.local/index.html?mode=overlay");
        }
        OverlayWebView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
        OverlayWebView.CoreWebView2.Settings.AreDevToolsEnabled = false;
        _webReady = true;
        if (_pendingSnapshot != null)
        {
            PushSnapshot(_pendingSnapshot);
            _pendingSnapshot = null;
        }
    }

    public void PositionBottomCenter()
    {
        var workArea = SystemParameters.WorkArea;
        Left = workArea.Left + (workArea.Width - Width) / 2;
        Top = workArea.Bottom - Height - 28;
    }

    public void PushSnapshot(AppSnapshotDto snapshot)
    {
        Dispatcher.InvokeAsync(() =>
        {
            if (snapshot.Phase == "idle")
            {
                Hide();
                return;
            }

            if (!IsVisible)
            {
                PositionBottomCenter();
                Show();
            }

            if (!_webReady)
            {
                _pendingSnapshot = snapshot;
                return;
            }

            var message = JsonSerializer.Serialize(new { type = "snapshot", payload = snapshot });
            OverlayWebView.CoreWebView2.PostWebMessageAsJson(message);
        });
    }

    [DllImport("user32.dll")]
    private static extern int GetWindowLong(IntPtr hWnd, int nIndex);

    [DllImport("user32.dll")]
    private static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
}
