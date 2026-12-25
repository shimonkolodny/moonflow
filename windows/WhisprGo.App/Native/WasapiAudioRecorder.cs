using WhisprGo.Core.Services;
using NAudio.Wave;

namespace WhisprGo.App.Native;

public sealed class WasapiAudioRecorder : IDisposable
{
    private WaveInEvent? _waveIn;
    private readonly Action<float[], int> _onSamples;
    private readonly Action<double> _onLevel;

    public WasapiAudioRecorder(Action<float[], int> onSamples, Action<double> onLevel)
    {
        _onSamples = onSamples;
        _onLevel = onLevel;
    }

    public void Start()
    {
        Stop();
        _waveIn = new WaveInEvent
        {
            WaveFormat = new WaveFormat(AudioResampler.TargetSampleRate, 16, 1),
            BufferMilliseconds = 80,
        };
        _waveIn.DataAvailable += OnDataAvailable;
        _waveIn.StartRecording();
    }

    public void Stop()
    {
        if (_waveIn == null) return;
        try
        {
            _waveIn.DataAvailable -= OnDataAvailable;
            _waveIn.StopRecording();
            _waveIn.Dispose();
        }
        finally
        {
            _waveIn = null;
            _onLevel(0);
        }
    }

    private void OnDataAvailable(object? sender, WaveInEventArgs e)
    {
        var samples = AudioResampler.Pcm16ToMono16k(e.Buffer, e.BytesRecorded, AudioResampler.TargetSampleRate, 1);
        if (samples.Length == 0) return;
        _onSamples(samples, samples.Length);
        _onLevel(AudioResampler.ComputeNormalizedLevel(samples));
    }

    public void Dispose() => Stop();
}
