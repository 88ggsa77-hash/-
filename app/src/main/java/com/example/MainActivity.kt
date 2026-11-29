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
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.MediaStore
import android.provider.OpenableColumns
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
import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.io.InputStream
import java.util.concurrent.Executors
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : ComponentActivity() {

  companion object {
    private const val LOCAL_HOST = "sada.app"
    private const val LOCAL_ORIGIN = "https://$LOCAL_HOST"
    private const val LOCAL_AUDIO_HOST = "local-audio"
    private const val LOCAL_AUDIO_ORIGIN = "https://$LOCAL_AUDIO_HOST"
    private const val START_URL = "$LOCAL_ORIGIN/index.html"
    private const val MIN_DURATION_MS = 5000L
    private val SUPPORTED_AUDIO_EXTS = setOf("opus", "mp3", "m4a", "wav", "ogg", "flac", "aac")
  }

  private var webViewRef: WebView? = null
  private var filePathCallback: ValueCallback<Array<Uri>>? = null
  private var isAudioActivelyPlaying = false
  private var isWebPageReady = false
  @Volatile private var lastScannedJson: String = "[]"
  private val scanExecutor = Executors.newSingleThreadExecutor()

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
    registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { _ ->
      val audioGranted = hasAudioPermission()
      val js =
        "window.__sadaOnPermissionsUpdated && window.__sadaOnPermissionsUpdated(${audioGranted});"
      webViewRef?.post { webViewRef?.evaluateJavascript(js, null) }
      if (audioGranted && isWebPageReady) {
        triggerAsyncAudioScan()
      }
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

    // Intercept https://local-audio/... streams directly from contentUri or local File
    if (uri.scheme == "https" && uri.host == LOCAL_AUDIO_HOST) {
      val path = uri.path?.removePrefix("/") ?: ""
      if (path.startsWith("art")) {
        val targetUriStr = uri.getQueryParameter("uri")
        val albumId = uri.getQueryParameter("albumId")?.toLongOrNull()
        return serveLocalAudioArt(targetUriStr, albumId)
      }
      val targetUriStr = uri.getQueryParameter("uri")
      val extHint = uri.getQueryParameter("ext") ?: ""
      if (!targetUriStr.isNullOrBlank()) {
        return serveContentUriAudioStream(targetUriStr, extHint, request.requestHeaders)
      }
      return null
    }

    if (uri.scheme != "https" || uri.host != LOCAL_HOST) return null
    var path = uri.path?.removePrefix("/") ?: "index.html"
    if (path.isBlank()) path = "index.html"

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

  private fun mimeFromExtension(ext: String, fallback: String? = null): String {
    return when (ext.lowercase()) {
      "opus" -> "audio/ogg; codecs=opus"
      "ogg" -> "audio/ogg"
      "mp3" -> "audio/mpeg"
      "m4a", "aac" -> "audio/mp4"
      "flac" -> "audio/flac"
      "wav" -> "audio/wav"
      else -> fallback ?: "audio/ogg; codecs=opus"
    }
  }

  private fun serveContentUriAudioStream(
    targetUriStr: String,
    extHint: String,
    requestHeaders: Map<String, String>?,
  ): WebResourceResponse? {
    val targetUri = Uri.parse(targetUriStr)
    var displayName = ""
    var fileSize = -1L
    var resolvedMime: String? = null

    if (targetUri.scheme == "file") {
      val file = targetUri.path?.let { File(it) } ?: return null
      if (!file.exists() || !file.canRead()) return null
      displayName = file.name
      fileSize = file.length()
    } else {
      resolvedMime = contentResolver.getType(targetUri)
      try {
        contentResolver
          .query(
            targetUri,
            arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE),
            null,
            null,
            null,
          )
          ?.use { cursor ->
            if (cursor.moveToFirst()) {
              displayName = cursor.getString(0) ?: ""
              if (!cursor.isNull(1)) fileSize = cursor.getLong(1)
            }
          }
      } catch (_: Exception) {
        // Fallback below if provider doesn't support OpenableColumns
      }
      if (fileSize <= 0) {
        try {
          contentResolver.openAssetFileDescriptor(targetUri, "r")?.use { afd ->
            if (afd.length > 0) fileSize = afd.length
          }
        } catch (_: Exception) {}
      }
    }

    val ext =
      extHint.ifBlank { displayName.substringAfterLast('.', "").lowercase() }
    val mimeType = mimeFromExtension(ext, resolvedMime)
    val rangeHeader =
      requestHeaders?.entries?.firstOrNull { it.key.equals("Range", ignoreCase = true) }?.value

    return try {
      val rawStream: InputStream =
        if (targetUri.scheme == "file") {
          FileInputStream(File(targetUri.path!!))
        } else {
          contentResolver.openInputStream(targetUri) ?: return null
        }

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

  private fun serveLocalAudioArt(targetUriStr: String?, albumId: Long?): WebResourceResponse? {
    if (!targetUriStr.isNullOrBlank()) {
      val retriever = MediaMetadataRetriever()
      try {
        val parsed = Uri.parse(targetUriStr)
        if (parsed.scheme == "file" && parsed.path != null) {
          retriever.setDataSource(parsed.path)
        } else {
          retriever.setDataSource(this, parsed)
        }
        val pic = retriever.embeddedPicture
        if (pic != null && pic.isNotEmpty()) {
          return WebResourceResponse(
            "image/jpeg",
            null,
            200,
            "OK",
            mapOf("Access-Control-Allow-Origin" to "*"),
            ByteArrayInputStream(pic),
          )
        }
      } catch (_: Exception) {
        // Fallback below
      } finally {
        try {
          retriever.release()
        } catch (_: Exception) {}
      }
    }

    if (albumId != null && albumId > 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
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
        // Fallback to icon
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

  // ---------- Comprehensive Device Audio Scanner (.opus, .mp3, .m4a, .wav, .ogg, .flac) ----------
  private fun triggerAsyncAudioScan() {
    if (!hasAudioPermission()) return
    scanExecutor.execute {
      val tracksArray = queryAllDeviceAudioTracks()
      val jsonStr = tracksArray.toString()
      lastScannedJson = jsonStr
      val quoted = JSONObject.quote(jsonStr)
      val js =
        "window.onDeviceAudioScanned && window.onDeviceAudioScanned(JSON.parse($quoted));"
      webViewRef?.post { webViewRef?.evaluateJavascript(js, null) }
    }
  }

  private fun queryAllDeviceAudioTracks(): JSONArray {
    val tracksArray = JSONArray()
    val seenKeys = HashSet<String>()

    // 1. MediaStore.Audio.Media.EXTERNAL_CONTENT_URI (without IS_MUSIC restriction so .opus/.ogg show up)
    queryMediaStoreAudio(tracksArray, seenKeys)

    // 2. MediaStore.Files (catches unindexed .opus/.ogg files in Downloads/Messaging folders)
    queryMediaStoreFiles(tracksArray, seenKeys)

    // 3. Common storage directories fallback (Music, Download, Documents, Podcasts, Audiobooks, Recordings)
    queryCommonStorageDirectories(tracksArray, seenKeys)

    return tracksArray
  }

  private fun queryMediaStoreAudio(tracksArray: JSONArray, seenKeys: MutableSet<String>) {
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
    val sortOrder = "${MediaStore.Audio.Media.DATE_ADDED} DESC"

    try {
      contentResolver
        .query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, projection, null, null, sortOrder)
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
            val rawPath = cursor.getString(dataCol) ?: ""
            val ext =
              displayName.substringAfterLast('.', rawPath.substringAfterLast('.', "")).lowercase()
            if (ext !in SUPPORTED_AUDIO_EXTS) continue

            val contentUri =
              ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id).toString()
            var durationMs = cursor.getLong(durCol)
            var title = cursor.getString(titleCol)?.takeIf { it.isNotBlank() } ?: ""
            var artist = cursor.getString(artistCol)?.takeIf { it.isNotBlank() && it != "<unknown>" } ?: ""
            var album = cursor.getString(albumCol)?.takeIf { it.isNotBlank() && it != "<unknown>" } ?: ""

            if (durationMs <= 0L) {
              val probed = probeWithMetadataRetriever(Uri.parse(contentUri))
              durationMs = probed.durationMs
              if (title.isBlank()) title = probed.title
              if (artist.isBlank()) artist = probed.artist
              if (album.isBlank()) album = probed.album
            }

            if (durationMs in 1 until MIN_DURATION_MS) continue

            val dedupKey = rawPath.ifBlank { contentUri }
            if (!seenKeys.add(dedupKey)) continue

            val albumId = cursor.getLong(albumIdCol)
            val folder =
              rawPath.substringBeforeLast('/', "").substringAfterLast('/', "ذاكرة الجهاز")

            tracksArray.put(
              buildTrackJson(
                id = "ms_$id",
                title = title.ifBlank { displayName.substringBeforeLast('.') },
                artist = artist.ifBlank { "فنان غير معروف" },
                album = album.ifBlank { "صوتيات الجهاز" },
                durationSec = durationMs / 1000.0,
                contentUri = contentUri,
                ext = ext,
                folder = folder.ifBlank { "ذاكرة الجهاز" },
                albumId = albumId,
              )
            )
          }
        }
    } catch (_: Exception) {
      // Continue to MediaStore.Files & directory scan
    }
  }

  private fun queryMediaStoreFiles(tracksArray: JSONArray, seenKeys: MutableSet<String>) {
    val filesUri = MediaStore.Files.getContentUri("external")
    val projection =
      arrayOf(
        MediaStore.Files.FileColumns._ID,
        MediaStore.Files.FileColumns.DISPLAY_NAME,
        MediaStore.Files.FileColumns.DATA,
        MediaStore.Files.FileColumns.TITLE,
      )
    val selection =
      "(" +
        "${MediaStore.Files.FileColumns.DISPLAY_NAME} LIKE '%.opus' OR " +
        "${MediaStore.Files.FileColumns.DISPLAY_NAME} LIKE '%.ogg' OR " +
        "${MediaStore.Files.FileColumns.DISPLAY_NAME} LIKE '%.mp3' OR " +
        "${MediaStore.Files.FileColumns.DISPLAY_NAME} LIKE '%.m4a' OR " +
        "${MediaStore.Files.FileColumns.DISPLAY_NAME} LIKE '%.wav' OR " +
        "${MediaStore.Files.FileColumns.DISPLAY_NAME} LIKE '%.flac'" +
        ")"

    try {
      contentResolver.query(filesUri, projection, selection, null, null)?.use { cursor ->
        val idCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns._ID)
        val nameCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.DISPLAY_NAME)
        val dataCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.DATA)
        val titleCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.TITLE)

        while (cursor.moveToNext()) {
          val id = cursor.getLong(idCol)
          val displayName = cursor.getString(nameCol) ?: ""
          val rawPath = cursor.getString(dataCol) ?: ""
          val ext =
            displayName.substringAfterLast('.', rawPath.substringAfterLast('.', "")).lowercase()
          if (ext !in SUPPORTED_AUDIO_EXTS) continue

          val contentUri = ContentUris.withAppendedId(filesUri, id).toString()
          val dedupKey = rawPath.ifBlank { contentUri }
          if (seenKeys.contains(dedupKey)) continue

          val probed = probeWithMetadataRetriever(Uri.parse(contentUri), rawPath)
          if (probed.durationMs in 1 until MIN_DURATION_MS) continue
          if (!seenKeys.add(dedupKey)) continue

          val fallbackTitle =
            cursor.getString(titleCol)?.takeIf { it.isNotBlank() }
              ?: displayName.substringBeforeLast('.')
          val folder =
            rawPath.substringBeforeLast('/', "").substringAfterLast('/', "ملفات الجهاز")

          tracksArray.put(
            buildTrackJson(
              id = "msf_$id",
              title = probed.title.ifBlank { fallbackTitle },
              artist = probed.artist.ifBlank { "فنان غير معروف" },
              album = probed.album.ifBlank { "صوتيات الجهاز" },
              durationSec = probed.durationMs / 1000.0,
              contentUri = contentUri,
              ext = ext,
              folder = folder.ifBlank { "ملفات الجهاز" },
              albumId = 0L,
            )
          )
        }
      }
    } catch (_: Exception) {
      // Continue to direct storage scan
    }
  }

  private fun queryCommonStorageDirectories(tracksArray: JSONArray, seenKeys: MutableSet<String>) {
    val roots = mutableListOf<File>()
    val extStorage = Environment.getExternalStorageDirectory()
    if (extStorage != null) {
      listOf(
          Environment.DIRECTORY_MUSIC,
          Environment.DIRECTORY_DOWNLOADS,
          Environment.DIRECTORY_DOCUMENTS,
          Environment.DIRECTORY_PODCASTS,
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) Environment.DIRECTORY_AUDIOBOOKS
          else "Audiobooks",
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) Environment.DIRECTORY_RECORDINGS
          else "Recordings",
          "Audio",
          "WhatsApp/Media/WhatsApp Audio",
          "Android/media/com.whatsapp/WhatsApp/Media/WhatsApp Audio",
          "Telegram/Telegram Audio",
        )
        .forEach { rel ->
          val dir = File(extStorage, rel)
          if (dir.exists() && dir.isDirectory && dir.canRead()) {
            roots.add(dir)
          }
        }
    }

    for (root in roots) {
      walkAudioDirectory(root, depth = 0, maxDepth = 4, tracksArray = tracksArray, seenKeys = seenKeys)
    }
  }

  private fun walkAudioDirectory(
    dir: File,
    depth: Int,
    maxDepth: Int,
    tracksArray: JSONArray,
    seenKeys: MutableSet<String>,
  ) {
    if (depth > maxDepth) return
    val children = dir.listFiles() ?: return
    for (child in children) {
      if (child.isDirectory) {
        if (!child.name.startsWith(".")) {
          walkAudioDirectory(child, depth + 1, maxDepth, tracksArray, seenKeys)
        }
      } else if (child.isFile && child.canRead()) {
        val ext = child.extension.lowercase()
        if (ext !in SUPPORTED_AUDIO_EXTS) continue
        val path = child.absolutePath
        if (seenKeys.contains(path)) continue

        val fileUri = Uri.fromFile(child)
        val probed = probeWithMetadataRetriever(fileUri, path)
        if (probed.durationMs in 1 until MIN_DURATION_MS) continue
        if (!seenKeys.add(path)) continue

        tracksArray.put(
          buildTrackJson(
            id = "fs_${path.hashCode().toUInt()}",
            title = probed.title.ifBlank { child.nameWithoutExtension },
            artist = probed.artist.ifBlank { "فنان غير معروف" },
            album = probed.album.ifBlank { child.parentFile?.name ?: "صوتيات الجهاز" },
            durationSec = probed.durationMs / 1000.0,
            contentUri = fileUri.toString(),
            ext = ext,
            folder = child.parentFile?.name ?: "ذاكرة الجهاز",
            albumId = 0L,
          )
        )
      }
    }
  }

  private data class ProbedAudioMeta(
    val title: String = "",
    val artist: String = "",
    val album: String = "",
    val durationMs: Long = 0L,
  )

  private fun probeWithMetadataRetriever(uri: Uri, filePath: String? = null): ProbedAudioMeta {
    val retriever = MediaMetadataRetriever()
    return try {
      if (!filePath.isNullOrBlank() && File(filePath).canRead()) {
        retriever.setDataSource(filePath)
      } else if (uri.scheme == "file" && uri.path != null) {
        retriever.setDataSource(uri.path)
      } else {
        retriever.setDataSource(this, uri)
      }
      val title = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE) ?: ""
      val artist = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST) ?: ""
      val album = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM) ?: ""
      val durMs =
        retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
          ?: 0L
      ProbedAudioMeta(title = title, artist = artist, album = album, durationMs = durMs)
    } catch (_: Exception) {
      ProbedAudioMeta()
    } finally {
      try {
        retriever.release()
      } catch (_: Exception) {}
    }
  }

  private fun buildTrackJson(
    id: String,
    title: String,
    artist: String,
    album: String,
    durationSec: Double,
    contentUri: String,
    ext: String,
    folder: String,
    albumId: Long,
  ): JSONObject {
    val encodedUri = Uri.encode(contentUri)
    return JSONObject()
      .put("id", id)
      .put("title", title)
      .put("artist", artist)
      .put("album", album)
      .put("duration", durationSec)
      .put("contentUri", contentUri)
      .put("format", ext)
      .put("folder", folder)
      .put("streamUrl", "$LOCAL_AUDIO_ORIGIN/stream?uri=$encodedUri&ext=$ext")
      .put("artUrl", "$LOCAL_AUDIO_ORIGIN/art?uri=$encodedUri&albumId=$albumId")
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
      MediaPlaybackService.setArtworkBase64(artworkDataUrl)

      // Do not launch a foreground service when nothing is playing and the service isn't running.
      if (!isPlaying && !MediaPlaybackService.isRunning) {
        return
      }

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
        }
      try {
        if (MediaPlaybackService.isRunning && MediaPlaybackService.isForegroundActive) {
          startService(intent)
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          ContextCompat.startForegroundService(this@MainActivity, intent)
        } else {
          startService(intent)
        }
      } catch (_: Exception) {
        // Ignore OS background foreground-service restrictions if triggered while backgrounded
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
      if (!this@MainActivity.hasAudioPermission()) {
        runOnUiThread { requestStartupPermissions() }
        return "[]"
      }
      triggerAsyncAudioScan()
      return lastScannedJson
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
                  isWebPageReady = true
                  onInjectInsets(topDp, bottomDp)
                  if (hasAudioPermission()) {
                    triggerAsyncAudioScan()
                  }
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
    if (!isAudioActivelyPlaying && MediaPlaybackService.isRunning) {
      try {
        stopService(Intent(this, MediaPlaybackService::class.java))
      } catch (_: Exception) {}
    }
    scanExecutor.shutdownNow()
    webViewRef?.destroy()
    webViewRef = null
    super.onDestroy()
  }
}
