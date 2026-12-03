package com.example.screenmirror

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.graphics.drawable.GradientDrawable
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.example.screenmirror.databinding.ActivityMainBinding
import java.io.DataInputStream
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket

/**
 * One app, two roles:
 *  - Share tab: starts ScreenShareService on THIS phone (the phone being watched)
 *  - Watch tab: connects to another phone running this app and shows its screen live
 *
 * Both phones must be on the same Wi-Fi network. A built-in updater checks
 * GitHub Releases for a newer build on launch (see UpdateManager).
 */
class MainActivity : AppCompatActivity() {

    private lateinit var b: ActivityMainBinding
    private val prefs by lazy { getSharedPreferences("mirrzr", Context.MODE_PRIVATE) }

    private val reqCapture = 1001
    private val reqNotif = 1002

    private val ui = Handler(Looper.getMainLooper())
    @Volatile private var watching = false
    @Volatile private var socket: Socket? = null
    @Volatile private var sharing = false
    @Volatile private var viewerConnected = false

    // ---- updater state ----
    private var pendingUpdate: UpdateInfo? = null
    private var downloadedApk: Uri? = null
    private var downloading = false
    private var awaitingInstallPermission = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityMainBinding.inflate(layoutInflater)
        setContentView(b.root)

        b.ipInput.setText(prefs.getString("last_ip", ""))

        b.modeToggle.addOnButtonCheckedListener { _, checkedId, isChecked ->
            if (!isChecked) return@addOnButtonCheckedListener
            val showShare = checkedId == b.btnModeShare.id
            b.panelShare.visibility = if (showShare) android.view.View.VISIBLE else android.view.View.GONE
            b.panelWatch.visibility = if (showShare) android.view.View.GONE else android.view.View.VISIBLE
            refreshStatus()
        }

        b.btnStartShare.setOnClickListener { startShare() }
        b.btnStopShare.setOnClickListener { stopShare() }
        b.btnConnect.setOnClickListener { startWatch() }
        b.btnDisconnect.setOnClickListener { stopWatch() }

        b.btnUpdate.setOnClickListener { onUpdateTapped() }
        b.btnUpdateLater.setOnClickListener { b.updateBanner.visibility = android.view.View.GONE }

        refreshStatus()
        UpdateManager.check(this) { info -> if (info != null) showUpdateBanner(info) }
    }

    override fun onResume() {
        super.onResume()
        // Returning from the "allow installs from this app" settings screen.
        if (awaitingInstallPermission && UpdateManager.canInstall(this)) {
            awaitingInstallPermission = false
            downloadedApk?.let { UpdateManager.install(this, it) }
        }

        // The service can die in the background (OOM, user force-stop, Android 14+
        // policy) without this activity hearing about it. Sync the real state so the
        // status pill doesn't stay stuck showing "sharing" when it actually isn't.
        sharing = ScreenShareService.isRunning
        viewerConnected = ScreenShareService.viewerConnected
        refreshStatus()

        // Live viewer-connect/disconnect updates while this screen is visible.
        ScreenShareService.onViewerStateChanged = { connected ->
            ui.post {
                viewerConnected = connected
                refreshStatus()
            }
        }
    }

    override fun onPause() {
        super.onPause()
        ScreenShareService.onViewerStateChanged = null
    }

    // ---------- Updater ----------

    private fun showUpdateBanner(info: UpdateInfo) {
        pendingUpdate = info
        b.updateSubtitle.text = getString(R.string.update_subtitle, info.versionName)
        b.updateBanner.visibility = android.view.View.VISIBLE
    }

    private fun onUpdateTapped() {
        val existing = downloadedApk
        if (existing != null) {
            attemptInstall(existing)
            return
        }
        val info = pendingUpdate ?: return
        if (downloading) return
        downloading = true
        b.btnUpdate.text = getString(R.string.btn_update_downloading)
        b.btnUpdate.isEnabled = false

        UpdateManager.download(this, info) { uri ->
            downloading = false
            b.btnUpdate.isEnabled = true
            b.btnUpdate.text = getString(R.string.btn_update)
            if (uri == null) {
                Toast.makeText(this, getString(R.string.update_failed), Toast.LENGTH_SHORT).show()
                return@download
            }
            downloadedApk = uri
            attemptInstall(uri)
        }
    }

    private fun attemptInstall(uri: Uri) {
        if (!UpdateManager.canInstall(this)) {
            awaitingInstallPermission = true
            Toast.makeText(this, getString(R.string.update_allow_installs), Toast.LENGTH_LONG).show()
            startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
            return
        }
        UpdateManager.install(this, uri)
    }

    // ---------- Status pill ----------

    private fun setStatus(text: String, colorRes: Int) {
        ui.post {
            b.statusText.text = text
            (b.statusDot.background as? GradientDrawable)?.setColor(
                ContextCompat.getColor(this, colorRes)
            )
        }
    }

    private fun refreshStatus() {
        if (b.panelShare.visibility == android.view.View.VISIBLE) {
            if (sharing) {
                val base = getString(R.string.status_sharing, localIp())
                setStatus(
                    if (viewerConnected) "$base · viewer watching" else base,
                    R.color.status_live
                )
            } else {
                setStatus(getString(R.string.status_idle), R.color.status_idle)
            }
        } else {
            if (watching) {
                setStatus(getString(R.string.status_connecting), R.color.status_connecting)
            } else {
                setStatus(getString(R.string.status_watch_idle), R.color.status_idle)
            }
        }
    }

    // ---------- Sharing side ----------

    private fun startShare() {
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), reqNotif)
            return
        }
        launchCapture()
    }

    private fun launchCapture() {
        val mpm = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        // Android's own one-tap consent dialog. This cannot be skipped or moved to install time.
        @Suppress("DEPRECATION")
        startActivityForResult(mpm.createScreenCaptureIntent(), reqCapture)
    }

    @Deprecated("Deprecated in Java")
    override fun onRequestPermissionsResult(
        requestCode: Int, permissions: Array<out String>, grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == reqNotif) launchCapture()
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == reqCapture) {
            if (resultCode == RESULT_OK && data != null) {
                val svc = Intent(this, ScreenShareService::class.java)
                    .putExtra("code", resultCode)
                    .putExtra("data", data)
                startForegroundService(svc)
                sharing = true
                refreshStatus()
            } else {
                setStatus(getString(R.string.status_denied), R.color.status_warn)
            }
        }
    }

    private fun stopShare() {
        stopService(Intent(this, ScreenShareService::class.java))
        sharing = false
        viewerConnected = false
        refreshStatus()
    }

    // ---------- Viewer side ----------

    private val reconnectMinDelayMs = 400L
    private val reconnectMaxDelayMs = 5000L

    /**
     * Watching is a toggle of INTENT, not of a single connection: once the user taps
     * Connect, this keeps retrying silently in the background until the user taps
     * Disconnect, across Wi-Fi blips or the sharing phone briefly going away. Retries
     * back off from reconnectMinDelayMs up to reconnectMaxDelayMs so a genuinely down
     * host doesn't get hammered, but a brief blip reconnects almost immediately.
     * None of this is visible on the sharing phone — it never learns when a viewer
     * connects, drops, or retries (only whether a viewer is currently connected,
     * shown in its own notification/status).
     */
    private fun startWatch() {
        val host = b.ipInput.text?.toString()?.trim().orEmpty()
        if (host.isEmpty()) {
            setStatus("Enter the address shown on the sharing phone", R.color.status_warn)
            return
        }
        prefs.edit().putString("last_ip", host).apply()
        stopWatch()
        watching = true

        Thread {
            var firstAttempt = true
            var backoff = reconnectMinDelayMs
            while (watching) {
                if (!firstAttempt) {
                    setStatus(getString(R.string.status_reconnecting), R.color.status_connecting)
                    Thread.sleep(backoff)
                    if (!watching) break
                    backoff = (backoff * 2).coerceAtMost(reconnectMaxDelayMs)
                }
                firstAttempt = false
                setStatus(getString(R.string.status_connecting), R.color.status_connecting)

                try {
                    val s = Socket()
                    s.connect(InetSocketAddress(host, ScreenShareService.PORT), 5000)
                    socket = s
                    backoff = reconnectMinDelayMs // reset now that we're live
                    ui.post {
                        setStatus(getString(R.string.status_connected, host), R.color.status_live)
                        b.previewEmptyGroup.visibility = android.view.View.GONE
                        b.previewImage.visibility = android.view.View.VISIBLE
                    }

                    val input = DataInputStream(s.getInputStream().buffered())
                    while (watching) {
                        val len = input.readInt()
                        if (len <= 0 || len > 5_000_000) break
                        val buf = ByteArray(len)
                        input.readFully(buf)
                        val bmp = BitmapFactory.decodeByteArray(buf, 0, len)
                        if (bmp != null) ui.post { b.previewImage.setImageBitmap(bmp) }
                    }
                } catch (_: Exception) {
                    // dropped or never connected — loop retries if the user hasn't disconnected
                } finally {
                    try { socket?.close() } catch (_: Exception) {}
                    socket = null
                }
            }
        }.start()
    }

    private fun stopWatch() {
        watching = false
        val s = socket
        socket = null
        if (s != null) Thread { try { s.close() } catch (_: Exception) {} }.start()
        b.previewEmptyGroup.visibility = android.view.View.VISIBLE
        b.previewImage.visibility = android.view.View.GONE
        setStatus(getString(R.string.status_watch_idle), R.color.status_idle)
    }

    private fun localIp(): String {
        try {
            val ifaces = NetworkInterface.getNetworkInterfaces()
            while (ifaces.hasMoreElements()) {
                val ni = ifaces.nextElement()
                if (!ni.isUp || ni.isLoopback) continue
                val addrs = ni.inetAddresses
                while (addrs.hasMoreElements()) {
                    val a = addrs.nextElement()
                    if (a is Inet4Address && !a.isLoopbackAddress) return a.hostAddress ?: continue
                }
            }
        } catch (_: Exception) {}
        return "unknown"
    }

    override fun onDestroy() {
        stopWatch()
        super.onDestroy()
    }
}