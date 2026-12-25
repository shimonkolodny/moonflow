using System.Threading;
using System.Windows;
using WhisprGo.App.Native;
using WhisprGo.App.Services;

namespace WhisprGo.App;

public partial class App : System.Windows.Application
{
    private Mutex? _singleInstanceMutex;
    private DesktopController? _controller;
    private MainWindow? _mainWindow;
    private FloatingOverlayWindow? _overlayWindow;
    private TrayIconService? _trayIcon;

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        _singleInstanceMutex = new Mutex(true, "WhisprGo_SingleInstance_Mutex", out var isNew);
        if (!isNew)
        {
            Shutdown();
            return;
        }

        _controller = new DesktopController();
        _mainWindow = new MainWindow(_controller);
        _overlayWindow = new FloatingOverlayWindow();

        _controller.SnapshotChanged += snapshot =>
        {
            _overlayWindow.PushSnapshot(snapshot);
            Dispatcher.InvokeAsync(() => _trayIcon?.UpdateActiveModel(snapshot.Settings.SelectedModel));
        };

        _trayIcon = new TrayIconService(
            onOpen: ShowMainWindow,
            onSelectModel: id => _controller.SelectModel(id),
            onExit: ExitApp);

        _controller.Start();
        ShowMainWindow();
    }

    private void ShowMainWindow()
    {
        if (_mainWindow == null) return;
        _mainWindow.Show();
        if (_mainWindow.WindowState == WindowState.Minimized)
        {
            _mainWindow.WindowState = WindowState.Normal;
        }
        _mainWindow.Activate();
    }

    private void ExitApp()
    {
        _controller?.Dispose();
        _trayIcon?.Dispose();
        _overlayWindow?.Close();
        _mainWindow?.ForceClose();
        _singleInstanceMutex?.ReleaseMutex();
        _singleInstanceMutex?.Dispose();
        Shutdown();
    }
}
