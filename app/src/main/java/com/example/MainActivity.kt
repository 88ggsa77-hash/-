package com.example

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.BroadcastReceiver
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.MediaStore
import android.util.Size
import android.webkit.JavascriptInterface
import android.webkit.ServiceWorkerClient
import android.webkit.ServiceWorkerController
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.example.ui.theme.MyApplicationTheme
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : ComponentActivity() {

  companion object {
    private const val LOCAL_HOST = "sada.app"
    private const val LOCAL_ORIGIN = "https://$LOCAL_HOST"
    private const val START_URL = "$LOCAL_ORIGIN/index.html"
  }

  private var webViewRef: WebView? = null
  private var filePathCallback: ValueCallback<Array<Uri>>? = null
  private var isAudioActivelyPlaying = false

  private val fileChooserLauncher =
    registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
      val cb = filePathCallback
      filePathCallback = null
      if (cb == null) return@registerForActivityResult

      if (result.resultCode != Activity.RESULT_OK || result.data == null) {
        cb.onReceiveValue(null)
        return@registerForActivityResult
      }

      val data = result.data!!
      val uris = mutableListOf<Uri>()
      val clipData = data.clipData
      if (clipData != null) {
        for (i in 0 until clipData.itemCount) {
          clipData.getItemAt(i)?.uri?.let { uris.add(it) }
        }
      } else {
        data.data?.let { uris.add(it) }
      }

      if (uris.isEmpty()) {
        cb.onReceiveValue(null)
      } else {
        cb.onReceiveValue(uris.toTypedArray())
      }
    }

  private val runtimePermissionsLauncher =
    registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
      val audioGranted = hasAudioPermission()
      val js =
        "window.__sadaOnPermissionsUpdated && window.__sadaOnPermissionsUpdated(${audioGranted});"
      webViewRef?.post { webViewRef?.evaluateJavascript(js, null) }
    }

  private val mediaControlReceiver =
    object : BroadcastReceiver() {
      override fun onReceive(context: Context?, intent: Intent?) {
        if (intent?.action != MediaPlaybackService.BROADCAST_CONTROL) return
        val cmd = intent.getStringExtra(MediaPlaybackService.EXTRA_CONTROL_CMD) ?: return
        val seekMs = intent.getLongExtra(MediaPlaybackService.EXTRA_SEEK_MS, 0L)
        val js = "window.__sadaNativeAction && window.__sadaNativeAction('$cmd', $seekMs);"
        webViewRef?.post { webViewRef?.evaluateJavascript(js, null) }
      }
    }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(AndroidColor.TRANSPARENT),
      navigationBarStyle = SystemBarStyle.dark(AndroidColor.TRANSPARENT),
    )

    ContextCompat.registerReceiver(
      this,
      mediaControlReceiver,
      IntentFilter(MediaPlaybackService.BROADCAST_CONTROL),
      ContextCompat.RECEIVER_NOT_EXPORTED,
    )

    configureServiceWorkerInterception()
    requestStartupPermissions()

    setContent {
      MyApplicationTheme(darkTheme = true, dynamicColor = false) {
        SadaWebViewHost(
          onWebViewReady = { wv -> webViewRef = wv },
          onInjectInsets = { topDp, bottomDp ->
            val js =
              "document.documentElement.style.setProperty('--android-inset-top','${topDp}px');" +
                "document.documentElement.style.setProperty('--android-inset-bottom','${bottomDp}px');"
            webViewRef?.post { webViewRef?.evaluateJavascript(js, null) }
          },
          onBackRequested = {
            val wv = webViewRef
            if (wv != null) {
              wv.evaluateJavascript("window.__sadaHandleBack ? window.__sadaHandleBack() : false") {
                result ->
                if (result != "true") {
                  if (wv.canGoBack()) {
                    wv.goBack()
                  } else {
                    moveTaskToBack(true)
                  }
                }
              }
            } else {
              moveTaskToBack(true)
            }
          },
        )
      }
    }
  }

  private fun requiredRuntimePermissions(): Array<String> {
    val perms = mutableListOf<String>()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      perms.add(Manifest.permission.READ_MEDIA_AUDIO)
      perms.add(Manifest.permission.POST_NOTIFICATIONS)
    } else {
      perms.add(Manifest.permission.READ_EXTERNAL_STORAGE)
    }
    return perms.toTypedArray()
  }

  private fun hasAudioPermission(): Boolean {
    val perm =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        Manifest.permission.READ_MEDIA_AUDIO
      } else {
        Manifest.permission.READ_EXTERNAL_STORAGE
      }
    return ContextCompat.checkSelfPermission(this, perm) == PackageManager.PERMISSION_GRANTED
  }

  private fun requestStartupPermissions() {
    val missing =
      requiredRuntimePermissions().filter {
        ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
      }
    if (missing.isNotEmpty()) {
      runtimePermissionsLauncher.launch(missing.toTypedArray())
    }
  }

  private fun configureServiceWorkerInterception() {
    val swController = ServiceWorkerController.getInstance()
    swController.setServiceWorkerClient(
      object : ServiceWorkerClient() {
        override fun shouldInterceptRequest(request: WebResourceRequest): WebResourceResponse? {
          return interceptLocalRequest(request)
        }
      }
    )
  }

  private fun interceptLocalRequest(request: WebResourceRequest): WebResourceResponse? {
    val uri = request.url
    if (uri.scheme != "https" || uri.host != LOCAL_HOST) return null
    var path = uri.path?.removePrefix("/") ?: "index.html"
    if (path.isBlank()) path = "index.html"

    // Serve MediaStore device audio stream with HTTP Range support for seeking
    if (path.startsWith("device-audio/")) {
      val idPart = path.removePrefix("device-audio/")
      val mediaId = idPart.toLongOrNull() ?: return null
      return serveDeviceAudioStream(mediaId, request.requestHeaders)
    }

    // Serve MediaStore album artwork thumbnail
    if (path.startsWith("device-art/")) {
      val albumId = path.removePrefix("device-art/").toLongOrNull()
      return serveDeviceAlbumArt(albumId)
    }

    return try {
      val inputStream = assets.open(path)
      val mimeType = guessMimeType(path)
      val headers =
        mapOf(
          "Access-Control-Allow-Origin" to "*",
          "Cache-Control" to "no-cache",
        )
      WebResourceResponse(mimeType, "UTF-8", 200, "OK", headers, inputStream)
    } catch (_: IOException) {
      null
    }
  }

  private fun serveDeviceAudioStream(
    mediaId: Long,
    requestHeaders: Map<String, String>?,
  ): WebResourceResponse? {
    val contentUri =
      ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, mediaId)
    var mimeType = contentResolver.getType(contentUri) ?: "audio/ogg; codecs=opus"
    var displayName = ""
    var fileSize = -1L

    contentResolver
      .query(
        contentUri,
        arrayOf(MediaStore.Audio.Media.DISPLAY_NAME, MediaStore.Audio.Media.SIZE),
        null,
        null,
        null,
      )
      ?.use { cursor ->
        if (cursor.moveToFirst()) {
          displayName = cursor.getString(0) ?: ""
          fileSize = cursor.getLong(1)
        }
      }

    if (displayName.endsWith(".opus", ignoreCase = true)) {
      mimeType = "audio/ogg; codecs=opus"
    } else if (displayName.endsWith(".mp3", ignoreCase = true)) {
      mimeType = "audio/mpeg"
    } else if (displayName.endsWith(".m4a", ignoreCase = true)) {
      mimeType = "audio/mp4"
    } else if (displayName.endsWith(".flac", ignoreCase = true)) {
      mimeType = "audio/flac"
    } else if (displayName.endsWith(".wav", ignoreCase = true)) {
      mimeType = "audio/wav"
    }

    val rangeHeader =
      requestHeaders?.entries?.firstOrNull { it.key.equals("Range", ignoreCase = true) }?.value

    return try {
      val rawStream = contentResolver.openInputStream(contentUri) ?: return null
      if (!rangeHeader.isNullOrBlank() && rangeHeader.startsWith("bytes=") && fileSize > 0) {
        val parts = rangeHeader.removePrefix("bytes=").split("-")
        val start = parts.getOrNull(0)?.toLongOrNull() ?: 0L
        val end = parts.getOrNull(1)?.toLongOrNull()?.coerceAtMost(fileSize - 1) ?: (fileSize - 1)
        if (start in 0..end) {
          skipFully(rawStream, start)
          val length = end - start + 1
          val bounded = BoundedInputStream(rawStream, length)
          val headers =
            mapOf(
              "Access-Control-Allow-Origin" to "*",
              "Accept-Ranges" to "bytes",
              "Content-Range" to "bytes $start-$end/$fileSize",
              "Content-Length" to length.toString(),
            )
          return WebResourceResponse(mimeType, null, 206, "Partial Content", headers, bounded)
        }
      }

      val headers =
        mutableMapOf(
          "Access-Control-Allow-Origin" to "*",
          "Accept-Ranges" to "bytes",
        )
      if (fileSize > 0) headers["Content-Length"] = fileSize.toString()
      WebResourceResponse(mimeType, null, 200, "OK", headers, rawStream)
    } catch (_: Exception) {
      null
    }
  }

  private fun skipFully(stream: InputStream, bytesToSkip: Long) {
    var remaining = bytesToSkip
    while (remaining > 0) {
      val skipped = stream.skip(remaining)
      if (skipped > 0) {
        remaining -= skipped
      } else {
        if (stream.read() == -1) break
        remaining -= 1
      }
    }
  }

  private class BoundedInputStream(private val delegate: InputStream, private var remaining: Long) :
    InputStream() {
    override fun read(): Int {
      if (remaining <= 0) return -1
      val b = delegate.read()
      if (b != -1) remaining--
      return b
    }

    override fun read(b: ByteArray, off: Int, len: Int): Int {
      if (remaining <= 0) return -1
      val toRead = minOf(len.toLong(), remaining).toInt()
      val count = delegate.read(b, off, toRead)
      if (count > 0) remaining -= count
      return count
    }

    override fun close() {
      delegate.close()
    }
  }

  private fun serveDeviceAlbumArt(albumId: Long?): WebResourceResponse? {
    if (albumId != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      try {
        val albumUri =
          ContentUris.withAppendedId(MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI, albumId)
        val bmp = contentResolver.loadThumbnail(albumUri, Size(512, 512), null)
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.JPEG, 88, out)
        return WebResourceResponse(
          "image/jpeg",
          null,
          200,
          "OK",
          mapOf("Access-Control-Allow-Origin" to "*"),
          ByteArrayInputStream(out.toByteArray()),
        )
      } catch (_: Exception) {
        // Fallback to app icon if album has no embedded art
      }
    }
    return try {
      WebResourceResponse(
        "image/png",
        null,
        200,
        "OK",
        mapOf("Access-Control-Allow-Origin" to "*"),
        assets.open("icon-512.png"),
      )
    } catch (_: IOException) {
      null
    }
  }

  private fun guessMimeType(path: String): String {
    return when {
      path.endsWith(".html", ignoreCase = true) -> "text/html"
      path.endsWith(".js", ignoreCase = true) -> "application/javascript"
      path.endsWith(".css", ignoreCase = true) -> "text/css"
      path.endsWith(".json", ignoreCase = true) -> "application/json"
      path.endsWith(".png", ignoreCase = true) -> "image/png"
      path.endsWith(".jpg", ignoreCase = true) || path.endsWith(".jpeg", ignoreCase = true) ->
        "image/jpeg"
      path.endsWith(".svg", ignoreCase = true) -> "image/svg+xml"
      path.endsWith(".webp", ignoreCase = true) -> "image/webp"
      else -> "application/octet-stream"
    }
  }

  private fun performHapticTick(kind: String) {
    try {
      val duration = if (kind == "start") 14L else 18L
      val amplitude = if (kind == "start") 95 else 150
      val vibrator =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
          vm?.defaultVibrator
        } else {
          @Suppress("DEPRECATION")
          getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
      if (vibrator?.hasVibrator() == true) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          vibrator.vibrate(VibrationEffect.createOneShot(duration, amplitude))
        } else {
          @Suppress("DEPRECATION") vibrator.vibrate(duration)
        }
      }
    } catch (_: Exception) {
      // Ignore on devices without vibrator
    }
  }

  inner class SadaAndroidBridge {
    @JavascriptInterface
    fun updatePlaybackState(
      title: String,
      artist: String,
      album: String,
      durationMs: Long,
      positionMs: Long,
      speed: Float,
      isPlaying: Boolean,
      artworkDataUrl: String,
    ) {
      isAudioActivelyPlaying = isPlaying
      val intent =
        Intent(this@MainActivity, MediaPlaybackService::class.java).apply {
          action = MediaPlaybackService.ACTION_UPDATE
          putExtra(MediaPlaybackService.EXTRA_TITLE, title)
          putExtra(MediaPlaybackService.EXTRA_ARTIST, artist)
          putExtra(MediaPlaybackService.EXTRA_ALBUM, album)
          putExtra(MediaPlaybackService.EXTRA_DURATION_MS, durationMs)
          putExtra(MediaPlaybackService.EXTRA_POSITION_MS, positionMs)
          putExtra(MediaPlaybackService.EXTRA_SPEED, speed)
          putExtra(MediaPlaybackService.EXTRA_IS_PLAYING, isPlaying)
          putExtra(MediaPlaybackService.EXTRA_ARTWORK_B64, artworkDataUrl)
        }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        ContextCompat.startForegroundService(this@MainActivity, intent)
      } else {
        startService(intent)
      }
    }

    @JavascriptInterface
    fun requestPermissions() {
      runOnUiThread { requestStartupPermissions() }
    }

    @JavascriptInterface
    fun requestNotifications() {
      runOnUiThread { requestStartupPermissions() }
    }

    @JavascriptInterface
    fun hasAudioPermission(): Boolean {
      return this@MainActivity.hasAudioPermission()
    }

    @JavascriptInterface
    fun hapticTick(kind: String) {
      performHapticTick(kind)
    }

    @JavascriptInterface
    fun scanDeviceAudio(): String {
      val result = JSONObject()
      if (!this@MainActivity.hasAudioPermission()) {
        runOnUiThread { requestStartupPermissions() }
        result.put("needsPermission", true)
        result.put("tracks", JSONArray())
        return result.toString()
      }

      val tracksArray = JSONArray()
      val projection =
        arrayOf(
          MediaStore.Audio.Media._ID,
          MediaStore.Audio.Media.TITLE,
          MediaStore.Audio.Media.ARTIST,
          MediaStore.Audio.Media.ALBUM,
          MediaStore.Audio.Media.ALBUM_ID,
          MediaStore.Audio.Media.DURATION,
          MediaStore.Audio.Media.DISPLAY_NAME,
          MediaStore.Audio.Media.DATA,
        )
      val selection =
        "${MediaStore.Audio.Media.IS_MUSIC} != 0 OR ${MediaStore.Audio.Media.DISPLAY_NAME} LIKE '%.opus' OR ${MediaStore.Audio.Media.DISPLAY_NAME} LIKE '%.ogg'"
      val sortOrder = "${MediaStore.Audio.Media.DATE_ADDED} DESC"

      try {
        contentResolver
          .query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, projection, selection, null, sortOrder)
          ?.use { cursor ->
            val idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
            val titleCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
            val artistCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
            val albumCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
            val albumIdCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM_ID)
            val durCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
            val nameCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DISPLAY_NAME)
            val dataCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DATA)

            while (cursor.moveToNext()) {
              val id = cursor.getLong(idCol)
              val displayName = cursor.getString(nameCol) ?: ""
              val ext = displayName.substringAfterLast('.', "audio").lowercase()
              if (ext !in setOf("opus", "mp3", "m4a", "wav", "ogg", "flac", "aac")) continue

              val title = cursor.getString(titleCol)?.takeIf { it.isNotBlank() } ?: displayName
              val artist =
                cursor.getString(artistCol)?.takeIf { it.isNotBlank() && it != "<unknown>" }
                  ?: "فنان غير معروف"
              val album =
                cursor.getString(albumCol)?.takeIf { it.isNotBlank() && it != "<unknown>" }
                  ?: "صوتيات الجهاز"
              val albumId = cursor.getLong(albumIdCol)
              val durationSec = (cursor.getLong(durCol) / 1000.0)
              val rawPath = cursor.getString(dataCol) ?: ""
              val folder =
                rawPath.substringBeforeLast('/', "").substringAfterLast('/', "ذاكرة الجهاز")

              val obj =
                JSONObject()
                  .put("mediaId", id)
                  .put("title", title)
                  .put("artist", artist)
                  .put("album", album)
                  .put("folder", folder.ifBlank { "ذاكرة الجهاز" })
                  .put("format", ext)
                  .put("duration", durationSec)
                  .put("streamUrl", "$LOCAL_ORIGIN/device-audio/$id")
                  .put("artUrl", "$LOCAL_ORIGIN/device-art/$albumId")
              tracksArray.put(obj)
            }
          }
      } catch (_: Exception) {
        // Return any collected tracks safely
      }

      result.put("needsPermission", false)
      result.put("tracks", tracksArray)
      return result.toString()
    }
  }

  @SuppressLint("SetJavaScriptEnabled")
  @Composable
  fun SadaWebViewHost(
    onWebViewReady: (WebView) -> Unit,
    onInjectInsets: (Float, Float) -> Unit,
    onBackRequested: () -> Unit,
  ) {
    val density = LocalDensity.current
    val safeDrawing = WindowInsets.safeDrawing
    val topDp = with(density) { safeDrawing.getTop(density).toDp().value }
    val bottomDp = with(density) { safeDrawing.getBottom(density).toDp().value }
    var pageLoaded by remember { mutableStateOf(false) }

    BackHandler(enabled = true) { onBackRequested() }

    LaunchedEffect(pageLoaded, topDp, bottomDp) {
      if (pageLoaded) {
        onInjectInsets(topDp, bottomDp)
      }
    }

    DisposableEffect(Unit) { onDispose { webViewRef = null } }

    Box(
      modifier =
        Modifier.fillMaxSize().background(Color(0xFF07090E)).testTag("sada_webview_container")
    ) {
      AndroidView(
        modifier = Modifier.fillMaxSize().testTag("sada_webview"),
        factory = { ctx ->
          WebView(ctx).apply {
            setBackgroundColor(AndroidColor.parseColor("#07090E"))
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false

            settings.apply {
              javaScriptEnabled = true
              domStorageEnabled = true
              databaseEnabled = true
              allowFileAccess = true
              allowContentAccess = true
              mediaPlaybackRequiresUserGesture = false
              mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
              useWideViewPort = true
              loadWithOverviewMode = true
              cacheMode = WebSettings.LOAD_DEFAULT
            }

            addJavascriptInterface(SadaAndroidBridge(), "SadaAndroid")

            webViewClient =
              object : WebViewClient() {
                override fun shouldInterceptRequest(
                  view: WebView?,
                  request: WebResourceRequest,
                ): WebResourceResponse? {
                  return interceptLocalRequest(request)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                  super.onPageFinished(view, url)
                  pageLoaded = true
                  onInjectInsets(topDp, bottomDp)
                }
              }

            webChromeClient =
              object : WebChromeClient() {
                override fun onShowFileChooser(
                  webView: WebView?,
                  filePathCallback: ValueCallback<Array<Uri>>?,
                  fileChooserParams: FileChooserParams?,
                ): Boolean {
                  this@MainActivity.filePathCallback?.onReceiveValue(null)
                  this@MainActivity.filePathCallback = filePathCallback

                  val intent =
                    Intent(Intent.ACTION_GET_CONTENT).apply {
                      addCategory(Intent.CATEGORY_OPENABLE)
                      type = "*/*"
                      putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                      putExtra(
                        Intent.EXTRA_MIME_TYPES,
                        arrayOf(
                          "audio/*",
                          "audio/ogg",
                          "audio/opus",
                          "application/ogg",
                          "audio/mpeg",
                          "audio/mp4",
                          "audio/wav",
                          "audio/x-wav",
                          "audio/flac",
                          "text/plain",
                          "application/octet-stream",
                        ),
                      )
                    }
                  val chooser = Intent.createChooser(intent, "اختر ملفات الصوت أو الكلمات")
                  return try {
                    fileChooserLauncher.launch(chooser)
                    true
                  } catch (_: Exception) {
                    this@MainActivity.filePathCallback = null
                    false
                  }
                }
              }

            onWebViewReady(this)
            loadUrl(START_URL)
          }
        },
      )
    }
  }

  override fun onPause() {
    super.onPause()
    if (!isAudioActivelyPlaying) {
      webViewRef?.onPause()
    }
  }

  override fun onResume() {
    super.onResume()
    webViewRef?.onResume()
  }

  override fun onDestroy() {
    try {
      unregisterReceiver(mediaControlReceiver)
    } catch (_: Exception) {}
    webViewRef?.destroy()
    webViewRef = null
    super.onDestroy()
  }
}
