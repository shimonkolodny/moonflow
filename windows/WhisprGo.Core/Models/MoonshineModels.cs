namespace WhisprGo.Core.Models;

public sealed record MoonshineModelSpec(
    string Id,
    string AccuracyLabel,
    string SizeLabel,
    string ModelName,
    uint ModelArch,
    string DownloadBaseUrl,
    long DownloadBytes,
    string Summary,
    bool Recommended = false);

public static class MoonshineModels
{
    public static readonly string[] StreamingComponents =
    [
        "adapter.ort",
        "cross_kv.ort",
        "decoder_kv.ort",
        "encoder.ort",
        "frontend.ort",
        "streaming_config.json",
        "tokenizer.bin",
    ];

    public static readonly IReadOnlyList<MoonshineModelSpec> All =
    [
        new(
            Id: "tiny",
            AccuracyLabel: "Low",
            SizeLabel: "Tiny",
            ModelName: "tiny-streaming-en",
            ModelArch: 2,
            DownloadBaseUrl: "https://download.moonshine.ai/model/tiny-streaming-en/quantized",
            DownloadBytes: 51_131_795,
            Summary: "48.8 MB · Instant start, lightest on CPU & battery"),
        new(
            Id: "small",
            AccuracyLabel: "Medium",
            SizeLabel: "Small",
            ModelName: "small-streaming-en",
            ModelArch: 4,
            DownloadBaseUrl: "https://download.moonshine.ai/model/small-streaming-en/quantized",
            DownloadBytes: 164_689_974,
            Summary: "157.1 MB · Great accuracy and fast response",
            Recommended: true),
        new(
            Id: "medium",
            AccuracyLabel: "High",
            SizeLabel: "Medium",
            ModelName: "medium-streaming-en",
            ModelArch: 5,
            DownloadBaseUrl: "https://download.moonshine.ai/model/medium-streaming-en/quantized",
            DownloadBytes: 303_329_727,
            Summary: "289.3 MB · Best accuracy for complex phrasing"),
    ];

    public static MoonshineModelSpec FindById(string? id)
    {
        return All.FirstOrDefault(m => string.Equals(m.Id, id, StringComparison.OrdinalIgnoreCase))
            ?? All[1]; // default: Medium (Small)
    }
}
