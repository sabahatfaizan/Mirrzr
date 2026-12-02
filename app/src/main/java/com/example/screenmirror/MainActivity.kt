package com.example.screenmirror

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import java.io.DataInputStream
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket

/**
 * One app, two roles:
 *  - "Share this phone's screen"  -> starts ScreenShareService (the phone being watched)
 *  - "Watch another phone"        -> connects to the sharing phone and shows its screen live (the host phone)
 *
 * Both phones must be on the same Wi-Fi network.
 */
class MainActivity : Activity() {

    private val reqCapture = 1001
    private val reqNotif = 1002

    private lateinit var status: TextView
    private lateinit var ipInput: EditText
    private lateinit var image: ImageView
    private val ui = Handler(Looper.getMainLooper())

    @Volatile private var watching = false
    @Volatile private var socket: Socket? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildUi()
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun buildUi() {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(32), dp(16), dp(16))
            setBackgroundColor(Color.WHITE)
        }

        root.addView(TextView(this).apply {
            text = "Screen Mirror"
            textSize = 24f
            setTextColor(Color.BLACK)
        })

        root.addView(TextView(this).apply {
            text = "SHARING PHONE (the one being watched)"
            textSize = 12f
            setPadding(0, dp(16), 0, 0)
        })
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        row.addView(Button(this).apply {
            text = "Share my screen"
            setOnClickListener { startShare() }
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        row.addView(Button(this).apply {
            text = "Stop sharing"
            setOnClickListener { stopShare() }
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        root.addView(row)

        root.addView(TextView(this).apply {
            text = "VIEWER PHONE (the host)"
            textSize = 12f
            setPadding(0, dp(16), 0, 0)
        })
        ipInput = EditText(this).apply {
            hint = "IP of the sharing phone, e.g. 192.168.0.12"
            inputType = InputType.TYPE_CLASS_PHONE
            setSingleLine()
        }
        root.addView(ipInput)
        val row2 = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        row2.addView(Button(this).apply {
            text = "Watch"
            setOnClickListener { startWatch() }
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        row2.addView(Button(this).apply {
            text = "Disconnect"
            setOnClickListener { stopWatch() }
        }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        root.addView(row2)

        status = TextView(this).apply {
            text = "This phone's IP: ${localIp()}"
            setPadding(0, dp(8), 0, dp(8))
        }
        root.addView(status)

        image = ImageView(this).apply {
            scaleType = ImageView.ScaleType.FIT_CENTER
            setBackgroundColor(Color.parseColor("#EEEEEE"))
        }
        root.addView(image, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

        setContentView(root)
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
        // Android shows its own consent dialog here.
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
                status.text = "Sharing. On the viewer phone enter: ${localIp()}"
            } else {
                status.text = "Screen sharing was not allowed."
            }
        }
    }

    private fun stopShare() {
        stopService(Intent(this, ScreenShareService::class.java))
        status.text = "Sharing stopped. This phone's IP: ${localIp()}"
    }

    // ---------- Viewer side ----------

    private fun startWatch() {
        val host = ipInput.text.toString().trim()
        if (host.isEmpty()) {
            status.text = "Enter the IP shown on the sharing phone."
            return
        }
        stopWatch()
        watching = true
        status.text = "Connecting to $host ..."

        Thread {
            try {
                val s = Socket()
                s.connect(InetSocketAddress(host, ScreenShareService.PORT), 5000)
                socket = s
                ui.post { status.text = "Connected. Live view from $host" }

                val input = DataInputStream(s.getInputStream().buffered())
                while (watching) {
                    val len = input.readInt()
                    if (len <= 0 || len > 5_000_000) break
                    val buf = ByteArray(len)
                    input.readFully(buf)
                    val bmp = BitmapFactory.decodeByteArray(buf, 0, len)
                    if (bmp != null) ui.post { image.setImageBitmap(bmp) }
                }
            } catch (e: Exception) {
                ui.post { status.text = "Disconnected: ${e.message}" }
            } finally {
                try { socket?.close() } catch (_: Exception) {}
                watching = false
            }
        }.start()
    }

    private fun stopWatch() {
        watching = false
        val s = socket
        socket = null
        if (s != null) Thread { try { s.close() } catch (_: Exception) {} }.start()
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
        return "unknown (connect to Wi-Fi)"
    }

    override fun onDestroy() {
        stopWatch()
        super.onDestroy()
    }
}
