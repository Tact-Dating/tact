package dating.tact.videocut

import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID

/** The height of a video that was filmed upright. */
private const val HEIGHT = 960

/** Bits in a second, which makes about 10 MB in 30 seconds. */
private const val BIT_RATE = 2_500_000

private class VideoNotCut(cause: Throwable) : CodedException("The video could not be cut", cause)

/**
 * Makes a new file with only one part of a video. The picture is written again,
 * so nothing of what was cut off stays in the file.
 */
class VideoCutModule : Module() {
  @OptIn(UnstableApi::class)
  override fun definition() = ModuleDefinition {
    Name("VideoCut")

    AsyncFunction("cut") { source: Uri, from: Double, to: Double, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val part = MediaItem.ClippingConfiguration.Builder()
        .setStartPositionMs((from * 1000).toLong())
        .setEndPositionMs((to * 1000).toLong())
        .build()
      val film = MediaItem.Builder().setUri(source).setClippingConfiguration(part).build()
      val smaller = Effects(emptyList(), listOf(Presentation.createForHeight(HEIGHT)))
      val piece = EditedMediaItem.Builder(film).setEffects(smaller).build()
      val encoders = DefaultEncoderFactory.Builder(context)
        .setRequestedVideoEncoderSettings(
          VideoEncoderSettings.Builder().setBitrate(BIT_RATE).build()
        )
        .build()
      val target = File(context.cacheDir, "${UUID.randomUUID()}.mp4")
      Transformer.Builder(context)
        .setVideoMimeType(MimeTypes.VIDEO_H264)
        .setAudioMimeType(MimeTypes.AUDIO_AAC)
        .setEncoderFactory(encoders)
        .addListener(object : Transformer.Listener {
          override fun onCompleted(composition: Composition, exportResult: ExportResult) {
            promise.resolve(Uri.fromFile(target).toString())
          }

          override fun onError(
            composition: Composition,
            exportResult: ExportResult,
            exportException: ExportException
          ) {
            target.delete()
            promise.reject(VideoNotCut(exportException))
          }
        })
        .build()
        .start(piece, target.path)
      // The transformer has to be started where there is a loop, like the main thread.
    }.runOnQueue(Queues.MAIN)
  }
}
