namespace MoonFlow.Core.Native;

public interface IMoonshineEngine : IDisposable
{
    bool IsLoaded { get; }
    string? LoadedModelId { get; }
    void LoadModel(string modelId, string modelDir, uint modelArch);
    void BeginSession();
    void PushAudio(float[] samples, int sampleCount, int sampleRate);
    string EndSessionAndTranscribe();
}
