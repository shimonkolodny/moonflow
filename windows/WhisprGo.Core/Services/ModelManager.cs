using System.Collections.Concurrent;
using WhisprGo.Core.Models;

namespace WhisprGo.Core.Services;

public sealed class ModelManager
{
    private readonly string _modelsRootDir;
    private readonly string? _bundledModelsRootDir;
    private readonly HttpClient _http;
    private readonly ConcurrentDictionary<string, double> _progress = new(StringComparer.OrdinalIgnoreCase);
    private readonly ConcurrentDictionary<string, bool> _downloading = new(StringComparer.OrdinalIgnoreCase);

    public event Action? StateChanged;

    public ModelManager(string modelsRootDir, HttpClient? httpClient = null, string? bundledModelsRootDir = null)
    {
        _modelsRootDir = modelsRootDir;
        _bundledModelsRootDir = bundledModelsRootDir;
        Directory.CreateDirectory(_modelsRootDir);
        _http = httpClient ?? new HttpClient { Timeout = TimeSpan.FromMinutes(10) };
    }

    public string GetModelDirectory(string modelId)
    {
        var spec = MoonshineModels.FindById(modelId);
        var userDir = Path.Combine(_modelsRootDir, spec.ModelName);
        if (HasAllComponents(userDir))
        {
            return userDir;
        }
        if (_bundledModelsRootDir != null)
        {
            var bundledDir = Path.Combine(_bundledModelsRootDir, spec.ModelName);
            if (HasAllComponents(bundledDir))
            {
                return bundledDir;
            }
        }
        return userDir;
    }

    public bool IsBundled(string modelId)
    {
        if (_bundledModelsRootDir == null) return false;
        var spec = MoonshineModels.FindById(modelId);
        return HasAllComponents(Path.Combine(_bundledModelsRootDir, spec.ModelName));
    }

    public bool IsDownloaded(string modelId)
    {
        var spec = MoonshineModels.FindById(modelId);
        return HasAllComponents(Path.Combine(_modelsRootDir, spec.ModelName)) || IsBundled(modelId);
    }

    private static bool HasAllComponents(string dir)
    {
        if (!Directory.Exists(dir)) return false;
        return MoonshineModels.StreamingComponents.All(file =>
        {
            var path = Path.Combine(dir, file);
            return File.Exists(path) && new FileInfo(path).Length > 0;
        });
    }

    public IReadOnlyList<ModelStateDto> GetStates()
    {
        return MoonshineModels.All.Select(spec =>
        {
            var bundled = IsBundled(spec.Id);
            var downloaded = IsDownloaded(spec.Id);
            var isDownloading = _downloading.TryGetValue(spec.Id, out var active) && active;
            var pct = downloaded
                ? 100
                : (_progress.TryGetValue(spec.Id, out var p) ? p : 0);
            return new ModelStateDto(
                spec.Id,
                spec.AccuracyLabel,
                spec.SizeLabel,
                spec.ModelName,
                spec.ModelArch,
                spec.DownloadBytes,
                spec.Summary,
                spec.Recommended,
                downloaded,
                pct,
                isDownloading,
                bundled);
        }).ToList();
    }

    public async Task DownloadAsync(string modelId, CancellationToken cancellationToken = default)
    {
        var spec = MoonshineModels.FindById(modelId);
        if (IsDownloaded(spec.Id)) return;
        if (!_downloading.TryAdd(spec.Id, true)) return;

        var targetDir = GetModelDirectory(spec.Id);
        var stagingDir = targetDir + ".downloading";

        try
        {
            if (Directory.Exists(stagingDir)) Directory.Delete(stagingDir, recursive: true);
            Directory.CreateDirectory(stagingDir);
            _progress[spec.Id] = 0;
            StateChanged?.Invoke();

            long downloadedBytes = 0;
            var totalBytes = Math.Max(1, spec.DownloadBytes);

            foreach (var file in MoonshineModels.StreamingComponents)
            {
                cancellationToken.ThrowIfCancellationRequested();
                var url = $"{spec.DownloadBaseUrl}/{file}";
                var dest = Path.Combine(stagingDir, file);

                using var request = new HttpRequestMessage(HttpMethod.Get, url);
                request.Headers.UserAgent.ParseAdd("whisprgo/1.0");
                using var response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
                response.EnsureSuccessStatusCode();

                await using var input = await response.Content.ReadAsStreamAsync(cancellationToken);
                await using var output = File.Create(dest);
                var buffer = new byte[64 * 1024];
                int read;
                while ((read = await input.ReadAsync(buffer, cancellationToken)) > 0)
                {
                    await output.WriteAsync(buffer.AsMemory(0, read), cancellationToken);
                    downloadedBytes += read;
                    var pct = Math.Min(99, downloadedBytes * 100.0 / totalBytes);
                    if (!_progress.TryGetValue(spec.Id, out var prev) || pct - prev >= 1.0)
                    {
                        _progress[spec.Id] = pct;
                        StateChanged?.Invoke();
                    }
                }
            }

            if (Directory.Exists(targetDir)) Directory.Delete(targetDir, recursive: true);
            Directory.Move(stagingDir, targetDir);
            _progress[spec.Id] = 100;
        }
        catch
        {
            if (Directory.Exists(stagingDir))
            {
                try { Directory.Delete(stagingDir, recursive: true); } catch { }
            }
            _progress[spec.Id] = 0;
            throw;
        }
        finally
        {
            _downloading.TryRemove(spec.Id, out _);
            StateChanged?.Invoke();
        }
    }

    public void Delete(string modelId)
    {
        var spec = MoonshineModels.FindById(modelId);
        var userDir = Path.Combine(_modelsRootDir, spec.ModelName);
        if (Directory.Exists(userDir))
        {
            Directory.Delete(userDir, recursive: true);
        }
        _progress[modelId] = 0;
        StateChanged?.Invoke();
    }
}
