package com.example.screenmirror

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.SystemClock
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.net.ServerSocket
import java.net.Socket

/**
 * Runs on the phone whose screen is being shared (the "client" phone).
 * Captures the screen with MediaProjection, compresses each frame to JPEG,
 * and serves the frames over TCP to the viewer phone.
 *
 * Protocol: repeated [4-byte big-endian length][JPEG bytes].
 *
 * Android requires two things here that this app cannot remove:
 *  1. The one-tap screen-capture consent dialog, shown when capture starts.
 *  2. A visible notification for as long as capture is running (the
 *     mediaProjection foreground-service type mandates one). It's kept to
 *     the minimum Android allows: low importance, no sound, no extra text.
 *
 * Note: the consent dialog is only shown once per "Start sharing" tap. This
 * service keeps MediaProjection/VirtualDisplay alive across viewer connects
 * and disconnects (it just loops on ServerSocket.accept()), so a viewer
 * reconnecting after a Wi-Fi blip never triggers a new consent prompt.
 */
class ScreenShareService : Service() {

    companion object {
        const val PORT = 8080
        const val ACTION_STOP = "com.example.screenmirror.STOP"
        const val EXTRA_STATE_CHANGED = "com.example.screenmirror.STATE_CHANGED"
        private const val CHANNEL_ID = "share"
        private const val TARGET_WIDTH = 540   // frame width sent to the viewer
        private const val FRAME_INTERVAL_MS = 100L // ~10 fps
        private const val JPEG_QUALITY = 55
        private const val NOTIF_ID = 1

        /** True while this service is actually alive and capturing. Lets the
         *  activity notice if Android killed the service out from under it,
         *  instead of the UI staying stuck showing "sharing". */
        @Volatile var isRunning = false
            private set

        /** True while a viewer is currently connected and being served frames. */
        @Volatile var viewerConnected = false
            private set

        /** Set by MainActivity while it's in the foreground to get live
         *  viewer-connect/disconnect updates without needing a broadcast. */
        var onViewerStateChanged: ((Boolean) -> Unit)? = null
    }

    private var projection: MediaProjection? = null
    private var display: VirtualDisplay? = null
    private var reader: ImageReader? = null
    private var server: ServerSocket? = null
    private var captureThread: HandlerThread? = null
    private lateinit var notificationManager: NotificationManager

    @Volatile private var latest: ByteArray? = null
    @Volatile private var frameId = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        val code = intent?.getIntExtra("code", 0) ?: 0
        val data = intent?.getParcelableExtra<Intent>("data")
        if (data == null) {
            stopSelf()
            return START_NOT_STICKY
        }
        startAsForeground()
        startCapture(code, data)
        startServer()
        isRunning = true
        return START_NOT_STICKY
    }

    private fun startAsForeground() {
        notificationManager = getSystemService(NotificationManager::class.java)
        val channel = NotificationChannel(CHANNEL_ID, "Screen sharing", NotificationManager.IMPORTANCE_LOW)
        channel.setSound(null, null)
        channel.enableVibration(false)
        notificationManager.createNotificationChannel(channel)

        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, buildNotification(false), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
        } else {
            startForeground(NOTIF_ID, buildNotification(false))
        }
    }

    private fun buildNotification(viewerIsConnected: Boolean): Notification {
        val stopIntent = PendingIntent.getService(
            this, 0,
            Intent(this, ScreenShareService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE
        )
        val title = if (viewerIsConnected) {
            "Mirrzr is sharing this screen — viewer connected"
        } else {
            "Mirrzr is sharing this screen"
        }
        return Notification.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setSmallIcon(android.R.drawable.presence_video_online)
            .setOngoing(true)
            .addAction(0, "Stop", stopIntent)
            .build()
    }

    /** Updates the notification in place and notifies the activity, if it's listening. */
    private fun setViewerConnected(connected: Boolean) {
        viewerConnected = connected
        notificationManager.notify(NOTIF_ID, buildNotification(connected))
        onViewerStateChanged?.invoke(connected)
    }

    private fun startCapture(resultCode: Int, data: Intent) {
        val mpm = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val p = mpm.getMediaProjection(resultCode, data)
        projection = p

        val ht = HandlerThread("capture").also { it.start() }
        captureThread = ht
        val handler = Handler(ht.looper)

        // Android 14+ requires a callback to be registered before creating the display.
        p.registerCallback(object : MediaProjection.Callback() {
            override fun onStop() {
                stopSelf()
            }
        }, handler)

        val dm = resources.displayMetrics
        val scale = TARGET_WIDTH.toFloat() / dm.widthPixels
        val w = (dm.widthPixels * scale).toInt() and 1.inv()
        val h = (dm.heightPixels * scale).toInt() and 1.inv()

        val r = ImageReader.newInstance(w, h, PixelFormat.RGBA_8888, 2)
        reader = r
        display = p.createVirtualDisplay(
            "mirror", w, h, dm.densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            r.surface, null, handler
        )

        var lastFrameTime = 0L
        r.setOnImageAvailableListener({ rd ->
            val img = rd.acquireLatestImage() ?: return@setOnImageAvailableListener
            try {
                val now = SystemClock.elapsedRealtime()
                if (now - lastFrameTime < FRAME_INTERVAL_MS) return@setOnImageAvailableListener
                lastFrameTime = now

                val plane = img.planes[0]
                val pixelStride = plane.pixelStride
                val rowPadding = plane.rowStride - pixelStride * w
                val bmp = Bitmap.createBitmap(
                    w + rowPadding / pixelStride, h, Bitmap.Config.ARGB_8888
                )
                bmp.copyPixelsFromBuffer(plane.buffer)
                val cropped = if (rowPadding == 0) bmp else Bitmap.createBitmap(bmp, 0, 0, w, h)

                val out = ByteArrayOutputStream()
                cropped.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, out)
                if (cropped !== bmp) cropped.recycle()
                bmp.recycle()

                latest = out.toByteArray()
                frameId++
            } finally {
                img.close()
            }
        }, handler)
    }

    private fun startServer() {
        Thread {
            try {
                val ss = ServerSocket(PORT)
                server = ss
                while (!ss.isClosed) {
                    val client = ss.accept()
                    client.tcpNoDelay = true
                    serve(client) // one viewer at a time
                }
            } catch (_: Exception) {
                // socket closed on shutdown
            }
        }.start()
    }

    private fun serve(client: Socket) {
        setViewerConnected(true)
        try {
            val out = DataOutputStream(client.getOutputStream().buffered())
            var sent = -1L
            while (!client.isClosed && server?.isClosed == false) {
                val frame = latest
                val id = frameId
                if (frame != null && id != sent) {
                    out.writeInt(frame.size)
                    out.write(frame)
                    out.flush()
                    sent = id
                } else {
                    Thread.sleep(15)
                }
            }
        } catch (_: Exception) {
            // viewer disconnected
        } finally {
            try { client.close() } catch (_: Exception) {}
            setViewerConnected(false)
        }
    }

    override fun onDestroy() {
        isRunning = false
        viewerConnected = false
        onViewerStateChanged = null
        try { server?.close() } catch (_: Exception) {}
        display?.release()
        reader?.close()
        projection?.stop()
        captureThread?.quitSafely()
        super.onDestroy()
    }
}