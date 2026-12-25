using System.Net;
using System.Text;
using System.Text.Json;
using WhisprGo.Core.Models;
using WhisprGo.Core.Native;
using WhisprGo.Core.Services;
using Xunit;

namespace WhisprGo.Core.Tests;

public sealed class PipelineAndServicesTests
{
    private sealed class FakeMoonshineEngine : IMoonshineEngine
    {
        public bool IsLoaded { get; private set; }
        public string? LoadedModelId { get; private set; }
        public int PushedSamples { get; private set; }
        public string TranscriptToReturn { get; set; } = "um meet tuesday sorry wednesday";

        public void LoadModel(string modelId, string modelDir, uint modelArch)
        {
            IsLoaded = true;
            LoadedModelId = modelId;
        }

        public void BeginSession() => PushedSamples = 0;

        public void PushAudio(float[] samples, int sampleCount, int sampleRate) => PushedSamples += sampleCount;

        public string EndSessionAndTranscribe() => TranscriptToReturn;

        public void Dispose() { }
    }

    private sealed class StubHttpHandler(Func<HttpRequestMessage, HttpResponseMessage> handler) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => Task.FromResult(handler(request));
    }

    [Fact]
    public void MoonshineModels_MapsAccuracyTiersAndArchIds()
    {
        Assert.Equal(3, MoonshineModels.All.Count);
        Assert.Equal("Low", MoonshineModels.FindById("tiny").AccuracyLabel);
        Assert.Equal((uint)2, MoonshineModels.FindById("tiny").ModelArch);
        Assert.Equal("Medium", MoonshineModels.FindById("small").AccuracyLabel);
        Assert.Equal((uint)4, MoonshineModels.FindById("small").ModelArch);
        Assert.Equal("High", MoonshineModels.FindById("medium").AccuracyLabel);
        Assert.Equal((uint)5, MoonshineModels.FindById("medium").ModelArch);
        Assert.Equal(7, MoonshineModels.StreamingComponents.Length);
    }

    [Fact]
    public async Task DictationPipeline_TranscribesInBackground_CleansUp_ThenInsertsOnce()
    {
        var engine = new FakeMoonshineEngine();
        string? capturedAuth = null;
        string? capturedBody = null;

        var http = new HttpClient(new StubHttpHandler(req =>
        {
            capturedAuth = req.Headers.Authorization?.ToString();
            capturedBody = req.Content?.ReadAsStringAsync().GetAwaiter().GetResult();
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(
                    JsonSerializer.Serialize(new { cleaned = "Meet Wednesday." }),
                    Encoding.UTF8,
                    "application/json"),
            };
        }));

        var pipeline = new DictationPipeline(engine, new CleanupClient(http));
        var phases = new List<string>();
        pipeline.PhaseChanged += (phase, _) => phases.Add(phase);

        var inserted = new List<string>();
        var settings = new AppSettings
        {
            SelectedModel = "medium",
            CleanupEnabled = true,
            CleanupWorkerUrl = "https://cleanup.example.workers.dev/",
            CleanupApiKey = "tok-123",
            CleanupTone = "concise",
            Dictionary = ["WhisprGo"],
        };

        pipeline.StartSession("medium", "/models/medium", 5);
        pipeline.PushAudio(new float[1600], 1600, 16000);
        Assert.Empty(inserted); // No live typing during dictation!

        var entry = await pipeline.StopAndProcessAsync(settings, text =>
        {
            inserted.Add(text);
            return Task.CompletedTask;
        }, targetApp: "Slack");

        Assert.NotNull(entry);
        Assert.Single(inserted);
        Assert.Equal("Meet Wednesday.", inserted[0]);
        Assert.Equal("Bearer tok-123", capturedAuth);
        Assert.Contains("WhisprGo", capturedBody);
        Assert.Contains("listening", phases);
        Assert.Contains("transcribing", phases);
        Assert.Contains("cleaning", phases);
        Assert.Contains("pasting", phases);
        Assert.Equal("idle", phases[^1]);
        Assert.True(entry!.WasCleaned);
    }

    [Fact]
    public async Task DictationPipeline_FallsBackToRawTranscriptWhenWorkerFails()
    {
        var engine = new FakeMoonshineEngine { TranscriptToReturn = "hello world" };
        var http = new HttpClient(new StubHttpHandler(_ => new HttpResponseMessage(HttpStatusCode.BadGateway)));
        var pipeline = new DictationPipeline(engine, new CleanupClient(http));

        var inserted = "";
        var settings = new AppSettings
        {
            CleanupEnabled = true,
            CleanupWorkerUrl = "https://cleanup.example.workers.dev",
        };

        pipeline.StartSession("small", "/models/small", 4);
        var entry = await pipeline.StopAndProcessAsync(settings, text =>
        {
            inserted = text;
            return Task.CompletedTask;
        });

        Assert.Equal("hello world", inserted);
        Assert.NotNull(entry);
        Assert.False(entry!.WasCleaned);
    }

    [Fact]
    public void AudioResampler_ConvertsStereo48kToMono16kAndMeasuresLevel()
    {
        var sampleRate = 48000;
        var channels = 2;
        var frames = 4800; // 100 ms
        var pcm = new byte[frames * channels * 2];
        for (var i = 0; i < frames; i++)
        {
            short val = 8192;
            BitConverter.TryWriteBytes(pcm.AsSpan((i * channels) * 2, 2), val);
            BitConverter.TryWriteBytes(pcm.AsSpan((i * channels + 1) * 2, 2), val);
        }

        var mono16k = AudioResampler.Pcm16ToMono16k(pcm, pcm.Length, sampleRate, channels);
        Assert.Equal(1600, mono16k.Length);
        Assert.InRange(mono16k[100], 0.24f, 0.26f);
        Assert.True(AudioResampler.ComputeNormalizedLevel(mono16k) > 0.5);
    }

    [Fact]
    public void SettingsStore_PersistsSettingsAndHistoryAtomically()
    {
        var tmpDir = Path.Combine(Path.GetTempPath(), $"whisprgo-test-{Guid.NewGuid():N}");
        try
        {
            var store = new SettingsStore(tmpDir);
            var settings = new AppSettings { SelectedModel = "medium", CleanupTone = "formal" };
            store.SaveSettings(settings);
            var loaded = store.LoadSettings();
            Assert.Equal("medium", loaded.SelectedModel);
            Assert.Equal("formal", loaded.CleanupTone);

            var entry = new DictationEntry("1", "2026-12-25T18:00:00Z", "raw", "Clean.", true, "medium", 1200, 200, "Code");
            store.SaveHistory([entry]);
            var history = store.LoadHistory();
            Assert.Single(history);
            Assert.Equal("Clean.", history[0].CleanedText);
        }
        finally
        {
            if (Directory.Exists(tmpDir)) Directory.Delete(tmpDir, recursive: true);
        }
    }

    [Fact]
    public void ModelManager_DetectsBundledModelAndProtectsFromDelete()
    {
        var userDir = Path.Combine(Path.GetTempPath(), $"whisprgo-user-{Guid.NewGuid():N}");
        var bundledDir = Path.Combine(Path.GetTempPath(), $"whisprgo-bundled-{Guid.NewGuid():N}");
        try
        {
            var tinyBundled = Path.Combine(bundledDir, "tiny-streaming-en");
            Directory.CreateDirectory(tinyBundled);
            foreach (var file in MoonshineModels.StreamingComponents)
            {
                File.WriteAllText(Path.Combine(tinyBundled, file), "stub");
            }

            var manager = new ModelManager(userDir, bundledModelsRootDir: bundledDir);
            Assert.True(manager.IsBundled("tiny"));
            Assert.True(manager.IsDownloaded("tiny"));
            Assert.Equal(tinyBundled, manager.GetModelDirectory("tiny"));
            Assert.False(manager.IsDownloaded("small"));

            // Deleting built-in tiny must leave bundled files untouched
            manager.Delete("tiny");
            Assert.True(manager.IsBundled("tiny"));
            Assert.True(manager.IsDownloaded("tiny"));
        }
        finally
        {
            if (Directory.Exists(userDir)) Directory.Delete(userDir, recursive: true);
            if (Directory.Exists(bundledDir)) Directory.Delete(bundledDir, recursive: true);
        }
    }
}
