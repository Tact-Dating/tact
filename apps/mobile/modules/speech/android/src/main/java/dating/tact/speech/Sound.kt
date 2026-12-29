package dating.tact.speech

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import java.nio.ByteOrder

internal class SoundNotRead(cause: Throwable? = null) :
  CodedException("The sound could not be read", cause)

/** In microseconds. */
private const val WAIT = 10_000L

/** The sound of a file as TinyASR wants it: one channel, 16000 samples a second. */
internal fun samplesOf(context: Context, source: Uri): FloatArray {
  val extractor = MediaExtractor()
  try {
    extractor.setDataSource(context, source, null)
    val track = (0 until extractor.trackCount).firstOrNull {
      typeOf(extractor.getTrackFormat(it)).startsWith("audio/")
    } ?: return FloatArray(0)
    extractor.selectTrack(track)
    return decode(extractor, extractor.getTrackFormat(track))
  } catch (error: CodedException) {
    throw error
  } catch (error: Exception) {
    throw SoundNotRead(error)
  } finally {
    extractor.release()
  }
}

private fun typeOf(format: MediaFormat) = format.getString(MediaFormat.KEY_MIME) ?: ""

private fun decode(extractor: MediaExtractor, format: MediaFormat): FloatArray {
  val decoder = MediaCodec.createDecoderByType(typeOf(format))
  try {
    decoder.configure(format, null, null, 0)
    decoder.start()
    val info = MediaCodec.BufferInfo()
    var all = ShortArray(1 shl 18)
    var length = 0
    var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
    var rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
    var allIn = false
    while (true) {
      if (!allIn) {
        val at = decoder.dequeueInputBuffer(WAIT)
        if (at >= 0) {
          val size = extractor.readSampleData(decoder.getInputBuffer(at)!!, 0)
          allIn = size < 0
          if (allIn) {
            decoder.queueInputBuffer(at, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
          } else {
            decoder.queueInputBuffer(at, 0, size, extractor.sampleTime, 0)
            extractor.advance()
          }
        }
      }
      val at = decoder.dequeueOutputBuffer(info, WAIT)
      if (at == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
        // What comes out can differ from what the file says.
        val made = decoder.outputFormat
        channels = made.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
        rate = made.getInteger(MediaFormat.KEY_SAMPLE_RATE)
        val kind =
          if (made.containsKey(MediaFormat.KEY_PCM_ENCODING)) {
            made.getInteger(MediaFormat.KEY_PCM_ENCODING)
          } else {
            AudioFormat.ENCODING_PCM_16BIT
          }
        if (kind != AudioFormat.ENCODING_PCM_16BIT) throw SoundNotRead()
      }
      if (at < 0) continue
      if (info.size > 0) {
        val buffer = decoder.getOutputBuffer(at)!!
        buffer.position(info.offset).limit(info.offset + info.size)
        val some = buffer.slice().order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
        val more = some.remaining()
        if (length + more > all.size) all = all.copyOf(maxOf(all.size * 2, length + more))
        some.get(all, length, more)
        length += more
      }
      decoder.releaseOutputBuffer(at, false)
      if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
    }
    return Heard.resample(all, length, channels, rate) ?: throw SoundNotRead()
  } finally {
    decoder.release()
  }
}
