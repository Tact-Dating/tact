import { type Gender, type NameList, words } from "./nameList.ts"

// "Dorado" becomes "Dorada". Words like "Azul" and "Violeta" never change.
const fit = (word: string, gender: Gender) => (gender === "f" ? word.replace(/o$/, "a") : word)

/** The describing words are in the form for masculine things. */
export const es: NameList = {
  describing:
    words(`Dorado Plateado Aterciopelado Tranquilo Lejano Escondido Secreto Violeta Azul Verde Lunar
Otoñal Invernal Estelar Nocturno Sereno Viajero Curioso Rayado Plegado Encendido Luminoso
Plácido Nublado Esmeralda Turquesa Perdido Errante Brillante Silencioso
Vespertino Marino Misterioso Mágico Celeste Bordado Pintado Flotante Danzante`),
  things: {
    m: words(`Farol Puerto Compás Paraguas Reloj Balcón Puente Jardín Telescopio Acordeón Piano Tranvía
Billete Cuaderno Botón Cactus Imán Velero Sombrero Cartel Andén Atlas Tulipán Columpio
Faro Mosaico Eco Girasol Violín Tango Carrusel Muelle Mapa`),
    f: words(`Luna Estrella Maleta Postal Biblioteca Isla Fuente Melodía Cafetería Laguna Góndola
Armónica Estación Nube Guitarra Ventana Linterna Taza Brújula Orilla Orquesta Noria
Trompeta Campana Bicicleta Órbita Acuarela Terraza`),
    n: [],
  },
  join: (word, gender, thing) => `${thing} ${fit(word, gender)}`,
}
