using System.Diagnostics;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using MoonFlow.Core.Models;

namespace MoonFlow.Core.Services;

public sealed record CleanupResult(string Text, bool WasCleaned, long LatencyMs, string? Error = null);

public sealed class CleanupClient
{
    private readonly HttpClient _http;

    public CleanupClient(HttpClient? httpClient = null)
    {
        _http = httpClient ?? new HttpClient { Timeout = TimeSpan.FromSeconds(12) };
    }

    public async Task<CleanupResult> CleanupAsync(
        string rawText,
        AppSettings settings,
        string? targetApp = null,
        CancellationToken cancellationToken = default)
    {
        var trimmed = rawText.Trim();
        if (string.IsNullOrEmpty(trimmed) || !settings.CleanupEnabled)
        {
            return new CleanupResult(trimmed, false, 0);
        }

        var baseUrl = settings.CleanupWorkerUrl.Trim().TrimEnd('/');
        if (string.IsNullOrEmpty(baseUrl))
        {
            return new CleanupResult(trimmed, false, 0, "Cleanup Worker URL not configured.");
        }

        var payload = new CleanupPayload(
            trimmed,
            settings.CleanupTone,
            settings.Dictionary.Count > 0 ? settings.Dictionary : null,
            string.IsNullOrWhiteSpace(targetApp) ? null : targetApp);

        var sw = Stopwatch.StartNew();
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, $"{baseUrl}/v1/cleanup");
            request.Content = new StringContent(
                JsonSerializer.Serialize(payload),
                Encoding.UTF8,
                "application/json");
            if (!string.IsNullOrWhiteSpace(settings.CleanupApiKey))
            {
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.CleanupApiKey.Trim());
            }

            using var response = await _http.SendAsync(request, cancellationToken);
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            sw.Stop();

            if (!response.IsSuccessStatusCode)
            {
                return new CleanupResult(trimmed, false, sw.ElapsedMilliseconds, $"HTTP {(int)response.StatusCode}");
            }

            var parsed = JsonSerializer.Deserialize<CleanupApiResponse>(body);
            var cleaned = string.IsNullOrWhiteSpace(parsed?.Cleaned) ? trimmed : parsed.Cleaned.Trim();
            return new CleanupResult(cleaned, true, sw.ElapsedMilliseconds);
        }
        catch (Exception ex)
        {
            sw.Stop();
            return new CleanupResult(trimmed, false, sw.ElapsedMilliseconds, ex.Message);
        }
    }

    public async Task<HealthCheckResult> CheckHealthAsync(
        string workerUrl,
        string? apiKey = null,
        CancellationToken cancellationToken = default)
    {
        var baseUrl = workerUrl.Trim().TrimEnd('/');
        if (string.IsNullOrEmpty(baseUrl))
        {
            return new HealthCheckResult(false, Error: "Enter your Cloudflare Worker URL first.");
        }

        var sw = Stopwatch.StartNew();
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, $"{baseUrl}/v1/health");
            if (!string.IsNullOrWhiteSpace(apiKey))
            {
                request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey.Trim());
            }
            using var response = await _http.SendAsync(request, cancellationToken);
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            sw.Stop();

            if (!response.IsSuccessStatusCode)
            {
                return new HealthCheckResult(false, LatencyMs: sw.ElapsedMilliseconds, Error: $"HTTP {(int)response.StatusCode}");
            }

            var parsed = JsonSerializer.Deserialize<HealthApiResponse>(body);
            return new HealthCheckResult(
                Ok: parsed?.Ok == true,
                Model: parsed?.Model,
                ReasoningEffort: parsed?.ReasoningEffort,
                LatencyMs: sw.ElapsedMilliseconds);
        }
        catch (Exception ex)
        {
            sw.Stop();
            return new HealthCheckResult(false, LatencyMs: sw.ElapsedMilliseconds, Error: ex.Message);
        }
    }

    private sealed record CleanupPayload(
        [property: JsonPropertyName("text")] string Text,
        [property: JsonPropertyName("tone")] string Tone,
        [property: JsonPropertyName("dictionary"), JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyList<string>? Dictionary,
        [property: JsonPropertyName("appContext"), JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? AppContext);

    private sealed record CleanupApiResponse(
        [property: JsonPropertyName("cleaned")] string? Cleaned);

    private sealed record HealthApiResponse(
        [property: JsonPropertyName("ok")] bool Ok,
        [property: JsonPropertyName("model")] string? Model,
        [property: JsonPropertyName("reasoningEffort")] string? ReasoningEffort);
}
