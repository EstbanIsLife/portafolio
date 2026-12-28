import * as THREE from "three";

/**
 * Dibuja el gato en varias tajadas cortas, una o más por cuadro de la página, y lo muestra
 * cuando está completo. Así la tarjeta gráfica nunca queda ocupada tanto tiempo como para
 * que el cursor y el desplazamiento tengan que esperarla.
 */

/** Tajadas del pelaje: qué mallas llevan y qué capas del pelo. */
export type Tajada = { mallas: THREE.Object3D[]; preparar?: () => void };

/** Muestras del suavizado de bordes. */
const MUESTRAS = 4;
export function crearPartes(
  renderer: THREE.WebGLRenderer,
  escena: THREE.Scene,
  camara: THREE.Camera,
) {
  const destino = new THREE.WebGLRenderTarget(1, 1, { samples: MUESTRAS });
  // Los colores salen como si fuera a la pantalla: después solo se copian
  destino.texture.colorSpace = THREE.SRGBColorSpace;
  destino.texture.internalFormat = "RGBA8";
  destino.texture.minFilter = destino.texture.magFilter = THREE.NearestFilter;
  (destino as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true;

  const copia = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { uFoto: { value: destino.texture } },
      vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: /* glsl */ `
        uniform sampler2D uFoto;
        void main() { gl_FragColor = texelFetch(uFoto, ivec2(gl_FragCoord.xy), 0); }
      `,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    }),
  );
  copia.frustumCulled = false;
  const medida = new THREE.Vector2();
  let tajadas: Tajada[] = [];
  let sigue = 0;
  let porCuadro = 3;
  let credito = 0;

  const dibujar = (i: number) => {
    const una = tajadas[i];
    renderer.setRenderTarget(destino);
    renderer.autoClear = i === 0;
    if (una) {
      una.preparar?.();
      camara.layers.set(PRIMERA + i);
    } else camara.layers.set(0); // lo demás: ojos, bigotes, piso y pared
    // El suavizado se resuelve una sola vez, con el gato completo
    if (una) destino.samples = 0;
    renderer.render(escena, camara);
    destino.samples = MUESTRAS;
    camara.layers.set(0);
    renderer.autoClear = true;
    renderer.setRenderTarget(null);
  };

  return {
    /** Reparte el pelaje. Lo que no esté en ninguna tajada se dibuja al final. */
    repartir(nuevas: Tajada[]) {
      tajadas = nuevas;
      tajadas.forEach(({ mallas }, i) =>
        mallas.forEach((m) => {
          m.layers.disable(0);
          m.layers.enable(PRIMERA + i);
        }),
      );
      escena.traverse((o) => {
        if (o instanceof THREE.Light) o.layers.enableAll();
      });
    },
    /** Si toca empezar un gato nuevo (y entonces mover la pose). */
    get nuevo() {
      return sigue === 0;
    },
    /** Descarta lo que lleve a medias: cambió el tamaño. */
    reiniciar() {
      sigue = 0;
    },
    /** Dibuja el gato completo de una vez. */
    completo() {
      sigue = 0;
      this.avanzar(Infinity);
    },
    /**
     * Cuántas tajadas mandar, según cómo va la página: `ms` es lo que tardó su último cuadro
     * y `limite` lo que se le acepta. Si le sobra, van más; si se atrasa, menos.
     */
    turno(ms: number, limite: number) {
      porCuadro =
        ms > limite
          ? Math.max(0.5, porCuadro * 0.8)
          : Math.min(tajadas.length + 1, porCuadro * 1.03 + 0.02);
      credito = Math.min(credito + porCuadro, tajadas.length + 1);
      const van = Math.floor(credito);
      credito -= van;
      return van;
    },
    /** Manda `quedan` tajadas. Devuelve true cuando el gato quedó completo y a la vista. */
    avanzar(quedan: number) {
      if (sigue === 0) {
        renderer.getDrawingBufferSize(medida);
        if (destino.width !== medida.x || destino.height !== medida.y)
          destino.setSize(medida.x, medida.y);
      }
      while (quedan-- > 0 && sigue <= tajadas.length) dibujar(sigue++);
      if (sigue <= tajadas.length) return false;
      sigue = 0;
      renderer.render(copia, camara);
      return true;
    },
    soltar() {
      destino.dispose();
      copia.geometry.dispose();
      copia.material.dispose();
    },
  };
}

/** Capa de three.js de la primera tajada (la 0 es lo normal y la 1, la sombra). */
const PRIMERA = 2;
