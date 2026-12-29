import * as THREE from "three";

/**
 * El gato ninja: bajo el pelaje está el del videojuego. Una mancha líquida lo descubre
 * donde pasa el cursor. La mancha es un fluido pequeño que se calcula aquí, y cada pelo
 * lee de ella si va pintado de gato o de ninja: es el mismo gato, no hay otro encima.
 */
export const VELO = {
  /** 0 = no hay mancha: no se gasta en buscarla. 2 = todo descubierto. */
  uNinja: { value: 0 },
  /** Si hay mancha a la vista: si no, no se busca en ella. */
  uActivo: { value: 0 },
  uVelo: { value: null as THREE.Texture | null },
  uLienzo: { value: new THREE.Vector2(1, 1) },
  /** Esquina del pedazo de lienzo que se dibuja, si no es entero. */
  uEsquina: { value: new THREE.Vector2() },
  uGrietas: { value: null as THREE.Data3DTexture | null },
};

export const glslVelo = /* glsl */ `
  uniform float uNinja;
  uniform sampler2D uVelo;
  uniform vec2 uLienzo;
  uniform vec2 uEsquina;
  // x: cuánto se descubrió, y: el filo encendido de la mancha
  vec2 descubrir(float azaroso) {
    if (uNinja < 0.5) return vec2(0.0);
    if (uNinja > 1.5) return vec2(1.0, 0.0);
    vec2 d = texture2D(uVelo, (gl_FragCoord.xy + uEsquina) / uLienzo).rg;
    return vec2(smoothstep(0.4, 0.46, d.x + azaroso), d.y);
  }
`;

/**
 * Grietas en un cubo que se repite: qué tan cerca está cada punto del borde entre dos placas.
 * Se calculan de a pocas rebanadas, sin trabar la página; `lista` recibe la textura.
 */
function crearGrietas(lista: (t: THREE.Data3DTexture) => void) {
  const LADO = 64;
  const PLACAS = 4;
  let semilla = 7;
  const suerte = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const centros = Float32Array.from({ length: PLACAS ** 3 * 3 }, () => 0.1 + suerte() * 0.8);
  const datos = new Uint8Array(LADO ** 3);
  const vuelta = (n: number) => (n + PLACAS) % PLACAS;
  const calcular = (i: number) => {
    const x = ((i % LADO) / LADO) * PLACAS;
    const y = ((Math.floor(i / LADO) % LADO) / LADO) * PLACAS;
    const z = (Math.floor(i / (LADO * LADO)) / LADO) * PLACAS;
    let [cerca, segundo] = [9, 9];
    for (let c = 0; c < 27; c++) {
      const cx = Math.floor(x) + (c % 3) - 1;
      const cy = Math.floor(y) + (Math.floor(c / 3) % 3) - 1;
      const cz = Math.floor(z) + Math.floor(c / 9) - 1;
      const k = (vuelta(cx) + vuelta(cy) * PLACAS + vuelta(cz) * PLACAS * PLACAS) * 3;
      const dx = cx + centros[k] - x;
      const dy = cy + centros[k + 1] - y;
      const dz = cz + centros[k + 2] - z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < cerca) [cerca, segundo] = [d, cerca];
      else if (d < segundo) segundo = d;
    }
    datos[i] = Math.min(1, (segundo - cerca) * 2) * 255;
  };
  let hechas = 0;
  let espera: ReturnType<typeof setTimeout>;
  const seguir = () => {
    const hasta = performance.now() + 5;
    while (hechas < datos.length && performance.now() < hasta)
      for (let n = 0; n < LADO; n++) calcular(hechas++);
    if (hechas < datos.length) espera = setTimeout(seguir, 16);
    else lista(crearTextura());
  };
  espera = setTimeout(seguir, 1200); // primero que aparezca el gato
  const crearTextura = () => {
    const t = new THREE.Data3DTexture(datos, LADO, LADO, LADO);
    t.format = THREE.RedFormat;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    return t;
  };
  return () => clearTimeout(espera);
}

/** Medio ancho del filo encendido, en celdas. */
const FILO = 0.85;
/** Filas de la rejilla del fluido. */
const FILAS = 64;
const VUELTAS = 10;
/** Segundos en secarse del todo; la mancha se cierra hacia la mitad. */
const DURA = 3.6;

/** Fluido 2D sobre el lienzo del gato. Las posiciones van en píxeles desde arriba a la izquierda. */
export function crearVelo() {
  const cancelar = crearGrietas((t) => (VELO.uGrietas.value = t));
  let ancho = 0;
  let alto = 0;
  let W = 0;
  let H = 0;
  let celda = 1;
  const nuevo = () => new Float32Array(W * H);
  let [d, u, v, d2, u2, v2, p, giro] = Array.from({ length: 8 }, nuevo);
  let datos = new Uint8Array(0);
  let textura: THREE.DataTexture | undefined;
  let activo = false;

  const leer = (c: Float32Array, x: number, y: number) => {
    const cx = Math.min(W - 1.001, Math.max(0, x));
    const cy = Math.min(H - 1.001, Math.max(0, y));
    const [i, j] = [cx | 0, cy | 0];
    const [fx, fy] = [cx - i, cy - j];
    const k = i + j * W;
    return (
      (c[k] * (1 - fx) + c[k + 1] * fx) * (1 - fy) + (c[k + W] * (1 - fx) + c[k + W + 1] * fx) * fy
    );
  };

  return {
    medir(w: number, h: number) {
      if (w === ancho && h === alto) return;
      [ancho, alto] = [w, h];
      celda = h / FILAS;
      H = FILAS;
      W = Math.max(8, Math.ceil(w / celda));
      [d, u, v, d2, u2, v2, p, giro] = Array.from({ length: 8 }, nuevo);
      datos = new Uint8Array(W * H * 2);
      textura?.dispose();
      textura = new THREE.DataTexture(datos, W, H, THREE.RGFormat);
      textura.minFilter = textura.magFilter = THREE.LinearFilter;
      textura.unpackAlignment = 1;
      textura.needsUpdate = true;
      VELO.uVelo.value = textura;
      VELO.uNinja.value = VELO.uActivo.value = 0;
      activo = false;
    },
    /** Vierte líquido de (x0, y0) a (x, y). `radio` es una parte del alto del lienzo. */
    verter(x0: number, y0: number, x: number, y: number, radio: number, dt: number) {
      const [ax, ay] = [x0 / celda, H - y0 / celda];
      const [bx, by] = [x / celda, H - y / celda];
      const [dx, dy] = [bx - ax, by - ay];
      const largo2 = dx * dx + dy * dy;
      const tope = (n: number) => Math.min(90, Math.max(-90, n));
      const [vx, vy] = [tope(dx / dt) * 0.7, tope(dy / dt) * 0.7];
      const r2 = (radio * H) ** 2;
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
          const s = largo2 ? Math.min(1, Math.max(0, ((i - ax) * dx + (j - ay) * dy) / largo2)) : 1;
          const [ex, ey] = [i - ax - dx * s, j - ay - dy * s];
          const f = Math.exp(-(ex * ex + ey * ey) / r2);
          if (f < 0.01) continue;
          const k = i + j * W;
          d[k] = Math.max(d[k], Math.min(1, f * 1.9));
          u[k] += (vx - u[k]) * f * 0.6 + ex * f * 1.2;
          v[k] += (vy - v[k]) * f * 0.6 + ey * f * 1.2;
        }
      activo = true;
    },
    avanzar(dt: number, t: number) {
      if (!activo) return;
      // Remolinos: el líquido se enrosca en vez de solo borrarse
      for (let j = 1; j < H - 1; j++)
        for (let i = 1; i < W - 1; i++) {
          const k = i + j * W;
          giro[k] = (v[k + 1] - v[k - 1] - u[k + W] + u[k - W]) / 2;
        }
      for (let j = 2; j < H - 2; j++)
        for (let i = 2; i < W - 2; i++) {
          const k = i + j * W;
          const gx = Math.abs(giro[k + 1]) - Math.abs(giro[k - 1]);
          const gy = Math.abs(giro[k + W]) - Math.abs(giro[k - W]);
          const n = Math.hypot(gx, gy) + 0.01;
          u[k] += (gy / n) * giro[k] * 5 * dt + Math.sin(j * 0.32 + t * 1.7) * d[k] * 14 * dt;
          v[k] += (-gx / n) * giro[k] * 5 * dt + Math.sin(i * 0.28 - t * 1.3) * d[k] * 14 * dt;
        }
      // Lo que entra a una celda tiene que salir por otra
      p.fill(0);
      for (let n = 0; n < VUELTAS; n++)
        for (let j = 1; j < H - 1; j++)
          for (let i = 1; i < W - 1; i++) {
            const k = i + j * W;
            const div = (u[k + 1] - u[k - 1] + v[k + W] - v[k - W]) / 2;
            p[k] = (p[k + 1] + p[k - 1] + p[k + W] + p[k - W] - div) / 4;
          }
      for (let j = 1; j < H - 1; j++)
        for (let i = 1; i < W - 1; i++) {
          const k = i + j * W;
          u[k] -= (p[k + 1] - p[k - 1]) / 2;
          v[k] -= (p[k + W] - p[k - W]) / 2;
        }
      const roce = Math.exp(-2.2 * dt);
      let queda = 0;
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
          const k = i + j * W;
          const [x, y] = [i - u[k] * dt, j - v[k] * dt];
          u2[k] = leer(u, x, y) * roce;
          v2[k] = leer(v, x, y) * roce;
          d2[k] = Math.max(0, leer(d, x, y) - dt / DURA);
          queda = Math.max(queda, d2[k]);
        }
      // El filo va a lo largo del borde y siempre igual de delgado, por suave que sea la mancha
      for (let j = 1; j < H - 1; j++)
        for (let i = 1; i < W - 1; i++) {
          const k = i + j * W;
          const cuesta = Math.hypot(d2[k + 1] - d2[k - 1], d2[k + W] - d2[k - W]) / 2;
          const lejos = (d2[k] - 0.43) / (cuesta + 0.01) / FILO;
          datos[k * 2] = d2[k] * 255;
          datos[k * 2 + 1] = Math.exp(-lejos * lejos) * 255;
        }
      [d, d2, u, u2, v, v2] = [d2, d, u2, u, v2, v];
      activo = queda > 0.02;
      if (!activo) [u, v, d].forEach((c) => c.fill(0));
      textura!.needsUpdate = true;
      VELO.uActivo.value = activo ? 1 : 0;
    },
    soltar() {
      cancelar();
      textura?.dispose();
      VELO.uGrietas.value?.dispose();
      VELO.uNinja.value = VELO.uActivo.value = 0;
      VELO.uVelo.value = VELO.uGrietas.value = null;
    },
  };
}
