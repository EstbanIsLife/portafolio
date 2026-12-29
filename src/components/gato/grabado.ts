import * as THREE from "three";
import type { vestirGato } from "./gato";
import { crearMovimiento } from "./movimiento";
import { ALTO_VISTA, CAMPO, CENTRO } from "./sitio";

/**
 * El gato sentado, ya dibujado, para la versión Lite (GatoLite.tsx): la cola es un ciclo que
 * cierra solo, y la cabeza está tomada mirando a muchos lados. Los ojos sí se dibujan en vivo.
 * Se graba con gato-src/grabar.mjs.
 */

/** Se está grabando: la página espera órdenes de gato-src/grabar.mjs. */
export const GRABANDO = process.env.NEXT_PUBLIC_GRABAR === "1";

const DISTANCIA = ALTO_VISTA / 2 / Math.tan(THREE.MathUtils.degToRad(CAMPO / 2));

/** Un recuadro: esquina de abajo a la izquierda y tamaño, en unidades desde el centro. */
export type Toma = [x: number, y: number, ancho: number, alto: number];

export function crearCamaraDeToma([x, y, ancho, alto]: Toma) {
  const c = new THREE.PerspectiveCamera(CAMPO, 1, 0.1, 50);
  c.position.set(CENTRO.x, CENTRO.y + 0.35, DISTANCIA);
  c.lookAt(CENTRO);
  const medio = ALTO_VISTA / 2;
  c.setViewOffset(ALTO_VISTA, ALTO_VISTA, x + medio, medio - y - alto, ancho, alto);
  c.updateMatrixWorld();
  return c;
}

/** Velocidad de la cola, la respiración y el viento, en radianes por segundo. */
export const VAIVEN = 1.3;
/** Giro de la cabeza (sobre cada eje) cuando mira del todo a un lado y del todo abajo. */
export const giroDe = (x: number, y: number) => new THREE.Euler(y * 0.36, x * 0.72, -x * 0.09);

/** Dónde está cada imagen en el archivo, y qué parte de la toma ocupa. */
type Cuadro = { desde: number; largo: number; marco: [number, number, number, number] };
/** Los ojos, para GatoSimple.tsx: por cada posición de la cabeza, de abiertos a cerrados. */
export type Ojos = {
  ojos: { estados: number; cuadros: Cuadro[] };
  /** Dónde queda la cabeza del modelo. */
  donde: [number, number, number];
};
type Indice = {
  cuerpo: { toma: Toma; cuadros: Cuadro[] };
  cola: { toma: Toma; cuadros: Cuadro[] };
  cabeza: { toma: Toma; columnas: number; filas: number; cuadros: Cuadro[] };
};

/** Imágenes que se preparan a la vez. */
const A_LA_VEZ = 4;
/** Lo que tarda en pasar de una posición de la cabeza a la siguiente, en ms. */
const RELEVO = 80;
/** Capa de three.js de los ojos, y su recuadro en unidades del modelo. */
const OJOS = 30;
const RECUADRO_OJOS = [0.62, 0.34];
const CENTRO_OJOS = new THREE.Vector3(0, 0.26, 0.3);
/** Cuadros de la cola que se preparan por adelantado. */
const ADELANTO = 5;

/** El archivo, que se va usando mientras llega: primero viene lo que se necesita para empezar. */
export async function abrirArchivo<T = Indice>(ruta: string, corte: AbortSignal) {
  const respuesta = await fetch(ruta, { signal: corte });
  if (!respuesta.ok || !respuesta.body) throw new Error(`No llegó ${ruta}`);
  const lector = respuesta.body.getReader();
  let datos = new Uint8Array(1 << 16);
  let hay = 0;
  const seguir = async () => {
    const { done, value } = await lector.read();
    if (done) return false;
    if (hay + value.length > datos.length) {
      const mas = new Uint8Array(Math.max(hay + value.length, datos.length * 2));
      mas.set(datos.subarray(0, hay));
      datos = mas;
    }
    datos.set(value, hay);
    hay += value.length;
    return true;
  };
  const hasta = async (n: number) => {
    while (hay < n) if (!(await seguir())) throw new Error(`${ruta} llegó incompleto`);
  };
  await hasta(4);
  const largo = new DataView(datos.buffer).getUint32(0, true);
  await hasta(4 + largo);
  const indice: T = JSON.parse(new TextDecoder().decode(datos.subarray(4, 4 + largo)));
  const inicio = 4 + largo;
  // El resto llega solo; si se corta, el gato se queda con lo que alcanzó a llegar
  void (async () => {
    while (await seguir());
  })().catch(() => {});
  return {
    indice,
    llego: ({ desde, largo }: Cuadro) => inicio + desde + largo <= hay,
    sacar: ({ desde, largo }: Cuadro) =>
      new Blob([datos.slice(inicio + desde, inicio + desde + largo)], { type: "image/webp" }),
  };
}
type Archivo = Awaited<ReturnType<typeof abrirArchivo<Indice>>>;

/** Las imágenes de una parte: se preparan cuando se van a usar y se sueltan las más viejas. */
export function crearRollo<T>(
  archivo: Pick<Archivo, "llego" | "sacar">,
  cuadros: Cuadro[],
  caben: number,
  /** Convierte la imagen en lo que se va a usar, y lo suelta. */
  hacer: (imagen: ImageBitmap) => T,
  deshacer: (listo: T) => void,
) {
  const listas = new Map<number, T>();
  const pedidas = new Set<number>();
  let vivo = true;
  return {
    /** La imagen `i`, si ya está. */
    ver(i: number) {
      const t = listas.get(i);
      if (t) {
        // La recién usada queda de última en salir
        listas.delete(i);
        listas.set(i, t);
      }
      return t;
    },
    tiene: (i: number) => listas.has(i),
    async pedir(i: number) {
      if (listas.has(i) || pedidas.has(i) || pedidas.size >= A_LA_VEZ) return;
      if (!archivo.llego(cuadros[i])) return;
      pedidas.add(i);
      try {
        const imagen = await createImageBitmap(archivo.sacar(cuadros[i]));
        if (!vivo) return imagen.close();
        listas.set(i, hacer(imagen));
        while (listas.size > caben) {
          const [vieja, lista] = listas.entries().next().value!;
          listas.delete(vieja);
          deshacer(lista);
        }
      } finally {
        pedidas.delete(i);
      }
    },
    soltar() {
      vivo = false;
      listas.forEach(deshacer);
      listas.clear();
    },
  };
}

const aTextura = (imagen: ImageBitmap) => {
  const t = new THREE.Texture(imagen);
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
};
const soltarTextura = (t: THREE.Texture) => {
  t.dispose();
  (t.image as ImageBitmap).close();
};

/** Dónde queda una toma en el lienzo que ve `c`: esquina de abajo y tamaño, en partes de él. */
export function situarToma(c: THREE.PerspectiveCamera, [x, y, w, h]: Toma) {
  const v = c.view!;
  /** Píxeles por unidad. */
  const unidad = (v.fullHeight * DISTANCIA) / ALTO_VISTA / c.position.z;
  const [mx, my] = [v.fullWidth / 2 - v.offsetX, v.height - v.fullHeight / 2 + v.offsetY];
  const sitio = [
    (mx + x * unidad) / v.width,
    (my + y * unidad) / v.height,
    (w * unidad) / v.width,
    (h * unidad) / v.height,
  ];
  return { sitio, unidad };
}

const vertexShader = /* glsl */ `
  uniform vec4 uSitio; // esquina y tamaño, en partes del lienzo
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4((uSitio.xy + uv * uSitio.zw) * 2.0 - 1.0, 0.0, 1.0);
  }`;
const leer = /* glsl */ `
  vec4 leer(sampler2D foto, vec4 marco, vec2 p) {
    p = (p - marco.xy) / marco.zw;
    return texture2D(foto, vec2(p.x, 1.0 - p.y)) * step(0.0, min(min(p.x, p.y), min(1.0 - p.x, 1.0 - p.y)));
  }`;

export async function cargarGrabado(
  archivo: Archivo,
  renderer: THREE.WebGLRenderer,
  escena: THREE.Scene,
  cuerpo: ReturnType<typeof vestirGato>,
) {
  const { indice } = archivo;
  const { cabeza, cola } = indice;
  const rollos = {
    cuerpo: crearRollo(archivo, indice.cuerpo.cuadros, 1, aTextura, soltarTextura),
    cola: crearRollo(archivo, cola.cuadros, 24, aTextura, soltarTextura),
    cabeza: crearRollo(archivo, cabeza.cuadros, 40, aTextura, soltarTextura),
  };
  const camaraCabeza = crearCamaraDeToma(cabeza.toma);
  const vista = new THREE.Matrix4().multiplyMatrices(
    camaraCabeza.projectionMatrix,
    camaraCabeza.matrixWorldInverse,
  );
  // Entre una posición y la siguiente hay pocos píxeles: la piel dice cuántos en cada punto
  const movimiento = crearMovimiento(renderer, [cuerpo.moldes[2]]);

  const cartel = new THREE.Scene();
  const plana = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const ojos = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
  ojos.texture.colorSpace = THREE.SRGBColorSpace;
  ojos.texture.internalFormat = "RGBA8";
  (ojos as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true;
  cuerpo.ojos.forEach((o) => o.piezas.forEach((m) => m.layers.set(OJOS)));

  const cuadrado = new THREE.PlaneGeometry(2, 2);
  const lamina = (orden: number, uniforms: Record<string, THREE.IUniform>, cuerpo: string) => {
    const m = new THREE.Mesh(
      cuadrado,
      new THREE.ShaderMaterial({
        uniforms: { uSitio: { value: new THREE.Vector4(0, 0, 1, 1) }, ...uniforms },
        vertexShader,
        fragmentShader: `varying vec2 vUv; ${leer} ${cuerpo}`,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = orden;
    cartel.add(m);
    return m;
  };
  const vec4 = (v: ArrayLike<number> = [0, 0, 1, 1]) =>
    new THREE.Vector4().fromArray([...Array.from(v)]);
  const [bx, by, bw, bh] = indice.cuerpo.toma;
  const [cx, cy, cw, ch] = cola.toma;
  const tronco = lamina(
    0.1,
    {
      uFondo: { value: null },
      uMarco: { value: vec4(indice.cuerpo.cuadros[0].marco) },
      uCola: { value: null },
      // La cola, en partes de la toma del cuerpo
      uSitioCola: { value: vec4([(cx - bx) / bw, (cy - by) / bh, cw / bw, ch / bh]) },
      uEje: { value: -(CENTRO.x + bx) / bw },
      uAire: { value: 1 },
    },
    /* glsl */ `
    uniform sampler2D uFondo, uCola;
    uniform vec4 uMarco, uSitioCola;
    uniform float uEje, uAire;
    void main() {
      vec2 p = vec2(uEje + (vUv.x - uEje) / uAire, vUv.y); // respira
      vec2 q = (p - uSitioCola.xy) / uSitioCola.zw;
      vec4 cola = leer(uCola, vec4(0.0, 0.0, 1.0, 1.0), q);
      gl_FragColor = cola + leer(uFondo, uMarco, p) * (1.0 - cola.a);
    }`,
  );
  const testa = lamina(
    0.2,
    {
      uA: { value: null },
      uB: { value: null },
      uMarcoA: { value: vec4() },
      uMarcoB: { value: vec4() },
      uMovimiento: { value: movimiento.textura },
      uPeso: { value: 0 },
      uOjos: { value: ojos.texture },
      uRecuadroOjos: { value: vec4() },
    },
    /* glsl */ `
    uniform sampler2D uA, uB, uMovimiento, uOjos;
    uniform vec4 uMarcoA, uMarcoB, uRecuadroOjos;
    uniform float uPeso;
    void main() {
      vec4 m = texture2D(uMovimiento, vUv);
      vec4 c = leer(uA, uMarcoA, vUv + m.xy);
      if (uPeso > 0.0) c = mix(c, leer(uB, uMarcoB, vUv + m.zw), uPeso);
      vec2 o = (vUv - uRecuadroOjos.xy) / uRecuadroOjos.zw;
      if (o.x > 0.0 && o.y > 0.0 && o.x < 1.0 && o.y < 1.0)
        c += texture2D(uOjos, o) * (1.0 - c.a);
      gl_FragColor = c;
    }`,
  );

  /** Dónde queda una toma en el lienzo que ve `c`, en partes del lienzo. */
  const situar = (m: typeof tronco, c: THREE.PerspectiveCamera, toma: Toma) => {
    const { sitio, unidad } = situarToma(c, toma);
    m.material.uniforms.uSitio.value.fromArray(sitio);
    return unidad;
  };

  const { columnas, filas } = cabeza;
  const cerca = (v: number, n: number) =>
    THREE.MathUtils.clamp(Math.round(((v + 1) / 2) * (n - 1)), 0, n - 1);
  const mirando = (i: number) =>
    giroDe(
      ((i % columnas) / (columnas - 1)) * 2 - 1,
      (Math.floor(i / columnas) / (filas - 1)) * 2 - 1,
    );
  /** La posición que se ve, la que la reemplaza, y desde cuándo. */
  let ahora = -1;
  let antes = -1;
  let relevo = 0;
  const giro = new THREE.Euler();

  /** Anota la cabeza como estaba en la posición `i`. */
  const fijar = (cual: "A" | "B", i: number) => {
    const c = cuerpo.cabeza;
    giro.copy(c.rotation);
    c.rotation.copy(mirando(i));
    c.updateMatrixWorld();
    movimiento.fijar(cual, vista);
    c.rotation.copy(giro);
    c.updateMatrixWorld();
  };

  /** Dibuja los ojos y dice qué parte de la toma de la cabeza ocupan. */
  const centro = new THREE.Vector3();
  const dibujarOjos = (porUnidad: number, parte: THREE.Vector4) => {
    const [x, y, w, h] = cabeza.toma;
    centro.copy(CENTRO_OJOS).applyMatrix4(cuerpo.cabeza.matrixWorld).project(camaraCabeza);
    const [a, b] = RECUADRO_OJOS;
    const [px, py] = [((centro.x + 1) / 2) * w - a / 2, ((centro.y + 1) / 2) * h - b / 2];
    const [ancho, alto] = [Math.ceil(a * porUnidad), Math.ceil(b * porUnidad)];
    if (ojos.width !== ancho || ojos.height !== alto) ojos.setSize(ancho, alto);
    const camara = crearCamaraDeToma([x + px, y + py, a, b]);
    camara.layers.set(OJOS);
    renderer.setRenderTarget(ojos);
    renderer.render(escena, camara);
    renderer.setRenderTarget(null);
    parte.set(px / w, py / h, a / w, b / h);
  };

  const total = cola.cuadros.length;
  const llegaron = { cola: false, cabeza: false };
  /** La que toca, o la más cercana de las que ya llegaron. */
  const buscar = () => {
    const { x, y } = cuerpo.cabeza.rotation;
    const [c, f] = [cerca(y / 0.72, columnas), cerca(x / 0.36, filas)];
    const i = f * columnas + c;
    return archivo.llego(cabeza.cuadros[i]) ? i : (filas >> 1) * columnas + (columnas >> 1);
  };
  /** El reloj de la cola y la respiración, en segundos. */
  let reloj = 0;
  let ultimaCola = -1;
  const cualCola = () => Math.floor(((reloj * VAIVEN) / Math.PI / 2) * total) % total;

  // La tarjeta gráfica prepara los programas aparte, sin trabar la página
  renderer.setRenderTarget(ojos);
  const listos = cuerpo.ojos.flatMap((o) =>
    o.piezas.map((m) => renderer.compileAsync(m, camaraCabeza, escena)),
  );
  renderer.setRenderTarget(null);
  await Promise.all([...listos, renderer.compileAsync(cartel, plana), movimiento.compilar()]);

  return {
    /** Si ya llegaron todas las posiciones: antes de eso la cabeza no debe girar. */
    get completa() {
      return (llegaron.cabeza ||= cabeza.cuadros.every(archivo.llego));
    },
    /** Avanza el reloj y pide lo que se va a necesitar. Devuelve si ya hay algo que mostrar. */
    preparar(dt: number) {
      llegaron.cola ||= cola.cuadros.every(archivo.llego);
      if (llegaron.cola) reloj += dt;
      const k = cualCola();
      rollos.cuerpo.pedir(0);
      for (let j = 0; j < ADELANTO; j++) rollos.cola.pedir((k + j) % total);
      const i = buscar();
      rollos.cabeza.pedir(i);
      // Con la que toca ya lista, adelanta las de al lado
      if (rollos.cabeza.tiene(i) && llegaron.cabeza) {
        const c = i % columnas;
        if (c > 0) rollos.cabeza.pedir(i - 1);
        if (c < columnas - 1) rollos.cabeza.pedir(i + 1);
        if (i >= columnas) rollos.cabeza.pedir(i - columnas);
        if (i < columnas * (filas - 1)) rollos.cabeza.pedir(i + columnas);
      }
      return (
        rollos.cuerpo.tiene(0) &&
        (rollos.cabeza.tiene(i) || rollos.cabeza.tiene(ahora)) &&
        (rollos.cola.tiene(k) || rollos.cola.tiene(ultimaCola))
      );
    },
    /** Dibuja la postura que tenga el modelo. `nitidez`: píxeles por punto de la página. */
    dibujar(lienzo: THREE.PerspectiveCamera, t: number, nitidez: number) {
      escena.updateMatrixWorld();
      const k = cualCola();
      if (rollos.cola.tiene(k)) ultimaCola = k;
      const u = tronco.material.uniforms;
      u.uFondo.value = rollos.cuerpo.ver(0);
      u.uCola.value = rollos.cola.ver(ultimaCola);
      u.uAire.value = 1 + Math.sin(reloj * 1.9) * 0.007;
      const unidad = situar(tronco, lienzo, indice.cuerpo.toma);
      situar(testa, lienzo, cabeza.toma);

      const v = testa.material.uniforms;
      const i = buscar();
      if (i !== ahora && rollos.cabeza.tiene(i)) {
        antes = ahora;
        ahora = i;
        relevo = t;
        if (antes >= 0) fijar("A", antes);
        fijar("B", ahora);
      }
      const vieja = antes >= 0 ? rollos.cabeza.ver(antes) : undefined;
      const nueva = rollos.cabeza.ver(ahora)!;
      v.uPeso.value = vieja ? Math.min(1, (t - relevo) / RELEVO) : 1;
      v.uA.value = vieja ?? nueva;
      v.uB.value = nueva;
      v.uMarcoA.value.fromArray(cabeza.cuadros[Math.max(0, antes)].marco);
      v.uMarcoB.value.fromArray(cabeza.cuadros[ahora].marco);
      movimiento.calcular(vista, cabeza.toma[2] * unidad, cabeza.toma[3] * unidad);
      dibujarOjos(unidad * nitidez, v.uRecuadroOjos.value);
      renderer.render(cartel, plana);
    },
    /** Solo al grabar: los ojos con la cabeza en la posición `i`. `cierre`: de 0 a 1. */
    ojear(i: number, cierre: number, porUnidad: number) {
      const x = ((i % columnas) / (columnas - 1)) * 2 - 1;
      const y = (Math.floor(i / columnas) / (filas - 1)) * 2 - 1;
      cuerpo.cabeza.rotation.copy(mirando(i));
      cuerpo.ojos.forEach((o) => {
        o.globo.rotation.set(y * 0.2, x * 0.34, 0);
        o.cerrar(cierre);
        o.dilatar(0.2 + (1 - Math.min(1, Math.hypot(x, y) * 1.6)) * 0.14);
      });
      escena.updateMatrixWorld();
      const parte = new THREE.Vector4();
      dibujarOjos(porUnidad, parte);
      const { width: w, height: h } = ojos;
      const pixeles = new Uint8Array(w * h * 4);
      renderer.readRenderTargetPixels(ojos, 0, 0, w, h, pixeles);
      return { w, h, pixeles, parte: parte.toArray() };
    },
    soltar() {
      Object.values(rollos).forEach((r) => r.soltar());
      movimiento.soltar();
      ojos.dispose();
      [tronco, testa].forEach((m) => m.material.dispose());
      cuadrado.dispose();
    },
  };
}
