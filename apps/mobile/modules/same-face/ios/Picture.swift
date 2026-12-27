import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
import Vision

/// Reads pictures, finds where faces are, and cuts one of them out.
internal enum Picture {
  /// Larger ones only take longer.
  private static let largestSide = 2048
  /// How much of the picture around a face stays, as a part of the face's size.
  private static let margin = 0.6

  /// The way up that people see it, which cameras only note in the file.
  static func load(_ file: URL) throws -> CGImage {
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: largestSide,
    ]
    guard
      let source = CGImageSourceCreateWithURL(file as CFURL, nil),
      let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
    else {
      throw FacesNotCompared()
    }
    return image
  }

  /// Only where they are, as parts of the picture from its top left corner. The largest comes first.
  static func faces(in image: CGImage) throws -> [CGRect] {
    let request = VNDetectFaceRectanglesRequest()
    try VNImageRequestHandler(cgImage: image).perform([request])
    return (request.results ?? [])
      .map { face in
        // Vision measures from the bottom.
        let box = face.boundingBox
        return CGRect(x: box.minX, y: 1 - box.maxY, width: box.width, height: box.height)
      }
      .sorted { $0.width * $0.height > $1.width * $1.height }
  }

  /// Stores a picture with this one face. All the others are painted over.
  static func cut(_ face: CGRect, from image: CGImage, to file: URL) throws {
    let whole = CGRect(x: 0, y: 0, width: image.width, height: image.height)
    let toPixels = CGAffineTransform(scaleX: whole.width, y: whole.height)
    let wanted = face.applying(toPixels)
    let part = wanted
      .insetBy(dx: -wanted.width * margin, dy: -wanted.height * margin)
      .intersection(whole)
      .integral
    guard
      !part.isEmpty,
      let canvas = CGContext(
        data: nil, width: Int(part.width), height: Int(part.height), bitsPerComponent: 8,
        bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else {
      throw FacesNotCompared()
    }

    // The canvas counts from the bottom, the boxes from the top.
    func place(_ box: CGRect) -> CGRect {
      CGRect(
        x: box.minX - part.minX, y: part.maxY - box.maxY, width: box.width, height: box.height)
    }
    canvas.draw(image, in: place(whole))
    canvas.setFillColor(CGColor(gray: 0.5, alpha: 1))
    for other in try faces(in: image) where !isSame(other, face) {
      let box = other.applying(toPixels)
      canvas.fill(place(box.insetBy(dx: -box.width * 0.15, dy: -box.height * 0.15)))
    }
    // Someone close by must not cover the face itself.
    canvas.clip(to: place(wanted))
    canvas.draw(image, in: place(whole))

    guard
      let result = canvas.makeImage(),
      let target = CGImageDestinationCreateWithURL(
        file as CFURL, UTType.jpeg.identifier as CFString, 1, nil)
    else {
      throw FacesNotCompared()
    }
    let quality = [kCGImageDestinationLossyCompressionQuality: 0.95]
    CGImageDestinationAddImage(target, result, quality as CFDictionary)
    guard CGImageDestinationFinalize(target) else {
      throw FacesNotCompared()
    }
  }

  /// Two boxes around one face, if they share more than half of what they cover together.
  private static func isSame(_ one: CGRect, _ other: CGRect) -> Bool {
    let shared = one.intersection(other)
    guard !shared.isNull else { return false }
    let both = shared.width * shared.height
    return both > (one.width * one.height + other.width * other.height - both) / 2
  }
}
