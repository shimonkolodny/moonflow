using System.Diagnostics;
using System.Runtime.InteropServices;

namespace MoonFlow.App.Native;

/// <summary>
/// Global WH_KEYBOARD_LL hook detecting the Ctrl + Windows shortcut (Wispr Flow style).
/// Sends a harmless mask key when suppressing the Start menu popup on Win key release.
/// </summary>
public sealed class GlobalHotkeyHook : IDisposable
{
    private const int WH_KEYBOARD_LL = 13;
    private const int WM_KEYDOWN = 0x0100;
    private const int WM_KEYUP = 0x0101;
    private const int WM_SYSKEYDOWN = 0x0104;
    private const int WM_SYSKEYUP = 0x0105;

    private const uint VK_LCONTROL = 0xA2;
    private const uint VK_RCONTROL = 0xA3;
    private const uint VK_LWIN = 0x5B;
    private const uint VK_RWIN = 0x5C;
    private const uint VK_CONTROL = 0x11;
    private const uint VK_MASK = 0xE8; // Unassigned mask key to cancel Start menu open
    private const uint KEYEVENTF_KEYUP = 0x0002;
    private const uint LLKHF_INJECTED = 0x10;

    private readonly LowLevelKeyboardProc _proc;
    private IntPtr _hookId = IntPtr.Zero;
    private bool _ctrlDown;
    private bool _winDown;
    private bool _chordActive;

    public event Action? HotkeyPressed;
    public event Action? HotkeyReleased;

    public GlobalHotkeyHook()
    {
        _proc = HookCallback;
    }

    public void Start()
    {
        if (_hookId != IntPtr.Zero) return;
        using var curProcess = Process.GetCurrentProcess();
        using var curModule = curProcess.MainModule!;
        _hookId = SetWindowsHookEx(WH_KEYBOARD_LL, _proc, GetModuleHandle(curModule.ModuleName), 0);
    }

    public void Stop()
    {
        if (_hookId != IntPtr.Zero)
        {
            UnhookWindowsHookEx(_hookId);
            _hookId = IntPtr.Zero;
        }
        _ctrlDown = false;
        _winDown = false;
        _chordActive = false;
    }

    private IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0)
        {
            var data = Marshal.PtrToStructure<KBDLLHOOKSTRUCT>(lParam);
            if ((data.flags & LLKHF_INJECTED) == 0)
            {
                var msg = wParam.ToInt32();
                var isDown = msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN;
                var isUp = msg == WM_KEYUP || msg == WM_SYSKEYUP;

                var isCtrl = data.vkCode is VK_LCONTROL or VK_RCONTROL or VK_CONTROL;
                var isWin = data.vkCode is VK_LWIN or VK_RWIN;

                if (isCtrl) _ctrlDown = isDown;
                if (isWin) _winDown = isDown;

                if (!_chordActive && _ctrlDown && _winDown)
                {
                    _chordActive = true;
                    // Mask Win key so Windows does not pop open the Start menu on release
                    SendMaskKey();
                    HotkeyPressed?.Invoke();
                    return (IntPtr)1;
                }

                if (_chordActive && isUp && (isCtrl || isWin))
                {
                    _chordActive = false;
                    SendMaskKey();
                    HotkeyReleased?.Invoke();
                    return (IntPtr)1;
                }
            }
        }
        return CallNextHookEx(_hookId, nCode, wParam, lParam);
    }

    private static void SendMaskKey()
    {
        var inputs = new INPUT[2];
        inputs[0].type = 1; // INPUT_KEYBOARD
        inputs[0].U.ki.wVk = (ushort)VK_MASK;
        inputs[1].type = 1;
        inputs[1].U.ki.wVk = (ushort)VK_MASK;
        inputs[1].U.ki.dwFlags = KEYEVENTF_KEYUP;
        SendInput((uint)inputs.Length, inputs, Marshal.SizeOf<INPUT>());
    }

    public void Dispose() => Stop();

    private delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    private struct KBDLLHOOKSTRUCT
    {
        public uint vkCode;
        public uint scanCode;
        public uint flags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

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

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool UnhookWindowsHookEx(IntPtr hhk);

    [DllImport("user32.dll")]
    private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

    [DllImport("kernel32.dll", CharSet = CharSet.Auto)]
    private static extern IntPtr GetModuleHandle(string? lpModuleName);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);
}
