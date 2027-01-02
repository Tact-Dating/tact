#if canImport(MediaIntelligence)
  import Foundation
  import MediaIntelligence

  /// Lets Apple's tool sort the faces by person. It gives no score, only which faces belong together.
  @available(iOS 27.0, *)
  internal struct FaceComparison {
    let folder: URL

    func compare(looks: [URL], photos: [Marked]) async throws -> [Bool]? {
      // The tool wants a folder to itself.
      let index = folder.appendingPathComponent("index", isDirectory: true)
      let cuts = folder.appendingPathComponent("cuts", isDirectory: true)
      let result: [Bool]?
      do {
        for made in [index, cuts] {
          try FileManager.default.createDirectory(at: made, withIntermediateDirectories: true)
        }
        result = try await sort(looks: looks, photos: photos, index: index, cuts: cuts)
      } catch {
        await forget(index: index, cuts: cuts)
        throw error
      }
      await forget(index: index, cuts: cuts)
      return result
    }

    private func sort(
      looks: [URL], photos: [Marked], index: URL, cuts: URL
    ) async throws -> [Bool]? {
      var assets: [MediaIntelligenceImageAsset] = []
      func add(_ face: CGRect, of image: CGImage, as name: String) throws {
        let file = cuts.appendingPathComponent("\(name).jpg")
        try Picture.cut(face, from: image, to: file)
        assets.append(MediaIntelligenceImageAsset(id: .init(name), kind: .url(file)))
      }

      for (number, look) in looks.enumerated() {
        let image = try Picture.load(look)
        // Whoever is closest to the camera did the moves.
        if let face = try Picture.faces(in: image).first {
          try add(face, of: image, as: "look-\(number)")
        }
      }
      // One look is enough only if it is a photo that matched before.
      let least = min(2, looks.count)
      guard !looks.isEmpty, assets.count >= least else { return nil }
      for (number, photo) in photos.enumerated() {
        try add(photo.face.rect, of: Picture.load(photo.uri), as: "photo-\(number)")
      }

      let analyzer = try FaceGroupAnalyzer(workingDirectory: index)
      for try await _ in try await analyzer.insertOrUpdateAssets(assets) {}
      try await analyzer.update()

      var largest: [String: FaceGroupAnalyzer.Face] = [:]
      for try await face in analyzer.allFaces {
        let name = face.assetID.rawValue
        if let known = largest[name], size(known) >= size(face) { continue }
        largest[name] = face
      }

      // A head that is turned away can stay without a person. Two different people can't be right.
      let seen = looks.indices.compactMap { largest["look-\($0)"]?.entityID }
      guard seen.count >= least, let person = seen.first, seen.allSatisfy({ $0 == person }) else {
        return nil
      }
      return photos.indices.map { largest["photo-\($0)"]?.entityID == person }
    }

    private func size(_ face: FaceGroupAnalyzer.Face) -> CGFloat {
      face.bounds.width * face.bounds.height
    }

    /// The numbers of a face must not outlive the comparison, also when it failed.
    private func forget(index: URL, cuts: URL) async {
      try? await FaceGroupAnalyzer.purge(workingDirectory: index)
      for old in [index, cuts] {
        try? FileManager.default.removeItem(at: old)
      }
    }
  }
#endif
