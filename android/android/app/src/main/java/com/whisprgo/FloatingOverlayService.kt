package com.whisprgo

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import java.time.Instant
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * Wispr-Flow-style draggable floating pill overlay running as a microphone foreground service.
 * Records audio silently with Moonshine v2 (NO live typing), cleans up via Cloudflare Worker
 * (DeepSeek V4.1 Flash 1214, thinking off), and inserts finished text into the focused app.
 */
class FloatingOverlayService : Service() {
    private lateinit var windowManager: WindowManager
    private lateinit var settingsRepo: SettingsRepository
    private lateinit var modelDownloader: ModelDownloader
    private lateinit var engine: MoonshineEngine
    private lateinit var recorder: AudioRecorder
    private val workerExecutor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    private var overlayView: LinearLayout? = null
    private var dotView: View? = null
    private var labelView: TextView? = null
    private var layoutParams: WindowManager.LayoutParams? = null

    @Volatile
    private var isRecording = false
    @Volatile
    private var isProcessing = false
    private var recordingStartedAt = 0L

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        settingsRepo = SettingsRepository(this)
        modelDownloader = ModelDownloader(this)
        engine = MoonshineEngine()
        recorder = AudioRecorder(
            onSamples = { chunk -> engine.pushAudio(chunk, 16_000) },
            onLevel = { level -> updatePulse(level) },
        )

        startForeground(NOTIFICATION_ID, buildNotification())
        attachOverlay()
        isRunning = true
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        isRunning = false
        if (isRecording) {
            recorder.stop()
            isRecording = false
        }
        overlayView?.let {
            try {
                windowManager.removeView(it)
            } catch (_: Exception) {
            }
        }
        overlayView = null
        engine.release()
        workerExecutor.shutdownNow()
        super.onDestroy()
    }

    private fun dp(value: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

    private fun buildNotification(): Notification {
        val channelId = "whisprgo_overlay"
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(
            NotificationChannel(channelId, "WhisprGo floating button", NotificationManager.IMPORTANCE_LOW)
        )
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE,
        )
        return Notification.Builder(this, channelId)
            .setContentTitle("WhisprGo is ready")
            .setContentText("Use the floating button to dictate in any app.")
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentIntent(openIntent)
            .setOngoing(true)
            .build()
    }

    private fun attachOverlay() {
        val pill = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(12), dp(9), dp(14), dp(9))
            elevation = dp(6).toFloat()
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(999).toFloat()
                setColor(Color.parseColor("#EE161614"))
                setStroke(dp(1), Color.parseColor("#40FFFFFF"))
            }
        }

        val dot = View(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(9), dp(9)).apply {
                marginEnd = dp(8)
            }
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor("#D95D39"))
            }
        }

        val label = TextView(this).apply {
            text = "Speak"
            setTextColor(Color.parseColor("#F5F5F0"))
            textSize = 13f
            isSingleLine = true
        }

        pill.addView(dot)
        pill.addView(label)

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT,
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = resources.displayMetrics.widthPixels - dp(120)
            y = (resources.displayMetrics.heightPixels * 0.62).toInt()
        }

        pill.setOnTouchListener(OverlayTouchListener(params))

        overlayView = pill
        dotView = dot
        labelView = label
        layoutParams = params
        windowManager.addView(pill, params)
    }

    private inner class OverlayTouchListener(
        private val params: WindowManager.LayoutParams,
    ) : View.OnTouchListener {
        private var startX = 0
        private var startY = 0
        private var touchX = 0f
        private var touchY = 0f
        private var moved = false
        private var holdStartedHere = false

        override fun onTouch(v: View, event: MotionEvent): Boolean {
            val triggerMode = settingsRepo.loadSettings().triggerMode
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    startX = params.x
                    startY = params.y
                    touchX = event.rawX
                    touchY = event.rawY
                    moved = false
                    holdStartedHere = false
                    if (triggerMode == "hold" && !isRecording && !isProcessing) {
                        holdStartedHere = true
                        startDictation()
                    }
                    return true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - touchX).toInt()
                    val dy = (event.rawY - touchY).toInt()
                    if (abs(dx) > dp(6) || abs(dy) > dp(6)) {
                        moved = true
                        params.x = startX + dx
                        params.y = startY + dy
                        overlayView?.let { windowManager.updateViewLayout(it, params) }
                    }
                    return true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    if (moved) {
                        snapToNearestEdge(params)
                    }
                    if (triggerMode == "hold" && holdStartedHere && isRecording) {
                        stopAndProcess()
                    } else if (triggerMode == "toggle" && !moved) {
                        if (isRecording) stopAndProcess()
                        else if (!isProcessing) startDictation()
                    }
                    return true
                }
            }
            return false
        }
    }

    private fun snapToNearestEdge(params: WindowManager.LayoutParams) {
        val screenWidth = resources.displayMetrics.widthPixels
        val viewWidth = overlayView?.width ?: dp(96)
        params.x = if (params.x + viewWidth / 2 < screenWidth / 2) {
            dp(12)
        } else {
            screenWidth - viewWidth - dp(12)
        }
        overlayView?.let { windowManager.updateViewLayout(it, params) }
    }

    private fun startDictation() {
        val settings = settingsRepo.loadSettings()
        val spec = MoonshineCatalog.findById(settings.selectedModel)
        if (!modelDownloader.isDownloaded(spec.id)) {
            setPillState("Download model", "#B83A2D")
            mainHandler.postDelayed({ setPillState("Speak", "#D95D39") }, 2000)
            return
        }

        isRecording = true
        recordingStartedAt = System.currentTimeMillis()
        setPillState("Listening…", "#D95D39")

        workerExecutor.execute {
            try {
                val modelDir = if (modelDownloader.isBundled(spec.id)) {
                    modelDownloader.ensureExtracted(spec.id)
                } else {
                    modelDownloader.getModelDir(spec.id)
                }
                engine.ensureLoaded(spec.id, modelDir.absolutePath, spec.modelArch)
                engine.beginSession()
                recorder.start()
            } catch (ex: Exception) {
                isRecording = false
                setPillState("Mic error", "#B83A2D")
                mainHandler.postDelayed({ setPillState("Speak", "#D95D39") }, 2200)
            }
        }
    }

    private fun stopAndProcess() {
        if (!isRecording) return
        isRecording = false
        isProcessing = true
        val durationMs = (System.currentTimeMillis() - recordingStartedAt).coerceAtLeast(0L)
        val settings = settingsRepo.loadSettings()
        setPillState("Polishing…", "#E5B567")

        workerExecutor.execute {
            try {
                recorder.stop()
                val raw = engine.endSessionAndTranscribe()
                if (raw.isEmpty()) {
                    setPillState("Speak", "#D95D39")
                    return@execute
                }

                val cleanup = CleanupApiClient.cleanup(raw, settings)
                val finalText = cleanup.text

                val inserted = DictationAccessibilityService.instance
                    ?.insertTextIntoFocusedField(finalText) ?: false

                settingsRepo.prependHistory(
                    DictationHistoryItem(
                        id = UUID.randomUUID().toString(),
                        timestamp = Instant.now().toString(),
                        rawText = raw,
                        cleanedText = finalText,
                        wasCleaned = cleanup.wasCleaned,
                        model = settings.selectedModel,
                        durationMs = durationMs,
                        cleanupLatencyMs = cleanup.latencyMs,
                    )
                )
                WhisprGoModule.emitRefresh()

                setPillState(if (inserted) "Inserted" else "Copied", "#5BBD84")
                mainHandler.postDelayed({ setPillState("Speak", "#D95D39") }, 1200)
            } catch (_: Exception) {
                setPillState("Error", "#B83A2D")
                mainHandler.postDelayed({ setPillState("Speak", "#D95D39") }, 1800)
            } finally {
                isProcessing = false
            }
        }
    }

    private fun setPillState(label: String, dotHex: String) {
        mainHandler.post {
            labelView?.text = label
            (dotView?.background as? GradientDrawable)?.setColor(Color.parseColor(dotHex))
            dotView?.scaleX = 1f
            dotView?.scaleY = 1f
        }
    }

    private fun updatePulse(level: Float) {
        if (!isRecording) return
        mainHandler.post {
            val scale = 0.9f + level * 0.55f
            dotView?.scaleX = scale
            dotView?.scaleY = scale
        }
    }

    companion object {
        private const val NOTIFICATION_ID = 4102

        @Volatile
        var isRunning: Boolean = false
            private set
    }
}
