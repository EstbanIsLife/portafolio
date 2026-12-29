import * as THREE from "three";
import { crearFoto, crearTajadas } from "./foto";
import type { vestirGato } from "./gato";
import { crearCamaraDeToma, GRABANDO, type Toma } from "./grabado";

/**
 * El gato en vivo: en cada cuadro se dibuja entero, pelo por pelo, directo en el lienzo.
 */
type Datos = {
  renderer: THREE.WebGLRenderer;
  escena: THREE.Scene;
  cuerpo: ReturnType<typeof vestirGato>;
  /** Piso y pared. */
  sala: THREE.Object3D;
};

export function crearDirecto({ renderer, escena, cuerpo, sala }: Datos) {
  const partes = cuerpo.tajadas(sala);
  const dibujar = crearTajadas(
    renderer,
    escena,
    // Con los ojos puestos: los huecos son solo para grabar
    [...partes.cuerpo, ...partes.cabeza].map((t) => ({ ...t, remate: undefined })),
    2,
  );
  // Las luces alumbran en todas las capas
  escena.traverse((o) => {
    if (o instanceof THREE.Light) o.layers.enableAll();
  });
  const sueltas = GRABANDO
    ? [
        crearFoto(renderer, escena, partes.cuerpo, 16),
        crearFoto(renderer, escena, partes.cabeza, 28),
      ]
    : [];

  return {
    /** Dibuja el gato como está. `ancho` y `alto`, en píxeles del lienzo. */
    dibujar,
    /** Solo al grabar: dibuja el cuerpo (0) o la cabeza (1) y devuelve sus píxeles. */
    fotografiar(cual: number, toma: Toma, porUnidad: number) {
      const [w, h] = [Math.round(toma[2] * porUnidad), Math.round(toma[3] * porUnidad)];
      const foto = sueltas[cual];
      foto.tomar(crearCamaraDeToma(toma), w, h);
      const pixeles = new Uint8Array(w * h * 4);
      renderer.readRenderTargetPixels(foto.destino, 0, 0, w, h, pixeles);
      return { w, h, pixeles };
    },
    soltar: () => sueltas.forEach((f) => f.soltar()),
  };
}
