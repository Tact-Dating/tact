import type { Comparer } from "../compare/comparer.ts"

let asked = 0

/** Sees one face in the first photo, two in the second and none in the third. */
export const testComparer: Comparer = {
  isSupported: true,
  findFaces: async () => {
    const face = { x: 0.3, y: 0.15, width: 0.4, height: 0.4 }
    const faces = [[face], [face, { ...face, x: 0.05, width: 0.3, height: 0.3 }], []][asked++ % 3]
    return { width: 800, height: 1000, faces: faces ?? [] }
  },
  compare: async (_, photos) => photos.map(() => true),
}
