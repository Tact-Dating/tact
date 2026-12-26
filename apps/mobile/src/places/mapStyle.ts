import type { MapProps } from "@maplibre/maplibre-react-native"
import { colors } from "../ui/theme.ts"

type MapStyle = Exclude<MapProps["mapStyle"], string>
type Layer = MapStyle["layers"][number]

/**
 * How the map looks. Water is blue, parks are green and main roads are yellow, as people know it
 * from other maps, but all of it in the colors of our paper. The shapes stay exact: torn edges
 * would break small parks into splinters.
 */
export const paper = {
  ground: "#FBF6EA",
  house: "#EFE4CC",
  park: "#A9CDB0",
  water: "#7DB4D3",
  mainRoad: colors.butter,
  street: colors.white,
  streetEdge: "#C4B492",
  path: "#DDD0B4",
  rail: "#CDBF9F",
  text: colors.ink,
  waterText: "#23506B",
  /** Cafés, bars and restaurants. */
  food: colors.brick,
  /** Everything else that has a name. */
  sight: colors.pine,
} as const

const TILES = "https://tiles.openfreemap.org"

/** What roads are called in the tiles, see https://openmaptiles.org/schema/. */
const MAIN = ["motorway", "trunk", "primary", "secondary"]
const STREET = ["tertiary", "minor", "busway"]
const LANE = ["service", "track"]
const FOOD = ["cafe", "bar", "beer", "restaurant", "fast_food", "ice_cream", "bakery"]
const SIGHTS = [
  "art_gallery",
  "attraction",
  "castle",
  "cinema",
  "college",
  "library",
  "museum",
  "music",
  "park",
  "place_of_worship",
  "railway",
  "stadium",
  "theatre",
  "town_hall",
  "zoo",
]

/** Every platform has a name of its own, like "Muzeum Narodowe 05". */
const isPlatform = ["in", ["get", "subclass"], ["literal", ["tram_stop", "bus_stop", "platform"]]]

const isOneOf = (names: ReadonlyArray<string>) => ["in", ["get", "class"], ["literal", names]]
const isLine = ["==", ["geometry-type"], "LineString"]
const isTunnel = ["==", ["get", "brunnel"], "tunnel"]
/** In points on the screen, at the zooms 12, 16 and 19. */
const wide = (far: number, close: number, closest: number) => [
  "interpolate",
  ["exponential", 1.5],
  ["zoom"],
  12,
  far,
  16,
  close,
  19,
  closest,
]

const line = (id: string, classes: ReadonlyArray<string>, color: string, width: unknown) => ({
  id,
  type: "line",
  source: "map",
  "source-layer": "transportation",
  filter: ["all", isLine, isOneOf(classes)],
  layout: { "line-cap": "round", "line-join": "round" },
  paint: {
    "line-color": color,
    "line-width": width,
    "line-opacity": ["case", isTunnel, 0.45, 1],
  },
})

const fill = (id: string, from: string, color: string, more?: object) => ({
  id,
  type: "fill",
  source: "map",
  "source-layer": from,
  paint: { "fill-color": color },
  ...more,
})

const written = (color: string = paper.text) => ({
  "text-color": color,
  "text-halo-color": paper.ground,
  "text-halo-width": 1.6,
})
const REGULAR = ["Noto Sans Regular"]
const BOLD = ["Noto Sans Bold"]
const NAME = ["get", "name"]

const streetNames = (id: string, classes: ReadonlyArray<string>, minzoom: number) => ({
  id,
  type: "symbol",
  source: "map",
  "source-layer": "transportation_name",
  minzoom,
  filter: isOneOf(classes),
  layout: {
    "symbol-placement": "line",
    "text-field": NAME,
    "text-font": REGULAR,
    "text-size": ["interpolate", ["linear"], ["zoom"], 13, 11, 17, 14],
  },
  paint: written(),
})

/** A dot with a name under it. The most important ones come first, and more of them close up. */
const names = (id: string, classes: ReadonlyArray<string>, color: string, minzoom: number) => ({
  id,
  type: "symbol",
  source: "map",
  "source-layer": "poi",
  minzoom,
  filter: [
    "all",
    isOneOf(classes),
    ["has", "name"],
    ["!", isPlatform],
    ["<=", ["get", "rank"], ["step", ["zoom"], 6, 15, 100, 17, 1000]],
  ],
  layout: {
    "symbol-sort-key": ["get", "rank"],
    "text-field": ["format", "●\n", { "text-color": color, "font-scale": 1.4 }, NAME, {}],
    "text-font": BOLD,
    "text-size": 12,
    "text-max-width": 8,
    "text-padding": 4,
  },
  paint: written(),
})

const towns = (id: string, classes: ReadonlyArray<string>, size: number, zooms: object) => ({
  id,
  type: "symbol",
  source: "map",
  "source-layer": "place",
  ...zooms,
  filter: isOneOf(classes),
  layout: {
    "text-field": NAME,
    "text-font": BOLD,
    "text-size": size,
    "text-max-width": 8,
  },
  paint: written(),
})

export const PLACES_BELOW = "placesBelow"
export const STREETS_BELOW = "streetsBelow"

const layers = [
  { id: "ground", type: "background", paint: { "background-color": paper.ground } },
  fill("green", "landcover", paper.park, { filter: isOneOf(["grass", "wood"]) }),
  fill("lawns", "landuse", paper.park, { filter: isOneOf(["cemetery", "pitch", "playground"]) }),
  fill("parks", "park", paper.park, { minzoom: 10 }),
  {
    id: "streams",
    type: "line",
    source: "map",
    "source-layer": "waterway",
    filter: ["!", isTunnel],
    paint: { "line-color": paper.water, "line-width": wide(1, 3, 8) },
  },
  fill("water", "water", paper.water, { filter: ["!", isTunnel] }),
  fill("houses", "building", paper.house, { minzoom: 14 }),
  {
    id: "squares",
    type: "fill",
    source: "map",
    "source-layer": "transportation",
    filter: ["==", ["geometry-type"], "Polygon"],
    paint: { "fill-color": paper.street },
  },
  {
    ...line("rails", ["rail", "transit"], paper.rail, wide(0.8, 1.6, 3)),
    filter: ["all", isLine, isOneOf(["rail", "transit"]), ["!", isTunnel]],
  },
  { ...line("paths", ["path"], paper.path, wide(0.5, 1.8, 6)), minzoom: 14 },
  { ...line("laneEdges", LANE, paper.streetEdge, wide(0, 5, 17)), minzoom: 14 },
  { ...line("streetEdges", STREET, paper.streetEdge, wide(1.4, 11, 42)), minzoom: 12 },
  line("mainEdges", MAIN, paper.streetEdge, wide(3.4, 15, 52)),
  { ...line("lanes", LANE, paper.street, wide(0, 3.4, 14)), minzoom: 14 },
  line("streets", STREET, paper.street, wide(0.8, 9, 38)),
  line("mainRoads", MAIN, paper.mainRoad, wide(2.2, 13, 48)),
  streetNames("laneNames", [...LANE, "path"], 16),
  {
    id: "waterNames",
    type: "symbol",
    source: "map",
    "source-layer": "waterway",
    filter: isOneOf(["river", "canal"]),
    layout: {
      "symbol-placement": "line",
      "text-field": NAME,
      "text-font": REGULAR,
      "text-size": 13,
      "text-letter-spacing": 0.1,
    },
    paint: { "text-color": paper.waterText },
  },
  names("sights", SIGHTS, paper.sight, 14),
  names("food", FOOD, paper.food, 14.5),
  // What comes later gets its room first: people find their way by the streets.
  streetNames("streetNames", STREET, 14.5),
  streetNames("mainNames", MAIN, 13),
  towns("quarters", ["suburb", "quarter", "neighbourhood"], 13, { minzoom: 11, maxzoom: 15 }),
  towns("towns", ["town", "village"], 14, { minzoom: 8, maxzoom: 14 }),
  towns("cities", ["city"], 18, { minzoom: 3, maxzoom: 12 }),
  // Nobody sees these, but the map can only be asked about what it draws. See nameAt.ts.
  {
    id: PLACES_BELOW,
    type: "circle",
    source: "map",
    "source-layer": "poi",
    minzoom: 14,
    filter: ["all", isOneOf([...SIGHTS, ...FOOD]), ["has", "name"], ["!", isPlatform]],
    paint: { "circle-radius": 1, "circle-opacity": 0.004 },
  },
  {
    id: STREETS_BELOW,
    type: "line",
    source: "map",
    "source-layer": "transportation_name",
    minzoom: 13,
    filter: isOneOf([...MAIN, ...STREET, ...LANE, "path"]),
    paint: { "line-width": 1, "line-opacity": 0.004 },
  },
]

export const mapStyle = {
  version: 8,
  sources: { map: { type: "vector", url: `${TILES}/planet` } },
  glyphs: `${TILES}/fonts/{fontstack}/{range}.pbf`,
  layers: layers as unknown as Array<Layer>,
} satisfies MapStyle
