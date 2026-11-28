package com.example

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color as AndroidColor
import android.net.Uri
import android.os.Build
import android.os.Bundle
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
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.example.ui.theme.MyApplicationTheme
import java.io.IOException

class MainActivity : ComponentActivity() {

  companion object {
    private const val LOCAL_HOST = "sada.app"
    private const val LOCAL_ORIGIN = "https://$LOCAL_HOST"
    private const val START_URL = "$LOCAL_ORIGIN/index.html"
  }

  private var webViewRef: WebView? = null
  private var filePathCallback: ValueCallback<Array<Uri>>? = null
  private var isAudioActivelyPlaying = false
  private var hasRequestedNotifPermission = false

  private val multiDocLauncher =
    registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
      val cb = filePathCallback
      filePathCallback = null
      if (cb != null) {
        if (uris.isNullOrEmpty()) {
          cb.onReceiveValue(null)
        } else {
          cb.onReceiveValue(uris.toTypedArray())
        }
      }
    }

  private val notificationPermissionLauncher =
    registerForActivityResult(ActivityResultContracts.RequestPermission()) { _ -> }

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

  private fun configureServiceWorkerInterception() {
    val swController = ServiceWorkerController.getInstance()
    swController.setServiceWorkerClient(
      object : ServiceWorkerClient() {
        override fun shouldInterceptRequest(request: WebResourceRequest): WebResourceResponse? {
          return interceptLocalAsset(request.url)
        }
      }
    )
  }

  private fun interceptLocalAsset(uri: Uri): WebResourceResponse? {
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

  private fun requestNotificationPermissionIfNeeded() {
    if (hasRequestedNotifPermission) return
    hasRequestedNotifPermission = true
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted =
        ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) ==
          PackageManager.PERMISSION_GRANTED
      if (!granted) {
        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
      }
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
      if (isPlaying) {
        runOnUiThread { requestNotificationPermissionIfNeeded() }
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
          putExtra(MediaPlaybackService.EXTRA_ARTWORK_B64, artworkDataUrl)
        }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        ContextCompat.startForegroundService(this@MainActivity, intent)
      } else {
        startService(intent)
      }
    }

    @JavascriptInterface
    fun requestNotifications() {
      runOnUiThread { requestNotificationPermissionIfNeeded() }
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
    val layoutDirection = LocalLayoutDirection.current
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

    DisposableEffect(Unit) {
      onDispose {
        webViewRef = null
      }
    }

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
                  return interceptLocalAsset(request.url)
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
                  return try {
                    multiDocLauncher.launch(
                      arrayOf(
                        "audio/*",
                        "application/ogg",
                        "application/octet-stream",
                        "text/plain",
                        "*/*",
                      )
                    )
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
    // Keep WebView timers and Web Audio / <audio> running when backgrounded during playback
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
