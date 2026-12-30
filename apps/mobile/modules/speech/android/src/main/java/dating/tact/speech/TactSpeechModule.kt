package dating.tact.speech

import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** One of the files for TinyASR. The app then loads them again. */
private class SpeechFileNotRead :
  CodedException("A file for writing down speech could not be used", null)

private class PhoneTooOld(cause: Throwable) :
  CodedException("This phone can't write down speech", cause)

/**
 * Turns what is said in a sound file into words, with TinyASR and files that our app has loaded.
 * All of it happens on the phone. There is no `writeDown` here, unlike on iPhones.
 */
class TactSpeechModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("TactSpeech")

    AsyncFunction("unpack") { from: Uri, to: Uri ->
      onNewPhones { if (!Heard.unpack(pathOf(from), pathOf(to))) throw SpeechFileNotRead() }
    }

    // Null when nobody speaks, or it's clearly none of these languages.
    AsyncFunction("findLanguage") {
        source: Uri, finder: Uri, voices: Uri, languages: List<String>, likely: List<String> ->
      onNewPhones {
        val sound = samplesOf(context, source)
        val found =
          Heard.findLanguage(
            pathOf(finder),
            pathOf(voices),
            languages.joinToString(","),
            likely.joinToString(","),
            sound
          ) ?: throw SpeechFileNotRead()
        found.ifEmpty { null }
      }
    }

    // The words with their times, as JSON.
    AsyncFunction("writeDownWith") { source: Uri, pack: Uri, voices: Uri, language: String ->
      onNewPhones {
        val sound = samplesOf(context, source)
        val words = Heard.writeDown(pathOf(pack), pathOf(voices), language, sound)
          ?: throw SpeechFileNotRead()
        String(words, Charsets.UTF_8)
      }
    }
  }

  private fun pathOf(file: Uri) = file.path ?: throw SpeechFileNotRead()

  /** The library is there only for phones with 64 bits. */
  private fun <A> onNewPhones(work: () -> A): A =
    try {
      work()
    } catch (error: LinkageError) {
      throw PhoneTooOld(error)
    }
}
