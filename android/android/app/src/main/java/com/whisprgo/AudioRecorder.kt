package com.whisprgo

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.sqrt

class AudioRecorder(
    private val onSamples: (FloatArray) -> Unit,
    private val onLevel: (Float) -> Unit,
) {
    private val sampleRate = 16_000
    private val running = AtomicBoolean(false)
    private var thread: Thread? = null

    @SuppressLint("MissingPermission")
    fun start() {
        if (running.getAndSet(true)) return

        val minBuf = AudioRecord.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
        ).coerceAtLeast(sampleRate / 5 * 2)

        val recorder = AudioRecord(
            MediaRecorder.AudioSource.VOICE_RECOGNITION,
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            minBuf * 2,
        )

        thread = Thread({
            val shortBuf = ShortArray(1600) // 100 ms chunks at 16 kHz
            try {
                recorder.startRecording()
                while (running.get()) {
                    val read = recorder.read(shortBuf, 0, shortBuf.size)
                    if (read > 0) {
                        val floats = FloatArray(read)
                        var sumSq = 0.0
                        for (i in 0 until read) {
                            val s = shortBuf[i] / 32768f
                            floats[i] = s
                            sumSq += s * s
                        }
                        onSamples(floats)
                        val rms = sqrt(sumSq / read).toFloat()
                        onLevel((rms * 5f).coerceIn(0f, 1f))
                    }
                }
            } finally {
                try {
                    recorder.stop()
                } catch (_: Exception) {
                }
                recorder.release()
                onLevel(0f)
            }
        }, "whisprgo-audio").apply { start() }
    }

    fun stop() {
        running.set(false)
        thread?.join(600)
        thread = null
    }
}
