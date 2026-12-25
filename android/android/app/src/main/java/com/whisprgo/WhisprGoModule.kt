package com.whisprgo

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.Executors

class WhisprGoModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val settingsRepo = SettingsRepository(reactContext)
    private val modelDownloader = ModelDownloader(reactContext)
    private val executor = Executors.newCachedThreadPool()

    init {
        activeModule = this
    }

    override fun getName(): String = "WhisprGoModule"

    override fun invalidate() {
        if (activeModule === this) activeModule = null
        executor.shutdownNow()
        super.invalidate()
    }

    @ReactMethod
    fun addListener(eventName: String) {}

    @ReactMethod
    fun removeListeners(count: Int) {}

    @ReactMethod
    fun getSnapshot(promise: Promise) {
        promise.resolve(buildSnapshot())
    }

    @ReactMethod
    fun updateSettings(patchJson: String, promise: Promise) {
        settingsRepo.mergeSettingsPatch(patchJson)
        val snap = buildSnapshot()
        emitStateChanged()
        promise.resolve(snap)
    }

    @ReactMethod
    fun downloadModel(modelId: String, promise: Promise) {
        executor.execute {
            try {
                modelDownloader.download(modelId) { emitStateChanged() }
                val current = settingsRepo.loadSettings()
                settingsRepo.saveSettings(current.copy(selectedModel = MoonshineCatalog.findById(modelId).id))
                emitStateChanged()
                promise.resolve(null)
            } catch (ex: Exception) {
                emitStateChanged()
                promise.reject("DOWNLOAD_FAILED", ex.message, ex)
            }
        }
    }

    @ReactMethod
    fun deleteModel(modelId: String, promise: Promise) {
        modelDownloader.delete(modelId)
        val snap = buildSnapshot()
        emitStateChanged()
        promise.resolve(snap)
    }

    @ReactMethod
    fun selectModel(modelId: String, promise: Promise) {
        val current = settingsRepo.loadSettings()
        settingsRepo.saveSettings(current.copy(selectedModel = MoonshineCatalog.findById(modelId).id))
        val snap = buildSnapshot()
        emitStateChanged()
        promise.resolve(snap)
    }

    @ReactMethod
    fun startOverlay(promise: Promise) {
        if (!Settings.canDrawOverlays(reactContext)) {
            promise.reject("OVERLAY_PERMISSION", "Grant 'Display over other apps' first.")
            return
        }
        val intent = Intent(reactContext, FloatingOverlayService::class.java)
        ContextCompat.startForegroundService(reactContext, intent)
        promise.resolve(null)
    }

    @ReactMethod
    fun stopOverlay(promise: Promise) {
        reactContext.stopService(Intent(reactContext, FloatingOverlayService::class.java))
        promise.resolve(null)
    }

    @ReactMethod
    fun openOverlayPermissionSettings(promise: Promise) {
        val intent = Intent(
            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
            Uri.parse("package:${reactContext.packageName}"),
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        reactContext.startActivity(intent)
        promise.resolve(null)
    }

    @ReactMethod
    fun openAccessibilitySettings(promise: Promise) {
        val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        reactContext.startActivity(intent)
        promise.resolve(null)
    }

    @ReactMethod
    fun copyText(text: String, promise: Promise) {
        val cm = reactContext.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("WhisprGo", text))
        promise.resolve(null)
    }

    @ReactMethod
    fun deleteHistoryItem(id: String, promise: Promise) {
        settingsRepo.deleteHistoryItem(id)
        promise.resolve(buildSnapshot())
    }

    @ReactMethod
    fun clearHistory(promise: Promise) {
        settingsRepo.clearHistory()
        promise.resolve(buildSnapshot())
    }

    @ReactMethod
    fun testCleanupWorker(url: String, apiKey: String, promise: Promise) {
        executor.execute {
            val res = CleanupApiClient.checkHealth(url, apiKey)
            val map = Arguments.createMap().apply {
                putBoolean("ok", res.ok)
                res.model?.let { putString("model", it) }
                res.reasoningEffort?.let { putString("reasoningEffort", it) }
                putDouble("latencyMs", res.latencyMs.toDouble())
                res.error?.let { putString("error", it) }
            }
            promise.resolve(map)
        }
    }

    private fun buildSnapshot(): WritableMap = Arguments.createMap().apply {
        putString("phase", "idle")
        putString("statusMessage", "Ready")
        putBoolean("overlayRunning", FloatingOverlayService.isRunning)

        putMap(
            "permissions",
            Arguments.createMap().apply {
                putBoolean(
                    "microphone",
                    ContextCompat.checkSelfPermission(reactContext, Manifest.permission.RECORD_AUDIO) ==
                        PackageManager.PERMISSION_GRANTED,
                )
                putBoolean("overlay", Settings.canDrawOverlays(reactContext))
                putBoolean("accessibility", DictationAccessibilityService.isConnected)
            },
        )

        putMap("settings", settingsRepo.settingsToWritableMap(settingsRepo.loadSettings()))

        val modelsArr = Arguments.createArray()
        MoonshineCatalog.ALL.forEach { spec ->
            modelsArr.pushMap(
                Arguments.createMap().apply {
                    putString("id", spec.id)
                    putString("accuracyLabel", spec.accuracyLabel)
                    putString("sizeLabel", spec.sizeLabel)
                    putString("modelName", spec.modelName)
                    putInt("modelArch", spec.modelArch)
                    putDouble("downloadBytes", spec.downloadBytes.toDouble())
                    putString("summary", spec.summary)
                    putBoolean("recommended", spec.recommended)
                    putBoolean("downloaded", modelDownloader.isDownloaded(spec.id))
                    putBoolean("bundled", modelDownloader.isBundled(spec.id))
                    putDouble("downloadProgress", modelDownloader.getProgress(spec.id))
                    putBoolean("isDownloading", modelDownloader.isDownloading(spec.id))
                }
            )
        }
        putArray("models", modelsArr)
        putArray("history", settingsRepo.historyToWritableArray(settingsRepo.loadHistory()))
    }

    private fun emitStateChanged() {
        if (!reactContext.hasActiveReactInstance()) return
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("WhisprGoStateChanged", buildSnapshot())
    }

    companion object {
        @Volatile
        private var activeModule: WhisprGoModule? = null

        fun emitRefresh() {
            activeModule?.emitStateChanged()
        }
    }
}
