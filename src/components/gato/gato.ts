import * as THREE from "three";
import { crearBigotes, crearOjo } from "./cara";
import { crearCola, crearEsqueleto, pesar } from "./esqueleto";
import { crearMechones } from "./mechones";
import { LUCES, peinar, ponerPelo, type Dibujo, type Peine } from "./pelaje";
import type { Tajada } from "./foto";
import type { crearSombra } from "./sombra";
import { glslVelo, VELO } from "./velo";
import { crearVisible } from "./visible";

const GIRO_MAX = 0.72;
const INCLINACION_MAX = 0.36;

const flujo = new THREE.Vector3();
const haciaOreja = new THREE.Vector3();
const NARIZ = new THREE.Vector3(0, 0.17, 0.46);

// Hacia dónde crece el pelo en cada zona.
const peinarCabeza: Peine = (p) => {
  flujo.copy(p).sub(NARIZ).normalize();
  // Pasa poco a poco de la frente a la oreja, sin costura
  flujo.lerp(haciaOreja.set(p.x * 1.5, 1, -0.2).normalize(), THREE.MathUtils.smoothstep(p.y, 0.3, 0.52));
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

const { smoothstep: paso } = THREE.MathUtils;
/** Lomo y ancas: franjas que bajan por los costados, rotas como en un atigrado real. */
const dibujarCuerpo: Dibujo = ({ x, y, z }, n) => ({
  raya: paso(Math.sin(z * 25 + n * 4.5 + Math.abs(x) * 5), 0.1, 0.8) * paso(y + n * 0.3, 0.45, 0.75),
  minimo: y < 0.1 ? 0.07 : 0.17, // corto en las patas: se marcan los dedos
});
/** La frente lleva la "M" de los atigrados y las mejillas dos líneas que salen del ojo. */
const dibujarCabeza: Dibujo = ({ x, y, z }, n) => {
  const ax = Math.abs(x);
  const frente = Math.cos((ax / (1 + (y - 0.34) * 1.5)) * 92 + n * 1.4);
  const enFrente = paso(y, 0.32, 0.37) * paso(-y, -0.56, -0.46) * paso(-ax, -0.19, -0.15);
  const mejilla = Math.cos((y - 0.235 + (0.3 - z) * 0.3) * 78 + n * 1.6);
  const enMejilla = paso(ax, 0.165, 0.205) * paso(y, 0.08, 0.13) * paso(-y, -0.34, -0.28);
  const nuca = Math.sin(z * 34 + n * 4) * paso(-z, -0.05, 0.05);
  const ojo = Math.hypot((ax - OJO.x) / 1.32, y - OJO.y);
  const cerca = paso(z, 0.2, 0.25);
  return {
    raya: Math.max(
      paso(frente, 0.05, 0.6) * enFrente,
      paso(mejilla, 0.1, 0.65) * enMejilla,
      paso(nuca, 0.2, 0.8) * 0.8,
    ),
    contorno: 0.85 * paso(-ojo, -0.071, -0.06) * cerca,
    minimo: ojo < 0.085 && cerca ? 0 : 0.22,
  };
};
const OJO = new THREE.Vector2(0.122, 0.26);

const COLORES = LUCES.uLuzColor.value.map((c) => c.clone());

/** `rojas`: fuerza de las luces de contorno. */
export function iluminar(escena: THREE.Scene, rojas = 1) {
  // Solo para nariz, párpados y bigotes: el pelo y los ojos calculan su propia luz.
  const luz = (color: number, fuerza: number, x: number, y: number, z: number) => {
    const l = new THREE.DirectionalLight(color, fuerza);
    l.position.set(x, y, z);
    escena.add(l);
    return l;
  };
  const cielo = new THREE.HemisphereLight(0xffffff, 0x330000, 0.5);
  escena.add(cielo);
  const principal = luz(0xfff0ea, 2.2, -2.2, 3.2, 4);
  const contorno = [
    luz(0xff1a0c, 5 * rojas, 3.4, 2.2, -1.6),
    luz(0xff1a0c, 4 * rojas, -3.4, 2.4, -1.8),
  ];
  const plenas = [cielo, principal, ...contorno].map((l) => l.intensity);
  const direccion = LUCES.uLuzDir.value[0];
  const mover = (x: number, y: number) => {
    principal.position.set(-3 + x * 1.8, 4.1 - y * 0.8, 3.2);
    direccion.copy(principal.position).normalize();
  };
  mover(0, 0);
  /** Baja las luces rojas de contorno y el resto (0..1). */
  const atenuar = (roja: number, blanca: number) => {
    [cielo, principal, ...contorno].forEach((l, i) => {
      l.intensity = plenas[i] * (i < 2 ? blanca : roja);
    });
    LUCES.uLuzColor.value.forEach((c, i) => {
      c.copy(COLORES[i]).multiplyScalar(i ? roja : blanca);
    });
    LUCES.uAmbiente.value = blanca;
  };
  /** Dirección de la luz principal, y cómo correrla (-1..1). */
  return { direccion, mover, atenuar };
}

/** Hasta tres luces cercanas que tiñen el pelo. */
export const crearPuntos = () => ({
  uPuntoSitio: { value: [0, 1, 2].map(() => new THREE.Vector3(0, 9, 0)) },
  uPuntoColor: { value: [0, 1, 2].map(() => new THREE.Color(0, 0, 0)) },
});

/**
 * Le pone pelo, ojos, bigotes y esqueleto al modelo de gato.glb.
 * `puntos`: luces cercanas. `zarpa`: valores del zarpazo sentado (ver altar/zarpazo.ts).
 * `hebras`: parte de los pelos sueltos que se crean.
 */
export function vestirGato(
  gato: THREE.Object3D,
  sombra: Pick<ReturnType<typeof crearSombra>, "uniformes" | "proyecta">,
  puntos = crearPuntos(),
  zarpa: Record<string, { value: unknown }> = {},
  hebras = 1,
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
  const avance = mallaCola.geometry.attributes._avance;
  /** Anillos en la cola, y la punta oscura. */
  const dibujarCola: Dibujo = (_, n, i) => ({
    raya: Math.max(
      paso(Math.sin(avance.getX(i) * 48 + n * 1.5), 0.1, 0.8) * 0.95,
      paso(avance.getX(i), 0.88, 0.95),
    ),
  });
  const luces = { ...sombra.uniformes, ...puntos };
  const pelos = [
    ponerPelo(
      cuerpo,
      24,
      uTiempo,
      dibujarCuerpo,
      peinarPie,
      { uHuesos: { value: esqueleto.matrices }, uSentado, ...luces, ...zarpa },
      Math.ceil(100000 * hebras),
    ),
    ponerPelo(
      mallaCola,
      24,
      uTiempo,
      dibujarCola,
      undefined,
      { uHuesos: { value: cola.matrices }, ...luces },
      Math.ceil(16000 * hebras),
    ),
    ponerPelo(
      cabeza,
      22,
      uTiempo,
      dibujarCabeza,
      peinarCabeza,
      { uAcostado: { value: 1 }, ...luces },
      Math.ceil(48000 * hebras),
    ),
  ];
  pelos.forEach((p) => sombra.proyecta(p.malla, p.silueta, p.forma));
  const visible = crearVisible(
    pelos.map(({ malla, forma, mostrar }, i) => ({
      malla,
      mostrar,
      indice: forma.index!.array,
      huesos: [esqueleto.matrices, cola.matrices, undefined][i],
      uSentado: i ? undefined : uSentado,
      acostado: i === 2 ? 1 : 0,
    })),
  );
  const nariz = nodo("Nariz") as THREE.Mesh;
  nariz.geometry.computeVertexNormals();
  const cuero = new THREE.MeshPhysicalMaterial({
    color: 0xc27a70,
    roughness: 0.62,
    clearcoat: 0.3,
    clearcoatRoughness: 0.5,
  });
  // Granitos de la nariz: la luz se quiebra en cada uno
  cuero.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, VELO);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPoro;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPoro = position;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vPoro;
        ${glslVelo}
        vec3 poro(vec3 p) {
          vec3 i = floor(p), cerca = vec3(9.0);
          for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) {
            vec3 c = i + vec3(x, y, z);
            vec3 d = c + 0.5 + 0.35 * sin(c.yzx * 12.9 + c.zxy * 78.2) - p;
            if (dot(d, d) < dot(cerca, cerca)) cerca = d;
          }
          return cerca;
        }`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        vec3 grano = poro(vPoro * 330.0);
        normal = normalize(normal - normalize((viewMatrix * vec4(grano, 0.0)).xyz) * dot(grano, grano) * 0.6);
        diffuseColor.rgb *= 1.0 - 0.5 * dot(grano, grano);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.035, 0.08), descubrir(0.0).x);`,
      );
  };
  nariz.material = cuero;
  const ojos = [crearOjo(nodo("OjoL")), crearOjo(nodo("OjoR"))];
  ojos.forEach((o) => o.cerrar(0));
  const bigotes = crearBigotes();
  bigotes.children.forEach((b) => (b.renderOrder = 2));
  const mechones = crearMechones(cabeza.geometry, uTiempo, luces);
  cabeza.add(bigotes, mechones);

  const { clamp, damp } = THREE.MathUtils;
  let parpadeo = performance.now() + 2500;
  let pupila = 0.2;

  return {
    gato,
    cabeza,
    uSentado,
    esqueleto,
    cola,
    ojos,
    /** Las tres pieles con su postura, para calcular cuánto se corrió cada punto. */
    moldes: pelos.map(({ malla, forma }, i) => ({
      malla,
      forma,
      huesos: [esqueleto.matrices, cola.matrices, undefined][i],
      uSentado: i ? undefined : uSentado,
      uTiempo,
      acostado: i === 2 ? 1 : 0,
    })),
    /** Deja para dibujar solo el pelaje que ve la cámara. Sin llamarla se dibuja entero. */
    visible,
    /** El gato en tajadas para dibujarlo de a poco (ver foto.ts). `sala`: piso y pared. */
    tajadas(sala: THREE.Object3D) {
      const [torso, rabo, testa] = pelos;
      // Parejas: cada una tarda más o menos lo mismo
      const [capas, hebras] = testa.tajadas(1, 1);
      const cola = rabo.tajadas(1, 1);
      const suelto: THREE.Object3D[] = [nariz, mechones, ...bigotes.children];
      return {
        cuerpo: [
          ...torso.tajadas(4, 3),
          { mallas: cola.flatMap((t) => t.mallas), preparar: cola[0].preparar },
          { mallas: sala.children },
        ] as Tajada[],
        cabeza: [
          // El pelo del pecho tapa el cuello
          { ...capas, mallas: [torso.crearTapa(), ...capas.mallas] },
          {
            mallas: [...hebras.mallas, ...suelto, ...ojos.flatMap((o) => o.piezas)],
            remate: (antes) => ojos.forEach((o) => o.ahuecar(antes)),
          },
        ] as Tajada[],
      };
    },
    /** Pelos sueltos, uno por uno, y capas de abajo: 1 = todos. `cuales`: qué pieles. */
    poblar: (fraccion: number, capas = 1, cuales = [0, 1, 2]) =>
      cuales.forEach((i) => pelos[i].poblar(fraccion, capas)),
    parpadear() {
      parpadeo = performance.now();
    },
    /** Mirada (-1..1 desde la cabeza), respiración y parpadeo. `parpados`: cierre mínimo.
     * `tope`: lo más rápido que gira la cabeza, en radianes por segundo. */
    animar(ahora: number, dt: number, mira: { x: number; y: number }, rumbo = 0, correr = 0, parpados = 0, tope = 1e3) {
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
      const vuelta = damp(giro.y, cuello, (tope < 9 ? 6 : 4.5) + correr * 6, dt) - giro.y;
      const maximo = (tope + correr * 6) * dt;
      giro.y += clamp(vuelta, -maximo, maximo);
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
        o.cerrar(Math.max(parpados, cierre));
        o.dilatar(pupila);
      });
    },
  };
}
