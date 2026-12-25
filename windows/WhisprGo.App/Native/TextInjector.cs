using System.Runtime.InteropServices;
using System.Text;
using System.Windows;

namespace WhisprGo.App.Native;

/// <summary>
/// Inserts finished cleaned text into the currently focused Windows app via clipboard + SendInput(Ctrl+V),
/// preserving and restoring the user's previous clipboard contents.
/// </summary>
public sealed class TextInjector
{
    private const ushort VK_CONTROL = 0x11;
    private const ushort VK_V = 0x56;
    private const ushort VK_LWIN = 0x5B;
    private const ushort VK_RWIN = 0x5C;
    private const uint KEYEVENTF_KEYUP = 0x0002;

    public static string? GetActiveWindowTitle()
    {
        var hwnd = GetForegroundWindow();
        if (hwnd == IntPtr.Zero) return null;
        var sb = new StringBuilder(256);
        var len = GetWindowText(hwnd, sb, sb.Capacity);
        return len > 0 ? sb.ToString() : null;
    }

    public async Task InsertTextAsync(string text, bool restoreClipboard)
    {
        if (string.IsNullOrEmpty(text)) return;

        string? previousText = null;
        var hadText = false;

        await System.Windows.Application.Current.Dispatcher.InvokeAsync(() =>
        {
            if (restoreClipboard && System.Windows.Clipboard.ContainsText())
            {
                previousText = System.Windows.Clipboard.GetText();
                hadText = true;
            }
            System.Windows.Clipboard.SetText(text);
        });

        // Give the clipboard & target window a moment to settle after releasing Ctrl+Win
        await Task.Delay(50);
        ReleaseModifiers();
        SendCtrlV();

        if (restoreClipboard)
        {
            await Task.Delay(220);
            await System.Windows.Application.Current.Dispatcher.InvokeAsync(() =>
            {
                try
                {
                    if (hadText && previousText != null)
                    {
                        System.Windows.Clipboard.SetText(previousText);
                    }
                    else
                    {
                        System.Windows.Clipboard.Clear();
                    }
                }
                catch
                {
                    // Ignore transient clipboard lock from other apps
                }
            });
        }
    }

    private static void ReleaseModifiers()
    {
        var inputs = new INPUT[3];
        inputs[0] = KeyInput(VK_LWIN, true);
        inputs[1] = KeyInput(VK_RWIN, true);
        inputs[2] = KeyInput(VK_CONTROL, true);
        SendInput((uint)inputs.Length, inputs, Marshal.SizeOf<INPUT>());
    }

    private static void SendCtrlV()
    {
        var inputs = new INPUT[4];
        inputs[0] = KeyInput(VK_CONTROL, false);
        inputs[1] = KeyInput(VK_V, false);
        inputs[2] = KeyInput(VK_V, true);
        inputs[3] = KeyInput(VK_CONTROL, true);
        SendInput((uint)inputs.Length, inputs, Marshal.SizeOf<INPUT>());
    }

    private static INPUT KeyInput(ushort vk, bool keyUp) => new()
    {
        type = 1,
        U = new InputUnion
        {
            ki = new KEYBDINPUT
            {
                wVk = vk,
                dwFlags = keyUp ? KEYEVENTF_KEYUP : 0,
            },
        },
    };

    [StructLayout(LayoutKind.Sequential)]
    private struct INPUT
    {
        public uint type;
        public InputUnion U;
    }

    [StructLayout(LayoutKind.Explicit)]
    private struct InputUnion
    {
        [FieldOffset(0)]
        public KEYBDINPUT ki;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KEYBDINPUT
    {
        public ushort wVk;
        public ushort wScan;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);
}
