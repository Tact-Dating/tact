import type { Comparer } from "../compare/comparer.ts"

/** The photos in the order they came, so that each keeps its faces. */
const known: Array<string> = []

/** Sees one face in the first photo, two in the second and none in the third. */
export const testComparer: Comparer = {
  isSupported: true,
  findFaces: async (uri) => {
    if (!known.includes(uri)) known.push(uri)
    const face = { x: 0.3, y: 0.15, width: 0.4, height: 0.4 }
    const faces = [[face], [face, { ...face, x: 0.05, width: 0.3, height: 0.3 }], []][
      known.indexOf(uri) % 3
    ]
    return { width: 800, height: 1000, faces: faces ?? [] }
  },
  compare: async (_, photos) => photos.map(() => true),
}
