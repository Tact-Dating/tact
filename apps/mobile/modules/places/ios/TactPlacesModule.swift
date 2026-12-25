import CoreLocation
import ExpoModulesCore
import MapKit

/// Finds places to meet with Apple's map, which costs nothing and needs no key.
public final class TactPlacesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TactPlaces")

    AsyncFunction("find") {
      (text: String, latitude: Double, longitude: Double) async throws -> [FoundPlace] in
      try await find(text, near: CLLocationCoordinate2D(latitude: latitude, longitude: longitude))
    }

    /// Null when nobody knows a name for it.
    AsyncFunction("nameAt") { (latitude: Double, longitude: Double) async -> String? in
      await nameAt(CLLocationCoordinate2D(latitude: latitude, longitude: longitude))
    }
  }
}

internal struct FoundPlace: Record, @unchecked Sendable {
  @Field var name: String = ""
  /// The street and the city. Can be empty.
  @Field var address: String = ""
  @Field var latitude: Double = 0
  @Field var longitude: Double = 0
}

/// In meters. Places farther away come later, but they do come.
private let around: CLLocationDistance = 40_000

/// A pin that is this close to a café means the café.
private let closeBy: CLLocationDistance = 35

@MainActor
private func find(_ text: String, near center: CLLocationCoordinate2D) async throws -> [FoundPlace]
{
  let request = MKLocalSearch.Request()
  request.naturalLanguageQuery = text
  request.region = MKCoordinateRegion(
    center: center, latitudinalMeters: around, longitudinalMeters: around)
  do {
    let answer = try await MKLocalSearch(request: request).start()
    return answer.mapItems.prefix(8).map { item in
      let place = FoundPlace()
      place.address = address(of: item.placemark)
      place.name = item.name ?? place.address
      place.latitude = item.placemark.coordinate.latitude
      place.longitude = item.placemark.coordinate.longitude
      return place
    }
  } catch let error as MKError where error.code == .placemarkNotFound {
    return []
  }
}

@MainActor
private func nameAt(_ spot: CLLocationCoordinate2D) async -> String? {
  let here = CLLocation(latitude: spot.latitude, longitude: spot.longitude)
  let request = MKLocalPointsOfInterestRequest(center: spot, radius: closeBy)
  let places = try? await MKLocalSearch(request: request).start()
  let distance = { (item: MKMapItem) in
    item.placemark.location?.distance(from: here) ?? .infinity
  }
  let nearest = places?.mapItems.min { distance($0) < distance($1) }
  if let name = nearest?.name { return name }

  let marks = try? await CLGeocoder().reverseGeocodeLocation(here)
  guard let mark = marks?.first else { return nil }
  return street(of: mark) ?? mark.name
}

private func street(of mark: CLPlacemark) -> String? {
  guard let street = mark.thoroughfare else { return nil }
  return [street, mark.subThoroughfare].compactMap { $0 }.joined(separator: " ")
}

private func address(of mark: CLPlacemark) -> String {
  [street(of: mark), mark.locality].compactMap { $0 }.joined(separator: ", ")
}
