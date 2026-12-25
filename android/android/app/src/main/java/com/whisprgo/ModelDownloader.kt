package com.whisprgo

import android.content.Context
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap

class ModelDownloader(context: Context) {
    private val modelsRoot = File(context.applicationContext.filesDir, "models").apply { mkdirs() }
    private val progressMap = ConcurrentHashMap<String, Double>()
    private val downloadingMap = ConcurrentHashMap<String, Boolean>()

    fun getModelDir(modelId: String): File {
        val spec = MoonshineCatalog.findById(modelId)
        return File(modelsRoot, spec.modelName)
    }

    fun isDownloaded(modelId: String): Boolean {
        val dir = getModelDir(modelId)
        if (!dir.exists()) return false
        return MoonshineCatalog.STREAMING_COMPONENTS.all { name ->
            val file = File(dir, name)
            file.exists() && file.length() > 0L
        }
    }

    fun getProgress(modelId: String): Double =
        if (isDownloaded(modelId)) 100.0 else (progressMap[modelId] ?: 0.0)

    fun isDownloading(modelId: String): Boolean = downloadingMap[modelId] == true

    fun download(modelId: String, onProgress: () -> Unit) {
        val spec = MoonshineCatalog.findById(modelId)
        if (isDownloaded(spec.id)) return
        if (downloadingMap.putIfAbsent(spec.id, true) != null) return

        val targetDir = getModelDir(spec.id)
        val stagingDir = File(modelsRoot, "${spec.modelName}.downloading")
        try {
            if (stagingDir.exists()) stagingDir.deleteRecursively()
            stagingDir.mkdirs()
            progressMap[spec.id] = 0.0
            onProgress()

            var downloaded = 0L
            val total = spec.downloadBytes.coerceAtLeast(1L)
            val buffer = ByteArray(64 * 1024)

            for (fileName in MoonshineCatalog.STREAMING_COMPONENTS) {
                val url = URL("${spec.downloadBaseUrl}/$fileName")
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15_000
                    readTimeout = 60_000
                    setRequestProperty("User-Agent", "whisprgo-android/1.0")
                }
                conn.inputStream.use { input ->
                    FileOutputStream(File(stagingDir, fileName)).use { output ->
                        var read = input.read(buffer)
                        while (read >= 0) {
                            output.write(buffer, 0, read)
                            downloaded += read
                            val pct = (downloaded * 100.0 / total).coerceAtMost(99.0)
                            val prev = progressMap[spec.id] ?: 0.0
                            if (pct - prev >= 1.5) {
                                progressMap[spec.id] = pct
                                onProgress()
                            }
                            read = input.read(buffer)
                        }
                    }
                }
                conn.disconnect()
            }

            if (targetDir.exists()) targetDir.deleteRecursively()
            if (!stagingDir.renameTo(targetDir)) {
                throw IllegalStateException("Failed to finalize model directory")
            }
            progressMap[spec.id] = 100.0
        } catch (t: Throwable) {
            stagingDir.deleteRecursively()
            progressMap[spec.id] = 0.0
            throw t
        } finally {
            downloadingMap.remove(spec.id)
            onProgress()
        }
    }

    fun delete(modelId: String) {
        val dir = getModelDir(modelId)
        if (dir.exists()) dir.deleteRecursively()
        progressMap[modelId] = 0.0
    }
}
