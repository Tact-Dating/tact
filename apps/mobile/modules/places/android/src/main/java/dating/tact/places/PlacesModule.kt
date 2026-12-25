package dating.tact.places

import android.location.Address
import android.location.Geocoder
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** In degrees, about 20 kilometers each way in Europe. */
private const val NORTH = 0.18
private const val EAST = 0.3

private const val MOST = 8

/**
 * Finds places to meet with what the phone itself knows. That costs nothing, but it knows streets
 * better than cafés. So the app asks our server first, see src/places/findPlaces.ts.
 */
class PlacesModule : Module() {
  private val geocoder: Geocoder?
    get() {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      return if (Geocoder.isPresent()) Geocoder(context) else null
    }

  // These wait for the network. Newer phones have others that don't, but functions here never
  // run on the main thread.
  @Suppress("DEPRECATION")
  override fun definition() = ModuleDefinition {
    Name("TactPlaces")

    AsyncFunction("find") { text: String, latitude: Double, longitude: Double ->
      val near = geocoder?.getFromLocationName(
        text, MOST, latitude - NORTH, longitude - EAST, latitude + NORTH, longitude + EAST
      )
      val found = if (near.isNullOrEmpty()) geocoder?.getFromLocationName(text, MOST) else near
      found.orEmpty().map { place ->
        mapOf(
          "name" to (nameOf(place) ?: text),
          "address" to listOfNotNull(streetOf(place), place.locality).joinToString(", "),
          "latitude" to place.latitude,
          "longitude" to place.longitude
        )
      }
    }

    /** Null when nobody knows a name for it. */
    AsyncFunction("nameAt") { latitude: Double, longitude: Double ->
      geocoder?.getFromLocation(latitude, longitude, 1)?.firstOrNull()?.let {
        streetOf(it) ?: nameOf(it)
      }
    }
  }
}

private fun streetOf(place: Address): String? {
  val street = place.thoroughfare ?: return null
  return listOfNotNull(street, place.subThoroughfare).joinToString(" ")
}

/** For an address, Android says only the number of the house here. */
private fun nameOf(place: Address): String? {
  val name = place.featureName
  return if (name == null || name == place.subThoroughfare) streetOf(place) else name
}
