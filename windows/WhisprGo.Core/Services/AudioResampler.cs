namespace WhisprGo.Core.Services;

public static class AudioResampler
{
    public const int TargetSampleRate = 16000;

    /// <summary>
    /// Converts interleaved PCM16 little-endian bytes to normalized mono float32 samples at 16 kHz.
    /// </summary>
    public static float[] Pcm16ToMono16k(byte[] pcmBytes, int bytesRecorded, int sourceSampleRate, int channels)
    {
        if (bytesRecorded < 2 || channels <= 0) return [];

        var sampleCount = bytesRecorded / 2;
        var frameCount = sampleCount / channels;
        var mono = new float[frameCount];

        for (var i = 0; i < frameCount; i++)
        {
            float sum = 0;
            for (var c = 0; c < channels; c++)
            {
                var idx = (i * channels + c) * 2;
                short sample = BitConverter.ToInt16(pcmBytes, idx);
                sum += sample / 32768f;
            }
            mono[i] = sum / channels;
        }

        if (sourceSampleRate == TargetSampleRate || frameCount == 0)
        {
            return mono;
        }

        var ratio = (double)sourceSampleRate / TargetSampleRate;
        var outLength = Math.Max(1, (int)Math.Round(frameCount / ratio));
        var resampled = new float[outLength];
        for (var i = 0; i < outLength; i++)
        {
            var srcPos = i * ratio;
            var i0 = Math.Min((int)srcPos, frameCount - 1);
            var i1 = Math.Min(i0 + 1, frameCount - 1);
            var frac = (float)(srcPos - i0);
            resampled[i] = mono[i0] + (mono[i1] - mono[i0]) * frac;
        }
        return resampled;
    }

    public static double ComputeNormalizedLevel(ReadOnlySpan<float> samples)
    {
        if (samples.Length == 0) return 0;
        double sumSquares = 0;
        for (var i = 0; i < samples.Length; i++)
        {
            var s = samples[i];
            sumSquares += s * s;
        }
        var rms = Math.Sqrt(sumSquares / samples.Length);
        return Math.Clamp(rms * 5.0, 0.0, 1.0);
    }
}
