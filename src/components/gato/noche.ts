/**
 * Cada vez que se abre la página, empieza a oscuras: solo se ven los ojos del gato, titila la
 * luz roja y después se enciende todo. Lo oscuro es un velo de CSS (globals.css) que
 * se pone antes de pintar la página, con el atributo `data-noche` de <html>.
 */
/** Dónde se guarda lo que se escoge en el menú de gráficos (ver ajustes.ts). */
export const CLAVE = "graficos";
/** Lo que decidió el modo automático para este equipo. */
export const CLAVE_AUTO = "graficos-auto";

/** Si el gato no llega en este tiempo, la página se enciende sin él. */
const PACIENCIA = 8000;

/** Se escribe en la página para que corra antes de que se pinte. Al volver desde otra página del sitio no corre. */
export const guionNoche = `(()=>{try{
const d=document.documentElement;
if(matchMedia("(prefers-reduced-motion: reduce)").matches||location.hash)return;
const g=JSON.parse(localStorage.getItem("${CLAVE}")||"{}");
if(g.entrada===false||g.modo==="lite"||(g.modo!=="maxima"&&localStorage.getItem("${CLAVE_AUTO}")==="lite"))return;
d.dataset.noche="espera";
setTimeout(()=>{if(d.dataset.noche==="espera")delete d.dataset.noche},${PACIENCIA});
}catch{}})()`;

/** Quita el velo de una vez. */
export function amanecer() {
  delete document.documentElement.dataset.noche;
}

const tramo = (t: number, desde: number, hasta: number) => {
  const u = Math.min(1, Math.max(0, (t - desde) / (hasta - desde)));
  return u * u * (3 - 2 * u);
};

// En segundos desde que el gato está listo
const ABRE = [0.15, 0.5];
const PARPADEA = 0.98;
const TITILA = 1.4;
const ENCIENDE = [1.75, 2.35];
const FIN = 2.7;

export type Noche = ReturnType<typeof crearNoche>;

/** El guion de la entrada, o null si no toca. */
export function crearNoche() {
  const raiz = document.documentElement;
  if (raiz.dataset.noche !== "espera") return null;
  raiz.dataset.noche = "gato";
  let t = 0;
  let prisa = 1;
  const apurar = () => {
    // Quien quiere usar la página no tiene por qué esperar
    prisa = 5;
  };
  const gestos = ["wheel", "touchmove", "keydown", "pointerdown"] as const;
  gestos.forEach((g) => window.addEventListener(g, apurar, { passive: true }));

  const noche = {
    /** Luces rojas de contorno, luz principal y párpados (1 = cerrados). */
    roja: 0,
    blanca: 0,
    parpados: 1,
    /** Hacia dónde mira mientras tanto. */
    mira: { x: 0, y: 0 },
    /** Avanza y abre el velo desde (x, y), en píxeles. Devuelve false al terminar. */
    avanzar(dt: number, x: number, y: number) {
      t += Math.min(dt, 0.1) * prisa;
      const guino = Math.max(0, 1 - Math.abs(t - PARPADEA) / 0.12);
      noche.parpados = Math.max(1 - tramo(t, ABRE[0], ABRE[1]), guino);
      noche.mira.x = t < 0.6 ? 0 : t < PARPADEA ? -0.8 : t < TITILA ? 0.25 : 0;
      noche.mira.y = t < TITILA ? 0.1 : 0;
      // La roja falla dos veces, como un letrero viejo, y se queda
      const s = t - TITILA;
      noche.roja = s < 0 ? 0 : s < 0.07 ? 0.8 : s < 0.14 ? 0.05 : s < 0.2 ? 0.55 : s < 0.27 ? 0.1 : 1;
      noche.blanca = tramo(t, ENCIENDE[0], ENCIENDE[1]);
      raiz.style.setProperty("--luz-x", `${x}px`);
      raiz.style.setProperty("--luz-y", `${y}px`);
      raiz.style.setProperty("--luz-r", `${tramo(t, ENCIENDE[0], FIN) * 240}vmax`);
      if (t < FIN) return true;
      noche.soltar();
      return false;
    },
    soltar() {
      gestos.forEach((g) => window.removeEventListener(g, apurar));
      ["--luz-x", "--luz-y", "--luz-r"].forEach((p) => raiz.style.removeProperty(p));
      amanecer();
    },
  };
  return noche;
}
