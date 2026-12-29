import * as THREE from "three";
import { VELO } from "./velo";

/** Tajadas del pelaje: qué mallas llevan y qué capas del pelo. */
export type Tajada = {
  mallas: THREE.Object3D[];
  preparar?: () => void;
  /** Se llama antes y después de dibujarla. */
  remate?: (antes: boolean) => void;
};

/** Muestras del suavizado de bordes. */
const MUESTRAS = 4;

/**
 * Dibuja una parte del gato en tajadas: así ninguna orden a la tarjeta gráfica es tan larga
 * como para que el sistema la crea trabada. `capa`: la primera capa libre de three.js; usa una
 * por tajada. Devuelve cómo dibujarla donde esté apuntando el renderer.
 */
export function crearTajadas(
  renderer: THREE.WebGLRenderer,
  escena: THREE.Scene,
  tajadas: Tajada[],
  capa: number,
) {
  tajadas.forEach(({ mallas }, i) =>
    mallas.forEach((m) => {
      m.layers.disable(0);
      m.layers.enable(capa + i);
    }),
  );
  const propia = new THREE.PerspectiveCamera();

  /** `ancho` y `alto`, en píxeles. `alEmpezar` recibe si la tajada que sigue es la última. */
  return (
    camara: THREE.PerspectiveCamera,
    ancho: number,
    alto: number,
    alEmpezar?: (ultima: boolean) => void,
  ) => {
    propia.copy(camara, false);
    propia.updateMatrixWorld();
    VELO.uLienzo.value.set(ancho, alto);
    tajadas.forEach((una, i) => {
      una.preparar?.();
      una.remate?.(true);
      propia.layers.set(capa + i);
      renderer.autoClear = i === 0;
      alEmpezar?.(i === tajadas.length - 1);
      renderer.render(escena, propia);
      una.remate?.(false);
    });
    renderer.autoClear = true;
  };
}

/** Lo mismo, pero en una imagen aparte: para grabar (ver gato-src/grabar.mjs). */
export function crearFoto(...datos: Parameters<typeof crearTajadas>) {
  const [renderer] = datos;
  const dibujar = crearTajadas(...datos);
  const destino = new THREE.WebGLRenderTarget(1, 1, { samples: MUESTRAS });
  // Los colores salen como si fuera a la pantalla
  destino.texture.colorSpace = THREE.SRGBColorSpace;
  destino.texture.internalFormat = "RGBA8";
  (destino as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true;

  return {
    destino,
    tomar(camara: THREE.PerspectiveCamera, ancho: number, alto: number) {
      destino.setSize(ancho, alto);
      renderer.setRenderTarget(destino);
      // El suavizado se resuelve una sola vez, con la imagen completa
      dibujar(camara, ancho, alto, (ultima) => {
        destino.samples = ultima ? MUESTRAS : 0;
      });
      renderer.setRenderTarget(null);
    },
    soltar: () => destino.dispose(),
  };
}
