import { type NameList, words } from "./nameList.ts"

export const en: NameList = {
  describing: words(`Amber Autumn Blue Borrowed Brass Breezy Bright Candle Cardboard Chalk Cinnamon
Copper Corner Cotton Crooked Curious Distant Drifting Early Evening Extra Faraway Folded Foggy
Friday Ginger Golden Half Hidden Honey Humming Indigo Last Late Lemon Linen Little Lucky Lunar
Marble Midnight Minor Misty Morning Neon Next Olive Open Paper Patient Pepper Pocket Quiet Rainy
Rolling Rooftop Rustling Saffron Salted Scarlet Second Secret Silver Slow Spare Spotted Spring
Stray Striped Summer Sunday Tangerine Tiny Toasted Traveling Velvet Violet Wandering Winding
Winter Wooden Woolen`),
  // English things have no gender, so they all go in one list.
  things: {
    m: [],
    f: [],
    n: words(`Accordion Almond Anchor Apricot Atlas Balcony Ballad Basil Bicycle Biscuit Bookmark
Boulevard Bridge Button Cactus Canoe Carousel Cello Chorus Clover Comet Compass Concert Cricket
Cushion Daisy Domino Doorbell Echo Encore Envelope Espresso Feather Ferry Fig Firefly Footnote
Fountain Galaxy Gondola Harbor Harmonica Hazelnut Island Jigsaw Jukebox Kettle Kite Lagoon
Lantern Library Lighthouse Lullaby Magnet Mango Map Marble Matinee Meadow Melody Meteor Mitten
Moon Mosaic Museum Notebook Oasis Orbit Orchard Origami Pancake Parade Passport Pavilion Pebble
Piano Pier Pinecone Plum Postcard Puzzle Quill Radio Rain River Robin Rocket Saxophone Scarf
Scooter Shell Snowglobe Sparrow Stamp Station Suitcase Swing Tango Teapot Telescope Theater
Thimble Ticket Tram Trumpet Tulip Umbrella Vinyl Violin Walnut Waltz Whistle Window Zeppelin`),
  },
  join: (word, _, thing) => `${word} ${thing}`,
}
