import ExpoModulesCore
import Vision

/// Compares photos with looks into the camera, only on this phone.
public class SameFaceModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SameFace")

    Constant("isSupported") { () -> Bool in
      #if canImport(MediaIntelligence)
        if #available(iOS 27.0, *) { return true }
      #endif
      return false
    }

    AsyncFunction("findFaces") { (picture: URL) throws -> Seen in
      let image = try Picture.load(picture)
      let seen = Seen()
      seen.width = image.width
      seen.height = image.height
      seen.faces = try Picture.faces(in: image).map(Box.init(of:))
      return seen
    }

    AsyncFunction("compare") {
      (looks: [URL], photos: [Marked], folder: URL) async throws -> [Bool]? in
      #if canImport(MediaIntelligence)
        if #available(iOS 27.0, *) {
          return try await FaceComparison(folder: folder).compare(looks: looks, photos: photos)
        }
      #endif
      throw FacesNotCompared()
    }
  }
}

/// Where a face is, as parts of the picture, measured from its top left corner.
internal struct Box: Record {
  @Field var x: Double = 0
  @Field var y: Double = 0
  @Field var width: Double = 0
  @Field var height: Double = 0

  init() {}

  init(of rect: CGRect) {
    x = rect.minX
    y = rect.minY
    width = rect.width
    height = rect.height
  }

  var rect: CGRect {
    CGRect(x: x, y: y, width: width, height: height)
  }
}

internal struct Seen: Record {
  @Field var width: Int = 0
  @Field var height: Int = 0
  @Field var faces: [Box] = []
}

/// A photo, and which face in it is the one to look at.
internal struct Marked: Record {
  @Field var uri: URL = URL(fileURLWithPath: "/")
  @Field var face: Box = Box()
}

internal final class FacesNotCompared: Exception, @unchecked Sendable {
  override var reason: String {
    "The faces could not be compared"
  }
}
