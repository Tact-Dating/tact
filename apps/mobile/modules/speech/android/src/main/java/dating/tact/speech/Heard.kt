package dating.tact.speech

/** What heard.c does, by way of bridge.c. */
internal object Heard {
  init {
    System.loadLibrary("tactspeech")
  }

  external fun unpack(from: String, to: String): Boolean

  external fun resample(sound: ShortArray, length: Int, channels: Int, rate: Int): FloatArray?

  external fun findLanguage(
    finder: String,
    voices: String,
    languages: String,
    likely: String,
    sound: FloatArray
  ): String?

  external fun writeDown(
    pack: String,
    voices: String,
    language: String,
    sound: FloatArray
  ): ByteArray?
}
