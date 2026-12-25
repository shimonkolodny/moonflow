package com.moonflow

import org.json.JSONArray
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class CleanupApiResult(
    val text: String,
    val wasCleaned: Boolean,
    val latencyMs: Long,
    val error: String? = null,
)

data class HealthApiResult(
    val ok: Boolean,
    val model: String? = null,
    val reasoningEffort: String? = null,
    val latencyMs: Long = 0L,
    val error: String? = null,
)

object CleanupApiClient {
    fun cleanup(rawText: String, settings: MoonflowSettings): CleanupApiResult {
        val trimmed = rawText.trim()
        if (trimmed.isEmpty() || !settings.cleanupEnabled) {
            return CleanupApiResult(trimmed, false, 0L)
        }
        val baseUrl = settings.cleanupWorkerUrl.trim().trimEnd('/')
        if (baseUrl.isEmpty()) {
            return CleanupApiResult(trimmed, false, 0L, "Worker URL not configured")
        }

        val started = System.currentTimeMillis()
        var conn: HttpURLConnection? = null
        return try {
            val payload = JSONObject()
                .put("text", trimmed)
                .put("tone", settings.cleanupTone)
            if (settings.dictionary.isNotEmpty()) {
                payload.put("dictionary", JSONArray(settings.dictionary))
            }

            conn = (URL("$baseUrl/v1/cleanup").openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 8_000
                readTimeout = 12_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                if (settings.cleanupApiKey.isNotBlank()) {
                    setRequestProperty("Authorization", "Bearer ${settings.cleanupApiKey.trim()}")
                }
            }

            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload.toString())
            }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val latency = System.currentTimeMillis() - started

            if (code !in 200..299) {
                CleanupApiResult(trimmed, false, latency, "HTTP $code")
            } else {
                val cleaned = JSONObject(body).optString("cleaned").trim().ifEmpty { trimmed }
                CleanupApiResult(cleaned, true, latency)
            }
        } catch (ex: Exception) {
            CleanupApiResult(trimmed, false, System.currentTimeMillis() - started, ex.message)
        } finally {
            conn?.disconnect()
        }
    }

    fun checkHealth(workerUrl: String, apiKey: String): HealthApiResult {
        val baseUrl = workerUrl.trim().trimEnd('/')
        if (baseUrl.isEmpty()) {
            return HealthApiResult(false, error = "Enter your Cloudflare Worker URL first.")
        }
        val started = System.currentTimeMillis()
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL("$baseUrl/v1/health").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 8_000
                readTimeout = 8_000
                if (apiKey.isNotBlank()) {
                    setRequestProperty("Authorization", "Bearer ${apiKey.trim()}")
                }
            }
            val code = conn.responseCode
            val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val latency = System.currentTimeMillis() - started
            if (code !in 200..299) {
                HealthApiResult(false, latencyMs = latency, error = "HTTP $code")
            } else {
                val obj = JSONObject(body)
                HealthApiResult(
                    ok = obj.optBoolean("ok", false),
                    model = obj.optString("model").ifEmpty { null },
                    reasoningEffort = obj.optString("reasoningEffort").ifEmpty { null },
                    latencyMs = latency,
                )
            }
        } catch (ex: Exception) {
            HealthApiResult(false, latencyMs = System.currentTimeMillis() - started, error = ex.message)
        } finally {
            conn?.disconnect()
        }
    }
}
