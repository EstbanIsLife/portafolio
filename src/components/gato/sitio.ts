import * as THREE from "three";

// Encuadre, en unidades del modelo (el gato mide unos 2,6 de alto).
export const ALTO_VISTA = 2.56;
export const ANCHO_VISTA = 2.35;
export const CENTRO = new THREE.Vector3(0.1, 1.11, 0);
export const CAMPO = 22;
/** Avance de otra sección a partir del cual el gato se va. */
export const SE_VA = 0.08;

/** Las secciones de la página y el rincón del gato en cada una (ver Segmentos.tsx). */
export function crearSitio() {
  const segmentos = [...document.querySelectorAll<HTMLElement>("[data-segmento]")];
  const rincones = segmentos.map((s) => s.querySelector<HTMLElement>("[data-gato]"));
  const avanceDe = (i: number, nombre: string) =>
    Number(segmentos[i]?.style.getPropertyValue(nombre) || 0);
  return {
    rincones,
    /** La sección que ocupa más pantalla. */
    dominante() {
      for (let i = segmentos.length - 1; i > 0; i--) if (avanceDe(i, "--llegada") > 0.5) return i;
      return 0;
    },
    /** Cuánto le falta (o ya le quitaron) a una sección para ocupar toda la pantalla. */
    desvio: (i: number) =>
      Math.max(avanceDe(i, "--cubierta"), i ? 1 - avanceDe(i, "--llegada") : 0),
    aLaVista(i: number) {
      const r = rincones[i]?.getBoundingClientRect();
      return !!r && r.top > -r.height && r.bottom < window.innerHeight + r.height * 0.3;
    },
  };
}
export type Sitio = ReturnType<typeof crearSitio>;

/**
 * Encuadra el gato en su rincón. El lienzo se sale del rincón `largo` unidades a cada lado
 * del gato y, si `hastaElBorde`, llega al borde derecho de la pantalla.
 */
export function encuadrarEn(
  camara: THREE.PerspectiveCamera,
  rincon: HTMLElement,
  largo: number,
  hastaElBorde: boolean,
) {
  const [w, h] = [rincon.offsetWidth, rincon.offsetHeight];
  if (!w || !h) return null;
  const tan = Math.tan(THREE.MathUtils.degToRad(CAMPO / 2));
  const distancia = Math.max(ALTO_VISTA, (ANCHO_VISTA * h) / w) / 2 / tan;
  const unidad = h / (2 * tan * distancia); // píxeles por unidad del modelo
  const { left } = rincon.getBoundingClientRect();
  const borde = Math.max(w, document.documentElement.clientWidth - left);
  const derecha = hastaElBorde ? borde : Math.min(borde, w / 2 + largo * unidad);
  const margen = {
    x: Math.ceil(Math.max(0, largo * unidad - w / 2)),
    y: Math.ceil(h * 0.08),
  };
  const ancho = Math.ceil(derecha + margen.x);
  const alto = h + margen.y * 2;
  camara.aspect = w / h;
  camara.position.set(CENTRO.x, CENTRO.y + 0.35, distancia);
  camara.lookAt(CENTRO);
  camara.setViewOffset(w, h, -margen.x, -margen.y, ancho, alto);
  camara.updateMatrixWorld();
  return { ancho, alto, margen, unidad, borde: CENTRO.x + (derecha - w / 2) / unidad };
}

/** Si el puntero está sobre el gato sentado en `rincon`, y no sobre algo que ya se puede usar. */
export function sobreElGato(e: MouseEvent, rincon: HTMLElement | null | undefined, holgura = 1) {
  if (!rincon) return false;
  if ((e.target as Element).closest?.("a, button, input, textarea, label, nav")) return false;
  const r = rincon.getBoundingClientRect();
  const alto = Math.min(r.height, (r.width * ALTO_VISTA) / ANCHO_VISTA);
  const x = (e.clientX - (r.left + r.width / 2)) / (alto * 0.26);
  const y = (e.clientY - (r.top + r.height / 2)) / (alto * 0.5);
  return x * x + y * y < holgura * holgura;
}

/** Toques seguidos al gato que abren el altar, y pausa máxima entre ellos. */
const TOQUES = 3;
const PAUSA_TOQUES = 1200;

/** Clics sobre el gato: cada uno lo hace parpadear, y varios seguidos abren el altar. */
export function crearToques(
  sobre: (e: MouseEvent) => boolean,
  tocar: () => void,
  abrir: () => void,
) {
  let toques = 0;
  let ultimo = 0;
  let senalado = false;
  const alTocar = (e: MouseEvent) => {
    if (!sobre(e)) return;
    const ahora = performance.now();
    toques = ahora - ultimo < PAUSA_TOQUES ? toques + 1 : 1;
    ultimo = ahora;
    tocar();
    if (toques < TOQUES) return;
    toques = 0;
    abrir();
  };
  const senalar = (e: MouseEvent) => {
    const si = sobre(e);
    if (si === senalado) return;
    senalado = si;
    document.body.style.cursor = si ? "pointer" : "";
  };
  window.addEventListener("click", alTocar);
  window.addEventListener("mousemove", senalar, { passive: true });
  return () => {
    window.removeEventListener("click", alTocar);
    window.removeEventListener("mousemove", senalar);
    document.body.style.cursor = "";
  };
}

/** A dónde mira el gato, en el rango -1..1 desde la cabeza: al cursor o, sin él, alrededor. */
export function crearMirada(lienzo: HTMLElement, camara: THREE.Camera, cabeza: THREE.Object3D) {
  const mira = { x: 0, y: 0 };
  const enPantalla = new THREE.Vector3();
  let ultimoGesto = -Infinity;
  let distraccion = 0;
  const alMover = (e: PointerEvent) => {
    const r = lienzo.getBoundingClientRect();
    cabeza.getWorldPosition(enPantalla).project(camara);
    const cx = r.left + ((enPantalla.x + 1) / 2) * r.width;
    const cy = r.top + ((1 - enPantalla.y) / 2) * r.height - r.height * 0.12;
    const alcance = Math.max(320, window.innerWidth * 0.4);
    mira.x = THREE.MathUtils.clamp((e.clientX - cx) / alcance, -1, 1);
    mira.y = THREE.MathUtils.clamp((e.clientY - cy) / (alcance * 0.75), -1, 1);
    ultimoGesto = performance.now();
  };
  window.addEventListener("pointermove", alMover, { passive: true });
  window.addEventListener("pointerdown", alMover, { passive: true });
  return {
    mira,
    /** Sin cursor (celular) o tras un rato quieto, mira alrededor. */
    avanzar(ahora: number) {
      if (ahora - ultimoGesto < 5000 || ahora < distraccion) return;
      mira.x = Math.random() * 1.6 - 0.9;
      mira.y = Math.random() * 0.8 - 0.3;
      distraccion = ahora + 1800 + Math.random() * 2600;
    },
    soltar() {
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerdown", alMover);
    },
  };
}

/** Lo que tarda en irse y en aparecer, en ms. */
const SE_BORRA = 180;
const APARECE = 380;

/**
 * El cambio de sección sin caminar: el lienzo se borra, `llegar` pone al gato en la nueva y
 * vuelve a aparecer. Devuelve si hay algo que dibujar.
 */
export function crearRelevo(
  lienzo: HTMLElement,
  sitio: Sitio,
  llegar: (i: number) => void,
  desde: number,
) {
  let actual = desde;
  let instalado = true;
  let oculto = 0;
  const poner = (v: number, ms: number) => {
    lienzo.style.transition = `opacity ${ms}ms`;
    lienzo.style.opacity = String(v);
  };
  return (ahora: number) => {
    const i = sitio.dominante();
    const falta = sitio.desvio(i);
    if (i === actual && falta < 0.02) instalado = true;
    if (!oculto && (i !== actual || (instalado && falta > SE_VA))) {
      oculto = ahora;
      poner(0, SE_BORRA);
    }
    if (oculto && ahora - oculto > SE_BORRA && falta < 0.3 && sitio.aLaVista(i)) {
      // Al devolverse sin haber cambiado de sección, espera a que se destape
      if (i === actual && falta > SE_VA) return false;
      oculto = 0;
      instalado = falta < 0.02;
      actual = i;
      llegar(i);
      poner(1, APARECE);
    }
    return !oculto || ahora - oculto < SE_BORRA;
  };
}
