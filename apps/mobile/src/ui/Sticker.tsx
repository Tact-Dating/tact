import type { Sign } from "@tact/api"
import { Image } from "expo-image"

/** Made from the drawings in `drawings/stickers`, see `drawings/draw.mjs`. */
const STICKERS = {
  adventures: require("../../assets/stickers/adventures.webp"),
  animals: require("../../assets/stickers/animals.webp"),
  "badge-funny": require("../../assets/stickers/badge-funny.webp"),
  "badge-kind": require("../../assets/stickers/badge-kind.webp"),
  "badge-likePhotos": require("../../assets/stickers/badge-likePhotos.webp"),
  "badge-listener": require("../../assets/stickers/badge-listener.webp"),
  "badge-onTime": require("../../assets/stickers/badge-onTime.webp"),
  "badge-sexy": require("../../assets/stickers/badge-sexy.webp"),
  "badge-smart": require("../../assets/stickers/badge-smart.webp"),
  "badge-stories": require("../../assets/stickers/badge-stories.webp"),
  blindfolds: require("../../assets/stickers/blindfolds.webp"),
  bowling: require("../../assets/stickers/bowling.webp"),
  breakfast: require("../../assets/stickers/breakfast.webp"),
  bubbles: require("../../assets/stickers/bubbles.webp"),
  cherries: require("../../assets/stickers/cherries.webp"),
  coffee: require("../../assets/stickers/coffee.webp"),
  concert: require("../../assets/stickers/concert.webp"),
  conversation: require("../../assets/stickers/conversation.webp"),
  cooking: require("../../assets/stickers/cooking.webp"),
  cuddles: require("../../assets/stickers/cuddles.webp"),
  curiosity: require("../../assets/stickers/curiosity.webp"),
  dancing: require("../../assets/stickers/dancing.webp"),
  dessert: require("../../assets/stickers/dessert.webp"),
  dice: require("../../assets/stickers/dice.webp"),
  dinner: require("../../assets/stickers/dinner.webp"),
  drink: require("../../assets/stickers/drink.webp"),
  evening: require("../../assets/stickers/evening.webp"),
  following: require("../../assets/stickers/following.webp"),
  glasses: require("../../assets/stickers/glasses.webp"),
  hands: require("../../assets/stickers/hands.webp"),
  height: require("../../assets/stickers/height.webp"),
  humor: require("../../assets/stickers/humor.webp"),
  kisses: require("../../assets/stickers/kisses.webp"),
  knots: require("../../assets/stickers/knots.webp"),
  languages: require("../../assets/stickers/languages.webp"),
  leading: require("../../assets/stickers/leading.webp"),
  losingAtCards: require("../../assets/stickers/losingAtCards.webp"),
  massages: require("../../assets/stickers/massages.webp"),
  morning: require("../../assets/stickers/morning.webp"),
  movies: require("../../assets/stickers/movies.webp"),
  museum: require("../../assets/stickers/museum.webp"),
  music: require("../../assets/stickers/music.webp"),
  neighbors: require("../../assets/stickers/neighbors.webp"),
  night: require("../../assets/stickers/night.webp"),
  nightSwims: require("../../assets/stickers/nightSwims.webp"),
  noon: require("../../assets/stickers/noon.webp"),
  popcorn: require("../../assets/stickers/popcorn.webp"),
  records: require("../../assets/stickers/records.webp"),
  "sign-aquarius": require("../../assets/stickers/sign-aquarius.webp"),
  "sign-aries": require("../../assets/stickers/sign-aries.webp"),
  "sign-cancer": require("../../assets/stickers/sign-cancer.webp"),
  "sign-capricorn": require("../../assets/stickers/sign-capricorn.webp"),
  "sign-gemini": require("../../assets/stickers/sign-gemini.webp"),
  "sign-leo": require("../../assets/stickers/sign-leo.webp"),
  "sign-libra": require("../../assets/stickers/sign-libra.webp"),
  "sign-pisces": require("../../assets/stickers/sign-pisces.webp"),
  "sign-sagittarius": require("../../assets/stickers/sign-sagittarius.webp"),
  "sign-scorpio": require("../../assets/stickers/sign-scorpio.webp"),
  "sign-taurus": require("../../assets/stickers/sign-taurus.webp"),
  "sign-virgo": require("../../assets/stickers/sign-virgo.webp"),
  singing: require("../../assets/stickers/singing.webp"),
  sun: require("../../assets/stickers/sun.webp"),
  teasing: require("../../assets/stickers/teasing.webp"),
  toothbrushes: require("../../assets/stickers/toothbrushes.webp"),
  upLate: require("../../assets/stickers/upLate.webp"),
  voice: require("../../assets/stickers/voice.webp"),
  walk: require("../../assets/stickers/walk.webp"),
  whispering: require("../../assets/stickers/whispering.webp"),
} as const

export type StickerName = keyof typeof STICKERS

/** The small pictures that go with an answer. The words are always next to it. */
export const Sticker = ({
  name,
  height,
  fill = false,
}: {
  name: StickerName
  height: number
  /** For the tall ones: over the whole width, with a little cut off at the top and the bottom. */
  fill?: boolean
}) => (
  <Image
    accessible={false}
    source={STICKERS[name]}
    contentFit={fill ? "cover" : "contain"}
    style={{ height, width: (height * 84) / 72, flexShrink: 0 }}
  />
)

export const signSticker = (sign: Sign): StickerName => `sign-${sign}`
