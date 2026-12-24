import AVFoundation
import ExpoModulesCore

/// Makes a new file with only one part of a video. The picture and the sound are
/// written again, so nothing of what was cut off, and no place, stays in the file.
public class VideoCutModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VideoCut")

    AsyncFunction("cut") { (source: URL, from: Double, to: Double) async throws -> String in
      let film = AVURLAsset(url: source)
      let part = CMTimeRange(
        start: CMTime(seconds: from, preferredTimescale: 600),
        end: CMTime(seconds: to, preferredTimescale: 600)
      )
      let piece = AVMutableComposition()
      guard
        let picture = try await film.loadTracks(withMediaType: .video).first,
        let newPicture = piece.addMutableTrack(
          withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)
      else {
        throw VideoNotCut()
      }
      // One of the two can end a moment earlier than the other.
      let pictureRange = try await picture.load(.timeRange).intersection(part)
      try newPicture.insertTimeRange(pictureRange, of: picture, at: .zero)
      // Phones film sideways and note how to turn it.
      newPicture.preferredTransform = try await picture.load(.preferredTransform)
      if let sound = try await film.loadTracks(withMediaType: .audio).first,
        let newSound = piece.addMutableTrack(
          withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
      {
        let soundRange = try await sound.load(.timeRange).intersection(pictureRange)
        try newSound.insertTimeRange(
          soundRange, of: sound, at: soundRange.start - pictureRange.start)
      }

      guard
        let export = AVAssetExportSession(asset: piece, presetName: AVAssetExportPreset960x540)
      else {
        throw VideoNotCut()
      }
      let target = FileManager.default.temporaryDirectory
        .appendingPathComponent("\(UUID().uuidString).mp4")
      export.outputURL = target
      export.outputFileType = .mp4
      export.metadata = []
      // The description comes first in the file, so it can play before all of it is there.
      export.shouldOptimizeForNetworkUse = true
      await export.export()
      guard export.status == .completed else {
        throw export.error ?? VideoNotCut()
      }
      return target.absoluteString
    }
  }
}

internal final class VideoNotCut: Exception, @unchecked Sendable {
  override var reason: String {
    "The video could not be cut"
  }
}
