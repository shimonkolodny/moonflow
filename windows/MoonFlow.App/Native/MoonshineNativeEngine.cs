using System.Runtime.InteropServices;
using System.Text;
using MoonFlow.Core.Native;

namespace MoonFlow.App.Native;

public sealed class MoonshineNativeEngine : IMoonshineEngine
{
    private const string DllName = "moonshine_bridge.dll";
    private int _handle = -1;
    private int _streamHandle = -1;
    private bool _disposed;

    public bool IsLoaded => _handle >= 0;
    public string? LoadedModelId { get; private set; }

    public void LoadModel(string modelId, string modelDir, uint modelArch)
    {
        Unload();
        var dirBytes = Encoding.UTF8.GetBytes(modelDir + "\0");
        var handle = mb_load_transcriber(dirBytes, modelArch);
        if (handle < 0)
        {
            var msg = PtrToUtf8(mb_error_to_string(handle)) ?? $"error {handle}";
            throw new InvalidOperationException($"Failed to load Moonshine model '{modelId}': {msg}");
        }
        _handle = handle;
        LoadedModelId = modelId;
    }

    public void BeginSession()
    {
        if (_handle < 0) throw new InvalidOperationException("Moonshine model is not loaded.");
        if (_streamHandle >= 0)
        {
            mb_free_stream(_handle, _streamHandle);
            _streamHandle = -1;
        }
        var stream = mb_create_stream(_handle);
        if (stream < 0)
        {
            throw new InvalidOperationException($"Failed to create Moonshine stream: {stream}");
        }
        _streamHandle = stream;
        var err = mb_start_stream(_handle, _streamHandle);
        if (err != 0)
        {
            throw new InvalidOperationException($"Failed to start Moonshine stream: {err}");
        }
    }

    public void PushAudio(float[] samples, int sampleCount, int sampleRate)
    {
        if (_handle < 0 || _streamHandle < 0 || sampleCount <= 0) return;
        mb_add_audio(_handle, _streamHandle, samples, (ulong)sampleCount, sampleRate);
    }

    public string EndSessionAndTranscribe()
    {
        if (_handle < 0 || _streamHandle < 0) return string.Empty;
        try
        {
            mb_stop_stream(_handle, _streamHandle);
            var buffer = new byte[64 * 1024];
            var err = mb_finalize_stream_text(_handle, _streamHandle, buffer, buffer.Length, out var written);
            if (err != 0)
            {
                return string.Empty;
            }
            var byteCount = Math.Clamp(written, 0, buffer.Length - 1);
            return Encoding.UTF8.GetString(buffer, 0, byteCount).Trim();
        }
        finally
        {
            mb_free_stream(_handle, _streamHandle);
            _streamHandle = -1;
        }
    }

    private void Unload()
    {
        if (_handle >= 0)
        {
            if (_streamHandle >= 0)
            {
                mb_free_stream(_handle, _streamHandle);
                _streamHandle = -1;
            }
            mb_free_transcriber(_handle);
            _handle = -1;
            LoadedModelId = null;
        }
    }

    public void Dispose()
    {
        if (_disposed) return;
        _disposed = true;
        Unload();
    }

    private static string? PtrToUtf8(IntPtr ptr) => ptr == IntPtr.Zero ? null : Marshal.PtrToStringUTF8(ptr);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl)]
    private static extern int mb_load_transcriber(byte[] modelDirUtf8, uint modelArch);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl)]
    private static extern void mb_free_transcriber(int handle);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl)]
    private static extern int mb_create_stream(int handle);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl)]
    private static extern int mb_free_stream(int handle, int streamHandle);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl)]
    private static extern int mb_start_stream(int handle, int streamHandle);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl)]
    private static extern int mb_stop_stream(int handle, int streamHandle);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl)]
    private static extern int mb_add_audio(int handle, int streamHandle, float[] samples, ulong sampleCount, int sampleRate);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl)]
    private static extern int mb_finalize_stream_text(int handle, int streamHandle, byte[] outUtf8, int outCapacity, out int outWritten);

    [DllImport(DllName, CallingConvention = CallingConvention.Cdecl)]
    private static extern IntPtr mb_error_to_string(int errorCode);
}
