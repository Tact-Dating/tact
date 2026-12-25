import AVFoundation
import ExpoModulesCore
import Speech

/// Turns what is said in a sound or video file into words. All of it happens on
/// the phone. The first time, iOS loads what it needs for a language from Apple.
public class TactSpeechModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TactSpeech")

    /// Null when this phone can't do it in this language.
    AsyncFunction("writeDown") { (source: URL, language: String) async throws -> [Piece]? in
      guard #available(iOS 26.0, *),
        let listener = await Listener(language: Locale(identifier: language))
      else {
        return nil
      }
      guard let sound = try await soundOnly(of: source) else { return [] }
      defer { try? FileManager.default.removeItem(at: sound) }
      return try await listener.pieces(of: sound)
    }
  }
}

/// A word or a few, with the spaces around them.
internal struct Piece: Record, @unchecked Sendable {
  @Field var text: String = ""
  /// In seconds. Null when iOS doesn't say.
  @Field var from: Double?
  @Field var to: Double?
  /// From 0 to 1. Null when iOS doesn't say.
  @Field var sure: Double?
}

internal final class SoundNotRead: Exception, @unchecked Sendable {
  override var reason: String {
    "The sound could not be read"
  }
}

/// Speech is only read from sound files, so a video gives its sound first.
/// Null when it has none.
private func soundOnly(of source: URL) async throws -> URL? {
  let film = AVURLAsset(url: source)
  guard try await !film.loadTracks(withMediaType: .audio).isEmpty else { return nil }
  guard
    let export = AVAssetExportSession(asset: film, presetName: AVAssetExportPresetAppleM4A)
  else {
    throw SoundNotRead()
  }
  let target = FileManager.default.temporaryDirectory
    .appendingPathComponent("\(UUID().uuidString).m4a")
  export.outputURL = target
  export.outputFileType = .m4a
  await export.export()
  guard export.status == .completed else {
    throw export.error ?? SoundNotRead()
  }
  return target
}

/// The better of the two that iOS has. It knows few languages, for example no
/// Polish. The other one is what the keyboard uses, and knows more.
@available(iOS 26.0, *)
private enum Listener {
  case transcriber(SpeechTranscriber)
  case dictation(DictationTranscriber)

  init?(language: Locale) async {
    if SpeechTranscriber.isAvailable,
      let locale = await SpeechTranscriber.supportedLocale(equivalentTo: language)
    {
      self = .transcriber(
        SpeechTranscriber(
          locale: locale,
          transcriptionOptions: [],
          reportingOptions: [],
          attributeOptions: [.audioTimeRange, .transcriptionConfidence]
        ))
    } else if let locale = await DictationTranscriber.supportedLocale(equivalentTo: language) {
      self = .dictation(
        DictationTranscriber(
          locale: locale,
          contentHints: [],
          transcriptionOptions: [.punctuation],
          reportingOptions: [],
          attributeOptions: [.audioTimeRange, .transcriptionConfidence]
        ))
    } else {
      return nil
    }
  }

  private var module: any SpeechModule {
    switch self {
    case .transcriber(let transcriber): transcriber
    case .dictation(let dictation): dictation
    }
  }

  private func heard() async throws -> [Piece] {
    var pieces: [Piece] = []
    switch self {
    case .transcriber(let transcriber):
      for try await result in transcriber.results where result.isFinal {
        pieces += read(result.text)
      }
    case .dictation(let dictation):
      for try await result in dictation.results where result.isFinal {
        pieces += read(result.text)
      }
    }
    return pieces
  }

  func pieces(of sound: URL) async throws -> [Piece] {
    if let request = try await AssetInventory.assetInstallationRequest(supporting: [module]) {
      try await request.downloadAndInstall()
    }
    let analyzer = SpeechAnalyzer(modules: [module])
    async let pieces = heard()
    do {
      let file = try AVAudioFile(forReading: sound)
      if let end = try await analyzer.analyzeSequence(from: file) {
        try await analyzer.finalizeAndFinish(through: end)
      } else {
        await analyzer.cancelAndFinishNow()
      }
      return try await pieces
    } catch {
      // Otherwise the words are waited for without an end.
      await analyzer.cancelAndFinishNow()
      throw error
    }
  }
}

@available(iOS 26.0, *)
private func read(_ text: AttributedString) -> [Piece] {
  text.runs.map { run in
    let piece = Piece()
    piece.text = String(text[run.range].characters)
    piece.from = run.audioTimeRange?.start.seconds
    piece.to = run.audioTimeRange?.end.seconds
    piece.sure = run.transcriptionConfidence
    return piece
  }
}
