import * as THREE from "three";

// De mejor a peor. Primero cede la nitidez; el pelaje casi no se toca, para que no
// se vea adelgazar. El último nivel es solo para cuando la tarjeta gráfica se cayó.
const ESCALAS = [3, 2.5, 2, 2, 2, 1.5];
const PELOS = [1, 1, 1, 0.75, 0.6, 0.4];
const ULTIMO = 4;
/**
 * Nitidez que se puede escoger: píxeles por punto de la página, y píxeles que puede tener el
 * lienzo (más grande, agota la memoria de video). Se dibuja más grande de lo que muestra la
 * pantalla y se reduce: así los pelos finos quedan suaves.
 */
const NITIDEZ = [
  { maxima: 1.25, pixeles: 2e6 },
  { maxima: 3, pixeles: 3.4e6 },
  { maxima: 3, pixeles: 6e6 },
];
/** Veces los píxeles de la pantalla. Con más del doble, al reducirlo salen bordes dentados. */
const SOBRA = 2;
const RESCATE = 5;
/** Milisegundos por cuadro desde los que el modo automático pasa a la versión Lite. */
const LENTO = 42;
/** Cuadros que puede tener pendientes la tarjeta gráfica. */
const EN_CAMINO = 3;
/** Lo que se espera a que vuelva la tarjeta gráfica antes de rendirse. */
const PACIENCIA = 5000;

/** Cuida que el dibujo quepa en el equipo, y que el gato vuelva si se pierde WebGL. */
export function crearCalidad(
  renderer: THREE.WebGLRenderer,
  alFallar: () => void,
  /** `alIrLento`: en vez de bajar la calidad, avisa. `fija`: la escogió el visitante, no se toca. */
  { nitidez: escogida = 1, alIrLento = undefined as (() => void) | undefined, fija = false } = {},
) {
  const tope = NITIDEZ[escogida];
  const medida = new THREE.Vector2();
  const lienzo = renderer.domElement;
  const desde = performance.now() + 2500;
  let nivel = 0;
  let densidad = 1;
  let cuadros = 0;
  let acumulado = 0;
  let espera: ReturnType<typeof setTimeout>;
  // Una marca por cuadro mandado; la tarjeta gráfica la levanta al terminarlo.
  const gl = renderer.getContext() as WebGL2RenderingContext;
  let marcas: { marca: WebGLSync; cuando: number }[] = [];

  const nitidez = () => {
    const { x, y } = renderer.getSize(medida);
    const cabe = Math.sqrt(tope.pixeles / Math.max(1, x * y));
    densidad = Math.min(ESCALAS[nivel], cabe, tope.maxima, SOBRA * devicePixelRatio);
    renderer.setPixelRatio(densidad);
  };
  const alPerder = () => {
    nivel = RESCATE;
    marcas = [];
    clearTimeout(espera);
    espera = setTimeout(alFallar, PACIENCIA);
  };
  const alVolver = () => {
    clearTimeout(espera);
    nitidez();
  };
  lienzo.addEventListener("webglcontextlost", alPerder);
  lienzo.addEventListener("webglcontextrestored", alVolver);

  return {
    /** Ajusta la resolución al tamaño del lienzo. */
    nitidez,
    /** Píxeles por punto de la página con los que se dibuja el gato. */
    get densidad() {
      return densidad;
    },
    /** Parte de los pelos sueltos que conviene dibujar. */
    get pelos() {
      return PELOS[nivel];
    },
    /**
     * Si cabe otro cuadro. Mandarle más de los que alcanza a dibujar los acumula
     * hasta que el controlador se reinicia y el gato desaparece.
     */
    lista() {
      const ahora = performance.now();
      while (marcas.length) {
        const { marca, cuando } = marcas[0];
        const termino = gl.getSyncParameter(marca, gl.SYNC_STATUS) === gl.SIGNALED;
        if (!termino && ahora - cuando < 1000) break;
        gl.deleteSync(marca);
        marcas.shift();
      }
      return marcas.length < EN_CAMINO;
    },
    /** Se llama después de mandar un cuadro. */
    enviar() {
      const marca = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (marca) marcas.push({ marca, cuando: performance.now() });
      gl.flush();
    },
    /** Anota lo que tardó un cuadro. Devuelve true si cambió la calidad. */
    medir(ms: number) {
      // Mientras la página termina de cargar todo va lento: no cuenta.
      if (fija) return false;
      if (ms > 250 || nivel >= ULTIMO || performance.now() < desde) return false;
      acumulado += ms;
      if (++cuadros < 45 && acumulado < 1200) return false;
      const promedio = acumulado / cuadros;
      cuadros = acumulado = 0;
      // Solo cede por debajo de unos 20 cuadros por segundo; muy lento, baja de a dos
      if (alIrLento) {
        if (promedio > LENTO) alIrLento();
        return false;
      }
      if (promedio < 50) return false;
      nivel = Math.min(ULTIMO, nivel + (promedio > 80 ? 2 : 1));
      nitidez();
      return true;
    },
    soltar() {
      clearTimeout(espera);
      lienzo.removeEventListener("webglcontextlost", alPerder);
      lienzo.removeEventListener("webglcontextrestored", alVolver);
    },
  };
}
