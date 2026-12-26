import * as THREE from "three";
import { crearBigotes, crearOjo } from "./cara";
import { crearCola, crearEsqueleto, pesar } from "./esqueleto";
import { LUCES, peinar, ponerPelo, type Peine } from "./pelaje";
import type { crearSombra } from "./sombra";

const GIRO_MAX = 0.72;
const INCLINACION_MAX = 0.36;

const flujo = new THREE.Vector3();
const NARIZ = new THREE.Vector3(0, 0.17, 0.46);

// Hacia dónde crece el pelo en cada zona.
const peinarCabeza: Peine = (p) => {
  flujo.copy(p).sub(NARIZ).normalize();
  if (p.y > 0.42) flujo.set(p.x * 1.5, 1, -0.2);
  if (p.y < 0.12) flujo.y -= (0.12 - p.y) * 8;
  return flujo;
};
const peinarSentado: Peine = (p) =>
  p.y < 0.14
    ? flujo.set(0, -0.3, 1) // Con remolinos leves: el pelo largo nunca cae perfectamente recto.
    : flujo.set(
        p.x * 0.5 +
          Math.sin(p.y * 8 + p.x * 6) * 0.22 +
          Math.sin(p.y * 19 - p.x * 15) * 0.12,
        -1,
        p.z < -0.2 ? -0.5 : 0.08,
      );
const peinarPie: Peine = (p) =>
  p.y < 0.42
    ? flujo.set(0, -1, p.y < 0.14 ? 0.8 : -0.15)
    : flujo.set(
        Math.sin(p.z * 8 + p.y * 6) * 0.2,
        -0.55 + Math.sin(p.z * 17 - p.x * 12) * 0.12,
        p.z > 0.35 ? -0.35 : -1,
      );

/** `rojas`: fuerza de las luces de contorno. */
export function iluminar(escena: THREE.Scene, rojas = 1) {
  // Solo para nariz, párpados y bigotes: el pelo y los ojos calculan su propia luz.
  const luz = (color: number, fuerza: number, x: number, y: number, z: number) => {
    const l = new THREE.DirectionalLight(color, fuerza);
    l.position.set(x, y, z);
    escena.add(l);
    return l;
  };
  escena.add(new THREE.HemisphereLight(0xffffff, 0x330000, 0.5));
  const principal = luz(0xfff0ea, 2.2, -2.2, 3.2, 4);
  luz(0xff1a0c, 5 * rojas, 3.4, 2.2, -1.6);
  luz(0xff1a0c, 4 * rojas, -3.4, 2.4, -1.8);
  const direccion = LUCES.uLuzDir.value[0];
  const mover = (x: number, y: number) => {
    principal.position.set(-3 + x * 1.8, 4.1 - y * 0.8, 3.2);
    direccion.copy(principal.position).normalize();
  };
  mover(0, 0);
  /** Dirección de la luz principal, y cómo correrla (-1..1). */
  return { direccion, mover };
}

/** Hasta tres luces cercanas que tiñen el pelo. */
export const crearPuntos = () => ({
  uPuntoSitio: { value: [0, 1, 2].map(() => new THREE.Vector3(0, 9, 0)) },
  uPuntoColor: { value: [0, 1, 2].map(() => new THREE.Color(0, 0, 0)) },
});

/**
 * Le pone pelo, ojos, bigotes y esqueleto al modelo de gato.glb.
 * `puntos`: luces cercanas. `zarpa`: valores del zarpazo sentado (ver altar/zarpazo.ts).
 */
export function vestirGato(
  gato: THREE.Object3D,
  sombra: ReturnType<typeof crearSombra>,
  puntos = crearPuntos(),
  zarpa: Record<string, { value: unknown }> = {},
) {
  const nodo = (n: string) => gato.getObjectByName(n)!;
  const cuerpo = nodo("Cuerpo") as THREE.Mesh;
  const cabeza = nodo("Cabeza") as THREE.Mesh;
  const uTiempo = { value: 0 };
  const uSentado = { value: 1 };
  const esqueleto = crearEsqueleto();
  const mallaCola = nodo("Cola") as THREE.Mesh;
  const cola = crearCola(mallaCola.geometry);
  pesar(cuerpo.geometry);
  const { _sentado, _normal_sentado } = cuerpo.geometry.attributes;
  cuerpo.geometry.setAttribute(
    "aPeinadoSentado",
    peinar(_sentado, _normal_sentado, peinarSentado),
  );
  const luces = { ...sombra.uniformes, ...puntos };
  const pelos = [
    ponerPelo(cuerpo, 24, uTiempo, peinarPie, {
      uHuesos: { value: esqueleto.matrices },
      uSentado,
      ...luces,
      ...zarpa,
    }),
    ponerPelo(mallaCola, 22, uTiempo, undefined, {
      uHuesos: { value: cola.matrices },
      ...luces,
    }),
    ponerPelo(cabeza, 16, uTiempo, peinarCabeza, luces),
  ];
  pelos.forEach((p) => sombra.proyecta(p.malla, p.silueta));
  const nariz = nodo("Nariz") as THREE.Mesh;
  nariz.geometry.computeVertexNormals();
  nariz.material = new THREE.MeshPhysicalMaterial({
    color: 0xb86a5c,
    roughness: 0.42,
    clearcoat: 0.5,
    clearcoatRoughness: 0.35,
  });
  const ojos = [crearOjo(nodo("OjoL")), crearOjo(nodo("OjoR"))];
  ojos.forEach((o) => o.cerrar(0));
  cabeza.add(crearBigotes());

  const { clamp, damp } = THREE.MathUtils;
  let parpadeo = performance.now() + 2500;
  let pupila = 0.2;

  return {
    cabeza,
    uSentado,
    esqueleto,
    cola,
    /** 1 = todas las capas de pelo. */
    densidad: (fraccion: number) => pelos.forEach((p) => p.densidad(fraccion)),
    parpadear() {
      parpadeo = performance.now();
    },
    /** Mirada (-1..1 desde la cabeza), respiración y parpadeo. */
    animar(ahora: number, dt: number, mira: { x: number; y: number }, rumbo = 0, correr = 0) {
      const t = ahora / 1000;
      // Los ojos llegan primero y la cabeza los sigue.
      uTiempo.value = t % 1000;
      ojos.forEach(({ globo }) => {
        globo.rotation.y = damp(globo.rotation.y, mira.x * 0.34, 14, dt);
        globo.rotation.x = damp(globo.rotation.x, mira.y * 0.2, 14, dt);
      });
      const giro = cabeza.rotation;
      // De lado no alcanza a girar del todo hacia el cursor: solo voltea a ver.
      const cuello = clamp(
        (mira.x * GIRO_MAX - rumbo * 0.55) * (1 - correr * 0.85),
        -GIRO_MAX - 0.15,
        GIRO_MAX + 0.15,
      );
      giro.y = damp(giro.y, cuello, 4.5 + correr * 6, dt);
      giro.x = damp(giro.x, mira.y * INCLINACION_MAX, 4.5, dt);
      giro.z = damp(giro.z, -mira.x * 0.09, 3.5, dt);
      cuerpo.rotation.y = damp(cuerpo.rotation.y, mira.x * 0.06, 3, dt);
      cuerpo.scale.x = cuerpo.scale.z = 1 + Math.sin(t * 1.9) * 0.007;

      // Con el cursor cerca, la pupila se agranda como cuando va a cazar.
      const cerca = 1 - Math.min(1, Math.hypot(mira.x, mira.y) * 1.6);
      pupila = damp(pupila, 0.2 + cerca * 0.14, 3, dt);
      if (ahora > parpadeo + 230) {
        parpadeo = ahora + (Math.random() < 0.15 ? 140 : 2600 + Math.random() * 4200);
      }
      const cierre = ahora > parpadeo ? Math.sin(((ahora - parpadeo) / 230) * Math.PI) : 0;
      ojos.forEach((o) => {
        o.cerrar(Math.max(0, cierre));
        o.dilatar(pupila);
      });
    },
  };
}
