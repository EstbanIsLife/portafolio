import { useSyncExternalStore } from "react";
import { CLAVE, CLAVE_AUTO } from "./noche";

/**
 * Lo que se escoge en el menú de gráficos (Graficos.tsx). Se guarda en el navegador.
 * Lite: el gato grabado (GatoLite.tsx). Máxima: dibujado pelo por pelo (Gato3D.tsx).
 */
export type Modo = "auto" | "lite" | "maxima";
export type Nivel = 0 | 1 | 2;
export type Ajustes = {
  modo: Modo;
  nitidez: Nivel;
  pelo: Nivel;
  sombras: boolean;
  ninja: boolean;
  caminata: boolean;
  entrada: boolean;
  contador: boolean;
};

export const DE_FABRICA: Ajustes = {
  modo: "auto",
  nitidez: 1,
  pelo: 2,
  sombras: true,
  ninja: true,
  caminata: true,
  entrada: true,
  contador: false,
};

const guardado = (clave: string) => {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
};
const guardar = (clave: string, valor: string) => {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    // Sin permiso para guardar, vale hasta cerrar la página
  }
};

let ajustes: Ajustes | undefined;
let decidido: "lite" | "maxima" | undefined;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

function leer(): Ajustes {
  if (!ajustes) {
    try {
      ajustes = { ...DE_FABRICA, ...JSON.parse(guardado(CLAVE) ?? "{}") };
    } catch {
      ajustes = DE_FABRICA;
    }
  }
  return ajustes!;
}

export function cambiar(parte: Partial<Ajustes>) {
  ajustes = { ...leer(), ...parte };
  guardar(CLAVE, JSON.stringify(ajustes));
  avisar();
}

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
};
export const useAjustes = () => useSyncExternalStore(suscribir, leer, () => DE_FABRICA);
/** La versión que se ve, o undefined mientras no se sabe (en el servidor). */
export const useVersion = () => useSyncExternalStore(suscribir, version, () => undefined);

export function version(): "lite" | "maxima" {
  const { modo } = leer();
  if (modo !== "auto") return modo;
  if (!decidido) {
    const antes = guardado(CLAVE_AUTO);
    decidido = antes === "lite" || antes === "maxima" ? antes : medirEquipo();
    guardar(CLAVE_AUTO, decidido);
  }
  return decidido;
}

/** El gato en vivo no dio la talla en este equipo: el modo automático pasa a Lite. */
export function bajarALite() {
  decidido = "lite";
  guardar(CLAVE_AUTO, "lite");
  avisar();
}

let sinGrafica = false;
/** El navegador no tiene aceleración gráfica: no hay WebGL, o lo imita con el procesador. */
export function anotarSinGrafica() {
  sinGrafica = true;
  avisar();
}
export const useSinGrafica = () =>
  useSyncExternalStore(
    suscribir,
    () => sinGrafica,
    () => false,
  );

/**
 * Lo que tarda como mucho cada pasada de la prueba, en ms, para dibujar el gato en vivo. Una
 * Intel UHD tarda unos 2 y lo dibuja a 5 cuadros por segundo.
 */
const RAPIDO = 0.5;

/** Le pone a la tarjeta gráfica un trabajo corto y mira cuánto tarda. */
export function medirPasada() {
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = 512;
  const gl = lienzo.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!gl) return Infinity;
  const programa = gl.createProgram();
  for (const [tipo, codigo] of [
    [
      gl.VERTEX_SHADER,
      "void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.0-1.0,0,1);}",
    ],
    [
      gl.FRAGMENT_SHADER,
      `precision highp float;out vec4 c;void main(){vec2 p=gl_FragCoord.xy*0.013;float s=0.0;
      for(int i=0;i<90;i++){p=vec2(p.x*0.8-p.y*0.6,p.x*0.6+p.y*0.8)+0.37;s+=fract(sin(dot(p,vec2(12.9,78.2)))*43.7);}
      c=vec4(s/90.0);}`,
    ],
  ] as const) {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, `#version 300 es\n${codigo}`);
    gl.compileShader(s);
    gl.attachShader(programa, s);
  }
  gl.linkProgram(programa);
  gl.useProgram(programa);
  const punto = new Uint8Array(4);
  const pasadas = (n: number) => {
    const antes = performance.now();
    for (let i = 0; i < n; i++) gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, punto); // espera a que termine
    return (performance.now() - antes) / n;
  };
  // La primera arma el programa y despierta a la tarjeta gráfica
  pasadas(2);
  let mejor = pasadas(4);
  // Si va rápido insiste un rato: los celulares tardan en acelerar, y su reloj no es fino
  const hasta = performance.now() + 60;
  while (mejor < RAPIDO * 6 && performance.now() < hasta) mejor = Math.min(mejor, pasadas(16));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return mejor;
}

const medirEquipo = () => (medirPasada() < RAPIDO ? "maxima" : "lite");

/** Cuadros que ha dibujado el gato, para el contador. */
export const cuenta = { gato: 0 };
