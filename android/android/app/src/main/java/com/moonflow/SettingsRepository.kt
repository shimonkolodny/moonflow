package com.moonflow

import android.content.Context
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import org.json.JSONArray
import org.json.JSONObject

data class MoonshineModelSpec(
    val id: String,
    val accuracyLabel: String,
    val sizeLabel: String,
    val modelName: String,
    val modelArch: Int,
    val downloadBaseUrl: String,
    val downloadBytes: Long,
    val summary: String,
    val recommended: Boolean = false,
)

object MoonshineCatalog {
    val STREAMING_COMPONENTS = listOf(
        "adapter.ort",
        "cross_kv.ort",
        "decoder_kv.ort",
        "encoder.ort",
        "frontend.ort",
        "streaming_config.json",
        "tokenizer.bin",
    )

    val ALL = listOf(
        MoonshineModelSpec(
            id = "tiny",
            accuracyLabel = "Low",
            sizeLabel = "Tiny",
            modelName = "tiny-streaming-en",
            modelArch = 2,
            downloadBaseUrl = "https://download.moonshine.ai/model/tiny-streaming-en/quantized",
            downloadBytes = 51_131_795L,
            summary = "48.8 MB · Instant start, lightest on battery",
        ),
        MoonshineModelSpec(
            id = "small",
            accuracyLabel = "Medium",
            sizeLabel = "Small",
            modelName = "small-streaming-en",
            modelArch = 4,
            downloadBaseUrl = "https://download.moonshine.ai/model/small-streaming-en/quantized",
            downloadBytes = 164_689_974L,
            summary = "157.1 MB · Balanced speed and accuracy",
            recommended = true,
        ),
        MoonshineModelSpec(
            id = "medium",
            accuracyLabel = "High",
            sizeLabel = "Medium",
            modelName = "medium-streaming-en",
            modelArch = 5,
            downloadBaseUrl = "https://download.moonshine.ai/model/medium-streaming-en/quantized",
            downloadBytes = 303_329_727L,
            summary = "289.3 MB · Best accuracy on-device",
        ),
    )

    fun findById(id: String?): MoonshineModelSpec =
        ALL.firstOrNull { it.id.equals(id, ignoreCase = true) } ?: ALL[1]
}

data class MoonflowSettings(
    val selectedModel: String = "small",
    val cleanupEnabled: Boolean = true,
    val cleanupWorkerUrl: String = "https://moonflow-cleanup.shimonkolodny.workers.dev",
    val cleanupApiKey: String = "",
    val cleanupTone: String = "neutral",
    val triggerMode: String = "hold",
    val dictionary: List<String> = listOf("Moonflow", "Moonshine", "Cloudflare"),
    val theme: String = "system",
)

data class DictationHistoryItem(
    val id: String,
    val timestamp: String,
    val rawText: String,
    val cleanedText: String,
    val wasCleaned: Boolean,
    val model: String,
    val durationMs: Long,
    val cleanupLatencyMs: Long,
)

class SettingsRepository(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("moonflow_prefs", Context.MODE_PRIVATE)

    fun loadSettings(): MoonflowSettings {
        val raw = prefs.getString("settings_json", null) ?: return MoonflowSettings()
        return try {
            val obj = JSONObject(raw)
            val dict = mutableListOf<String>()
            val dictArr = obj.optJSONArray("dictionary")
            if (dictArr != null) {
                for (i in 0 until dictArr.length()) {
                    val item = dictArr.optString(i).trim()
                    if (item.isNotEmpty()) dict.add(item)
                }
            } else {
                dict.addAll(listOf("Moonflow", "Moonshine", "Cloudflare"))
            }
            MoonflowSettings(
                selectedModel = obj.optString("selectedModel", "small"),
                cleanupEnabled = obj.optBoolean("cleanupEnabled", true),
                cleanupWorkerUrl = obj.optString("cleanupWorkerUrl", "https://moonflow-cleanup.shimonkolodny.workers.dev"),
                cleanupApiKey = obj.optString("cleanupApiKey", ""),
                cleanupTone = obj.optString("cleanupTone", "neutral"),
                triggerMode = obj.optString("triggerMode", "hold"),
                dictionary = dict,
                theme = obj.optString("theme", "system"),
            )
        } catch (_: Exception) {
            MoonflowSettings()
        }
    }

    fun mergeSettingsPatch(patchJson: String): MoonflowSettings {
        val current = loadSettings()
        val patch = JSONObject(patchJson)
        val mergedDict = if (patch.has("dictionary")) {
            val arr = patch.optJSONArray("dictionary") ?: JSONArray()
            List(arr.length()) { arr.optString(it).trim() }.filter { it.isNotEmpty() }
        } else {
            current.dictionary
        }
        val updated = current.copy(
            selectedModel = patch.optString("selectedModel", current.selectedModel),
            cleanupEnabled = if (patch.has("cleanupEnabled")) patch.optBoolean("cleanupEnabled") else current.cleanupEnabled,
            cleanupWorkerUrl = patch.optString("cleanupWorkerUrl", current.cleanupWorkerUrl),
            cleanupApiKey = patch.optString("cleanupApiKey", current.cleanupApiKey),
            cleanupTone = patch.optString("cleanupTone", current.cleanupTone),
            triggerMode = patch.optString("triggerMode", current.triggerMode),
            dictionary = mergedDict,
            theme = patch.optString("theme", current.theme),
        )
        saveSettings(updated)
        return updated
    }

    fun saveSettings(s: MoonflowSettings) {
        val obj = JSONObject()
            .put("selectedModel", s.selectedModel)
            .put("cleanupEnabled", s.cleanupEnabled)
            .put("cleanupWorkerUrl", s.cleanupWorkerUrl)
            .put("cleanupApiKey", s.cleanupApiKey)
            .put("cleanupTone", s.cleanupTone)
            .put("triggerMode", s.triggerMode)
            .put("dictionary", JSONArray(s.dictionary))
            .put("theme", s.theme)
        prefs.edit().putString("settings_json", obj.toString()).apply()
    }

    fun loadHistory(): MutableList<DictationHistoryItem> {
        val raw = prefs.getString("history_json", null) ?: return mutableListOf()
        return try {
            val arr = JSONArray(raw)
            val list = mutableListOf<DictationHistoryItem>()
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                list.add(
                    DictationHistoryItem(
                        id = o.optString("id"),
                        timestamp = o.optString("timestamp"),
                        rawText = o.optString("rawText"),
                        cleanedText = o.optString("cleanedText"),
                        wasCleaned = o.optBoolean("wasCleaned"),
                        model = o.optString("model", "small"),
                        durationMs = o.optLong("durationMs", 0L),
                        cleanupLatencyMs = o.optLong("cleanupLatencyMs", 0L),
                    )
                )
            }
            list
        } catch (_: Exception) {
            mutableListOf()
        }
    }

    fun prependHistory(item: DictationHistoryItem) {
        val list = loadHistory()
        list.add(0, item)
        saveHistory(if (list.size > 200) list.take(200) else list)
    }

    fun deleteHistoryItem(id: String) {
        saveHistory(loadHistory().filterNot { it.id == id })
    }

    fun clearHistory() {
        saveHistory(emptyList())
    }

    private fun saveHistory(items: List<DictationHistoryItem>) {
        val arr = JSONArray()
        items.forEach { item ->
            arr.put(
                JSONObject()
                    .put("id", item.id)
                    .put("timestamp", item.timestamp)
                    .put("rawText", item.rawText)
                    .put("cleanedText", item.cleanedText)
                    .put("wasCleaned", item.wasCleaned)
                    .put("model", item.model)
                    .put("durationMs", item.durationMs)
                    .put("cleanupLatencyMs", item.cleanupLatencyMs)
            )
        }
        prefs.edit().putString("history_json", arr.toString()).apply()
    }

    fun settingsToWritableMap(s: MoonflowSettings): WritableMap = Arguments.createMap().apply {
        putString("selectedModel", s.selectedModel)
        putBoolean("cleanupEnabled", s.cleanupEnabled)
        putString("cleanupWorkerUrl", s.cleanupWorkerUrl)
        putString("cleanupApiKey", s.cleanupApiKey)
        putString("cleanupTone", s.cleanupTone)
        putString("triggerMode", s.triggerMode)
        putString("theme", s.theme)
        val dictArr = Arguments.createArray()
        s.dictionary.forEach { dictArr.pushString(it) }
        putArray("dictionary", dictArr)
    }

    fun historyToWritableArray(items: List<DictationHistoryItem>): WritableArray = Arguments.createArray().apply {
        items.forEach { item ->
            pushMap(
                Arguments.createMap().apply {
                    putString("id", item.id)
                    putString("timestamp", item.timestamp)
                    putString("rawText", item.rawText)
                    putString("cleanedText", item.cleanedText)
                    putBoolean("wasCleaned", item.wasCleaned)
                    putString("model", item.model)
                    putDouble("durationMs", item.durationMs.toDouble())
                    putDouble("cleanupLatencyMs", item.cleanupLatencyMs.toDouble())
                }
            )
        }
    }
}
