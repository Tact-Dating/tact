import AVFoundation
import ExpoModulesCore
import Speech

/// Turns what is said in a sound or video file into words. All of it happens on
/// the phone. `writeDown` uses Apple's recognizers, and the first time iOS loads
/// what they need for a language from Apple. The others use TinyASR, with files
/// that our app has loaded.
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

    AsyncFunction("unpack") { (from: URL, to: URL) async throws in
      try await aside {
        guard tact_unpack(from.path, to.path) == 1 else { throw SpeechFileNotRead() }
      }
    }

    /// Null when nobody speaks, or it's clearly none of these languages.
    AsyncFunction("findLanguage") {
      (source: URL, finder: URL, voices: URL, languages: [String], likely: [String])
        async throws -> String? in
      let sound = try await samples(of: source)
      return try await aside {
        var found = [CChar](repeating: 0, count: 32)
        let answer = tact_find_language(
          finder.path, voices.path, languages.joined(separator: ","),
          likely.joined(separator: ","), sound, sound.count, &found)
        guard answer >= 0 else { throw SpeechFileNotRead() }
        return answer == 0 ? nil : String(cString: found)
      }
    }

    /// The words with their times, as JSON.
    AsyncFunction("writeDownWith") {
      (source: URL, pack: URL, voices: URL, language: String) async throws -> String in
      let sound = try await samples(of: source)
      return try await aside {
        guard
          let words = tact_write_down(pack.path, voices.path, language, sound, sound.count)
        else {
          throw SpeechFileNotRead()
        }
        defer { free(words) }
        return String(cString: words)
      }
    }
  }
}

/// Runs work that takes long where nothing else waits for it.
private func aside<A: Sendable>(_ work: @escaping @Sendable () throws -> A) async throws -> A {
  try await withCheckedThrowingContinuation { continuation in
    DispatchQueue.global(qos: .userInitiated).async {
      continuation.resume(with: Result { try work() })
    }
  }
}

/// The sound of a file as TinyASR wants it: one channel, 16000 samples a second.
private func samples(of source: URL) async throws -> [Float] {
  let film = AVURLAsset(url: source)
  guard let track = try await film.loadTracks(withMediaType: .audio).first else { return [] }
  let reader = try AVAssetReader(asset: film)
  let output = AVAssetReaderTrackOutput(
    track: track,
    outputSettings: [
      AVFormatIDKey: kAudioFormatLinearPCM,
      AVSampleRateKey: 16000,
      AVNumberOfChannelsKey: 1,
      AVLinearPCMBitDepthKey: 32,
      AVLinearPCMIsFloatKey: true,
      AVLinearPCMIsBigEndianKey: false,
      AVLinearPCMIsNonInterleaved: false,
    ])
  guard reader.canAdd(output) else { throw SoundNotRead() }
  reader.add(output)
  guard reader.startReading() else { throw reader.error ?? SoundNotRead() }
  var all: [Float] = []
  while let buffer = output.copyNextSampleBuffer() {
    guard let block = CMSampleBufferGetDataBuffer(buffer) else { continue }
    let length = CMBlockBufferGetDataLength(block)
    var some = [Float](repeating: 0, count: length / MemoryLayout<Float>.size)
    let copied = some.withUnsafeMutableBytes { bytes in
      bytes.baseAddress.map {
        CMBlockBufferCopyDataBytes(
          block, atOffset: 0, dataLength: bytes.count, destination: $0)
      } ?? kCMBlockBufferNoErr
    }
    guard copied == kCMBlockBufferNoErr else { throw SoundNotRead() }
    all += some
  }
  guard reader.status == .completed else { throw reader.error ?? SoundNotRead() }
  return all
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

/// One of the files for TinyASR. The app then loads them again.
internal final class SpeechFileNotRead: Exception, @unchecked Sendable {
  override var reason: String {
    "A file for writing down speech could not be used"
  }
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
