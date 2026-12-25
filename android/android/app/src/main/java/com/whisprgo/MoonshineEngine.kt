package com.whisprgo

import ai.moonshine.voice.JNI
import ai.moonshine.voice.TranscriberOption

/**
 * Thin Kotlin wrapper over ai.moonshine.voice.JNI (ai.moonshine:moonshine-voice:0.0.52).
 * Streams audio silently in the background with ZERO live typing; finalizes transcript only on stop.
 */
class MoonshineEngine {
    private var transcriberHandle: Int = -1
    private var streamHandle: Int = -1
    private var loadedModelId: String? = null
    private var pendingSamplesSinceStep: Int = 0

    @Synchronized
    fun ensureLoaded(modelId: String, modelDirPath: String, modelArch: Int) {
        if (transcriberHandle >= 0 && loadedModelId == modelId) {
            return
        }
        release()
        JNI.ensureLibraryLoaded()
        val handle = JNI.moonshineLoadTranscriberFromFiles(
            modelDirPath,
            modelArch,
            emptyArray<TranscriberOption>(),
        )
        if (handle < 0) {
            val reason = JNI.moonshineErrorToString(handle) ?: "code $handle"
            throw IllegalStateException("Failed to load Moonshine model '$modelId': $reason")
        }
        transcriberHandle = handle
        loadedModelId = modelId
    }

    @Synchronized
    fun beginSession() {
        check(transcriberHandle >= 0) { "Moonshine model is not loaded." }
        if (streamHandle >= 0) {
            JNI.moonshineFreeStream(transcriberHandle, streamHandle)
            streamHandle = -1
        }
        val stream = JNI.moonshineCreateStream(transcriberHandle, 0)
        if (stream < 0) {
            throw IllegalStateException("Failed to create Moonshine stream: $stream")
        }
        streamHandle = stream
        pendingSamplesSinceStep = 0
        JNI.moonshineStartStream(transcriberHandle, streamHandle)
    }

    @Synchronized
    fun pushAudio(samples: FloatArray, sampleRate: Int = 16000) {
        if (transcriberHandle < 0 || streamHandle < 0 || samples.isEmpty()) return
        JNI.moonshineAddAudioToStream(transcriberHandle, streamHandle, samples, sampleRate)
        pendingSamplesSinceStep += samples.size
        // Run background inference every ~0.5s so stop() finalizes nearly instantaneously.
        if (pendingSamplesSinceStep >= sampleRate / 2) {
            pendingSamplesSinceStep = 0
            JNI.moonshineTranscribeStream(transcriberHandle, streamHandle, 0)
        }
    }

    @Synchronized
    fun endSessionAndTranscribe(): String {
        if (transcriberHandle < 0 || streamHandle < 0) return ""
        return try {
            JNI.moonshineStopStream(transcriberHandle, streamHandle)
            val transcript = JNI.moonshineTranscribeStream(
                transcriberHandle,
                streamHandle,
                JNI.MOONSHINE_FLAG_FORCE_UPDATE,
            )
            val builder = StringBuilder()
            transcript?.lines?.forEach { line ->
                val text = line?.text?.trim().orEmpty()
                if (text.isNotEmpty()) {
                    if (builder.isNotEmpty()) builder.append(' ')
                    builder.append(text)
                }
            }
            builder.toString().trim()
        } finally {
            JNI.moonshineFreeStream(transcriberHandle, streamHandle)
            streamHandle = -1
            pendingSamplesSinceStep = 0
        }
    }

    @Synchronized
    fun release() {
        if (transcriberHandle >= 0) {
            if (streamHandle >= 0) {
                JNI.moonshineFreeStream(transcriberHandle, streamHandle)
                streamHandle = -1
            }
            JNI.moonshineFreeTranscriber(transcriberHandle)
            transcriberHandle = -1
            loadedModelId = null
        }
    }
}
