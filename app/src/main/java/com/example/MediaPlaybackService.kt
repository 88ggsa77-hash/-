package com.example

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder
import android.util.Base64

import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicReference

class MediaPlaybackService : Service() {

  companion object {
    const val CHANNEL_ID = "sada_playback_channel"
    const val NOTIFICATION_ID = 1001

    const val ACTION_UPDATE = "com.example.sada.ACTION_UPDATE"
    const val ACTION_CMD_TOGGLE = "com.example.sada.CMD_TOGGLE"
    const val ACTION_CMD_NEXT = "com.example.sada.CMD_NEXT"
    const val ACTION_CMD_PREV = "com.example.sada.CMD_PREV"
    const val ACTION_CMD_STOP = "com.example.sada.CMD_STOP"

    const val BROADCAST_CONTROL = "com.example.sada.BROADCAST_CONTROL"
    const val EXTRA_CONTROL_CMD = "cmd"
    const val EXTRA_SEEK_MS = "seekMs"

    const val EXTRA_TITLE = "title"
    const val EXTRA_ARTIST = "artist"
    const val EXTRA_ALBUM = "album"
    const val EXTRA_DURATION_MS = "durationMs"
    const val EXTRA_POSITION_MS = "positionMs"
    const val EXTRA_SPEED = "speed"
    const val EXTRA_IS_PLAYING = "isPlaying"

    @Volatile var isRunning = false
    @Volatile var isForegroundActive = false
    private val pendingArtworkBase64 = AtomicReference<String?>("")

    fun setArtworkBase64(dataUrl: String?) {
      pendingArtworkBase64.set(dataUrl ?: "")
    }
  }

  private lateinit var mediaSession: MediaSession
  private val artworkExecutor = Executors.newSingleThreadExecutor()
  private var currentTitle = "صدى (Sada)"
  private var currentArtist = "مشغل موسيقى محلي"
  private var currentAlbum = ""
  private var currentDurationMs = 0L
  private var currentPositionMs = 0L
  private var currentSpeed = 1f
  private var isPlaying = false
  @Volatile private var currentArtwork: Bitmap? = null
  @Volatile private var lastArtworkHash = 0

  override fun onCreate() {
    super.onCreate()
    isRunning = true
    createNotificationChannel()
    mediaSession = MediaSession(this, "SadaMediaSession").apply {
      setCallback(
        object : MediaSession.Callback() {
          override fun onPlay() = dispatchCommand("play")
          override fun onPause() = dispatchCommand("pause")
          override fun onSkipToNext() = dispatchCommand("next")
          override fun onSkipToPrevious() = dispatchCommand("prev")
          override fun onStop() {
            dispatchCommand("pause")
            stopForegroundCompat()
            stopSelf()
          }
          override fun onSeekTo(pos: Long) = dispatchSeek(pos)
        }
      )
      isActive = true
    }
    // Satisfy Android's startForegroundService() contract immediately before onStartCommand runs.
    updateMediaSessionState()
    postForegroundNotification()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (!isForegroundActive) {
      postForegroundNotification()
    }

    when (intent?.action) {
      ACTION_UPDATE -> {
        currentTitle = intent.getStringExtra(EXTRA_TITLE) ?: currentTitle
        currentArtist = intent.getStringExtra(EXTRA_ARTIST) ?: currentArtist
        currentAlbum = intent.getStringExtra(EXTRA_ALBUM) ?: currentAlbum
        currentDurationMs = intent.getLongExtra(EXTRA_DURATION_MS, currentDurationMs)
        currentPositionMs = intent.getLongExtra(EXTRA_POSITION_MS, currentPositionMs)
        currentSpeed = intent.getFloatExtra(EXTRA_SPEED, currentSpeed)
        isPlaying = intent.getBooleanExtra(EXTRA_IS_PLAYING, isPlaying)

        updateMediaSessionState()
        postForegroundNotification()

        val artB64 = pendingArtworkBase64.get()
        if (!artB64.isNullOrBlank()) {
          val hash = artB64.hashCode()
          if (hash != lastArtworkHash) {
            lastArtworkHash = hash
            artworkExecutor.execute {
              val decoded = decodeScaledBitmap(artB64)
              if (decoded != null) {
                currentArtwork = decoded
                android.os.Handler(mainLooper).post {
                  if (isRunning) {
                    updateMediaSessionState()
                    postForegroundNotification()
                  }
                }
              }
            }
          }
        }
      }
      ACTION_CMD_TOGGLE -> dispatchCommand("toggle")
      ACTION_CMD_NEXT -> dispatchCommand("next")
      ACTION_CMD_PREV -> dispatchCommand("prev")
      ACTION_CMD_STOP -> {
        dispatchCommand("pause")
        stopForegroundCompat()
        stopSelf()
      }
      null -> {
        // Guard against unexpected null-intent restart
        stopForegroundCompat()
        stopSelf()
      }
    }
    return START_NOT_STICKY
  }

  private fun dispatchCommand(cmd: String) {
    val broadcast = Intent(BROADCAST_CONTROL).apply {
      setPackage(packageName)
      putExtra(EXTRA_CONTROL_CMD, cmd)
    }
    sendBroadcast(broadcast)
  }

  private fun dispatchSeek(posMs: Long) {
    val broadcast = Intent(BROADCAST_CONTROL).apply {
      setPackage(packageName)
      putExtra(EXTRA_CONTROL_CMD, "seek")
      putExtra(EXTRA_SEEK_MS, posMs)
    }
    sendBroadcast(broadcast)
  }

  private fun updateMediaSessionState() {
    val metadataBuilder =
      MediaMetadata.Builder()
        .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
        .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist)
        .putString(MediaMetadata.METADATA_KEY_ALBUM, currentAlbum)
        .putLong(MediaMetadata.METADATA_KEY_DURATION, currentDurationMs)

    currentArtwork?.let {
      metadataBuilder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, it)
    }
    mediaSession.setMetadata(metadataBuilder.build())

    val actions =
      PlaybackState.ACTION_PLAY or
        PlaybackState.ACTION_PAUSE or
        PlaybackState.ACTION_PLAY_PAUSE or
        PlaybackState.ACTION_SKIP_TO_NEXT or
        PlaybackState.ACTION_SKIP_TO_PREVIOUS or
        PlaybackState.ACTION_SEEK_TO or
        PlaybackState.ACTION_STOP

    val stateCode = if (isPlaying) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED
    val state =
      PlaybackState.Builder()
        .setActions(actions)
        .setState(stateCode, currentPositionMs, if (isPlaying) currentSpeed else 0f)
        .build()
    mediaSession.setPlaybackState(state)
  }

  private fun postForegroundNotification() {
    val openIntent =
      Intent(this, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
    val openPendingIntent =
      PendingIntent.getActivity(
        this,
        0,
        openIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )

    val prevPending = servicePendingIntent(1, ACTION_CMD_PREV)
    val togglePending = servicePendingIntent(2, ACTION_CMD_TOGGLE)
    val nextPending = servicePendingIntent(3, ACTION_CMD_NEXT)

    val playPauseIcon =
      if (isPlaying) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play
    val playPauseLabel = if (isPlaying) "إيقاف مؤقت" else "تشغيل"

    val builder =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Notification.Builder(this, CHANNEL_ID)
      } else {
        @Suppress("DEPRECATION") Notification.Builder(this)
      }

    builder
      .setContentTitle(currentTitle)
      .setContentText(currentArtist)
      .setSubText(currentAlbum.ifBlank { "صدى" })
      .setSmallIcon(R.drawable.ic_stat_sada)
      .setLargeIcon(currentArtwork)
      .setContentIntent(openPendingIntent)
      .setOngoing(isPlaying)
      .setOnlyAlertOnce(true)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .addAction(
        Notification.Action.Builder(android.R.drawable.ic_media_previous, "السابق", prevPending)
          .build()
      )
      .addAction(
        Notification.Action.Builder(playPauseIcon, playPauseLabel, togglePending).build()
      )
      .addAction(
        Notification.Action.Builder(android.R.drawable.ic_media_next, "التالي", nextPending).build()
      )
      .setStyle(
        Notification.MediaStyle()
          .setMediaSession(mediaSession.sessionToken)
          .setShowActionsInCompactView(0, 1, 2)
      )

    val notification = builder.build()
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(
          NOTIFICATION_ID,
          notification,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK,
        )
      } else {
        startForeground(NOTIFICATION_ID, notification)
      }
      isForegroundActive = true
    } catch (_: Exception) {
      isForegroundActive = false
    }
  }

  private fun servicePendingIntent(reqCode: Int, action: String): PendingIntent {
    val intent = Intent(this, MediaPlaybackService::class.java).setAction(action)
    return PendingIntent.getService(
      this,
      reqCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun decodeScaledBitmap(raw: String): Bitmap? {
    return try {
      val clean = raw.substringAfter("base64,", raw)
      val bytes = Base64.decode(clean, Base64.DEFAULT)
      val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
      var sample = 1
      while (opts.outWidth / sample > 256 || opts.outHeight / sample > 256) {
        sample *= 2
      }
      val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sample }
      BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts)
    } catch (_: Exception) {
      null
    }
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel =
        NotificationChannel(
            CHANNEL_ID,
            "تشغيل الموسيقى",
            NotificationManager.IMPORTANCE_LOW,
          )
          .apply {
            description = "عناصر التحكم بتشغيل الموسيقى في الخلفية وشاشة القفل"
            setShowBadge(false)
          }
      val nm = getSystemService(NotificationManager::class.java)
      nm?.createNotificationChannel(channel)
    }
  }

  private fun stopForegroundCompat() {
    isForegroundActive = false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION") stopForeground(true)
    }
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    if (!isPlaying) {
      stopForegroundCompat()
      stopSelf()
    }
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    isRunning = false
    isForegroundActive = false
    artworkExecutor.shutdownNow()
    mediaSession.release()
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null
}
