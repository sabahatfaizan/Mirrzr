package com.example.screenmirror

import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class UpdateInfo(
    val versionName: String,
    val apkUrl: String,
    val apkName: String,
    val notes: String
)

/**
 * Checks GitHub Releases for a newer build of this app and installs it.
 * There's no Play Store here, so this is the whole update path:
 *   GET /repos/{owner}/{repo}/releases/latest -> compare tag to BuildConfig.VERSION_NAME
 *   -> DownloadManager fetches the release's .apk asset
 *   -> ACTION_VIEW on the downloaded file triggers Android's own install prompt
 *      (a one-tap confirmation Android requires for installing outside the
 *      Play Store; this, like the screen-capture consent, can't be skipped).
 */
object UpdateManager {

    private val ui = Handler(Looper.getMainLooper())

    fun check(context: Context, onResult: (UpdateInfo?) -> Unit) {
        Thread {
            val info = try { fetchLatest(context) } catch (_: Exception) { null }
            ui.post { onResult(info) }
        }.start()
    }

    private fun fetchLatest(context: Context): UpdateInfo? {
        val url = URL("https://api.github.com/repos/${BuildConfig.GITHUB_OWNER}/${BuildConfig.GITHUB_REPO}/releases/latest")
        val conn = url.openConnection() as HttpURLConnection
        conn.setRequestProperty("Accept", "application/vnd.github+json")
        conn.setRequestProperty("User-Agent", "Mirrzr-App")
        conn.connectTimeout = 7000
        conn.readTimeout = 7000

        if (conn.responseCode != 200) return null
        val body = conn.inputStream.bufferedReader().readText()
        val json = JSONObject(body)

        val remoteTag = json.optString("tag_name", "").removePrefix("v").removePrefix("V")
        if (remoteTag.isEmpty() || !isNewer(remoteTag, BuildConfig.VERSION_NAME)) return null

        val assets = json.optJSONArray("assets") ?: return null
        for (i in 0 until assets.length()) {
            val asset = assets.getJSONObject(i)
            val name = asset.optString("name")
            if (name.endsWith(".apk")) {
                return UpdateInfo(
                    versionName = remoteTag,
                    apkUrl = asset.optString("browser_download_url"),
                    apkName = name,
                    notes = json.optString("body", "").take(400)
                )
            }
        }
        return null
    }

    /** Simple dotted-version comparison: "1.2" > "1.1" > "1.0.1" etc. */
    private fun isNewer(remote: String, local: String): Boolean {
        val r = remote.split(".").map { it.toIntOrNull() ?: 0 }
        val l = local.split(".").map { it.toIntOrNull() ?: 0 }
        val len = maxOf(r.size, l.size)
        for (i in 0 until len) {
            val rv = r.getOrElse(i) { 0 }
            val lv = l.getOrElse(i) { 0 }
            if (rv != lv) return rv > lv
        }
        return false
    }

    fun canInstall(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= 26) {
            context.packageManager.canRequestPackageInstalls()
        } else true
    }

    fun download(context: Context, info: UpdateInfo, onComplete: (Uri?) -> Unit) {
        val manager = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        val request = DownloadManager.Request(Uri.parse(info.apkUrl))
            .setTitle("Mirrzr update ${info.versionName}")
            .setDestinationInExternalFilesDir(context, android.os.Environment.DIRECTORY_DOWNLOADS, info.apkName)
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)

        val downloadId = manager.enqueue(request)

        val receiver = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context, intent: Intent) {
                val id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1)
                if (id != downloadId) return
                try { context.unregisterReceiver(this) } catch (_: Exception) {}
                val uri = try { manager.getUriForDownloadedFile(downloadId) } catch (_: Exception) { null }
                onComplete(uri)
            }
        }
        val filter = IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
        ContextCompat.registerReceiver(context, receiver, filter, ContextCompat.RECEIVER_EXPORTED)
    }

    fun install(context: Context, apkUri: Uri) {
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(intent)
    }
}
