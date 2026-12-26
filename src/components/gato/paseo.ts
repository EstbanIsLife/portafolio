import * as THREE from "three";
import { apoyoNatural, type crearCola, type crearEsqueleto, PATAS } from "./esqueleto";

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;

const Y = new THREE.Vector3(0, 1, 0);

/** Velocidades en unidades por segundo (el cuerpo mide 1,3) para un borde a 3,2. */
const GALOPE = 8.5;
const TROTE = 6.5;
const IMPULSO = 26;
const FRENADO = 9;
const LEVANTARSE = 0.24;
const SENTARSE = 0.3;

/** Momento del ciclo en que pisa cada pata: DI, DD, TI, TD. */
const ANDARES = {
  galope: [0.45, 0.57, 0, 0.1],
  trote: [0.5, 0.04, 0, 0.54],
};

type Estado = "fuera" | "entrando" | "quieto" | "saliendo";

type Partes = {
  gato: THREE.Object3D;
  cabeza: THREE.Object3D;
  /** 1 sentado, 0 de pie: cuánto se amolda la malla a la forma sentada. */
  uSentado: { value: number };
  esqueleto: ReturnType<typeof crearEsqueleto>;
  cola: ReturnType<typeof crearCola>;
};

/**
 * El recorrido del gato: arranca de un salto, sale corriendo por la derecha y
 * vuelve a entrar al trote. Las patas se plantan en el piso y no se mueven de ahí
 * hasta su siguiente paso; el esqueleto se acomoda al cuerpo que avanza encima.
 */
export function crearPaseo(p: Partes) {
  let estado: Estado = "fuera";
  /** 0 sentado, 1 de pie */
  let pose = 0;
  let rumbo = 0;
  let giroPrevio = 0;
  let borde = 3;
  let velocidad = 0;
  let fase = 0;
  let andar = ANDARES.trote;
  let correr = 0;
  let curva = 0;
  let colaAtras = 0;
  let colaLado = 0;

  const pos = p.gato.position;
  const avance = new THREE.Vector3();
  const natural = new THREE.Vector3();
  const destino = new THREE.Vector3();

  const patas = PATAS.map(() => ({
    mundo: new THREE.Vector3(),
    desde: new THREE.Vector3(),
    enAire: false,
    alza: 0,
    apoyo: { punto: new THREE.Vector3(), vuelo: 0 },
  }));
  const apoyos = patas.map((q) => q.apoyo);

  const aMundo = (v: THREE.Vector3) => v.applyAxisAngle(Y, rumbo).add(pos);
  const plantar = () =>
    patas.forEach((q, n) => {
      aMundo(apoyoNatural(n, pose, q.mundo));
      q.enAire = false;
      q.alza = 0;
      q.apoyo.vuelo = 0;
    });

  /** Mueve cada pata: apoyada se queda en su punto; en el aire busca el siguiente. */
  const pisar = (dt: number) => {
    const rapido = smoothstep(velocidad, 1, 8);
    const apoyada = lerp(0.6, 0.36, rapido);
    const zancada = lerp(0.8, 2.3, rapido);
    let ritmo = velocidad / zancada;
    // Aunque no avance, da pasos mientras las patas no estén en su sitio.
    const pendiente = patas.some(
      (q, n) =>
        q.enAire || aMundo(apoyoNatural(n, pose, natural)).distanceTo(q.mundo) > 0.1,
    );
    if (pendiente) ritmo = Math.max(ritmo, 3.4);
    fase = (fase + ritmo * dt) % 1;

    patas.forEach((q, n) => {
      const f = (fase + andar[n]) % 1;
      if (f < apoyada || (!pendiente && !velocidad)) {
        if (q.enAire) q.mundo.y = 0;
        q.enAire = false;
        q.alza = q.apoyo.vuelo = 0;
        return;
      }
      if (!q.enAire) {
        q.enAire = true;
        q.desde.copy(q.mundo);
      }
      const u = (f - apoyada) / (1 - apoyada);
      const falta = ((1 - u) * (1 - apoyada) + apoyada / 2) / Math.max(ritmo, 0.1);
      aMundo(apoyoNatural(n, pose, destino)).addScaledVector(avance, velocidad * falta);
      q.mundo.lerpVectors(q.desde, destino, u * u * (3 - 2 * u));
      const arco = Math.sin(Math.PI * Math.pow(u, 0.8));
      const lejos = clamp(q.desde.distanceTo(destino) / 0.5, 0.25, 1);
      q.alza = arco * lerp(0.1, 0.2, rapido) * lejos;
      q.apoyo.vuelo = arco * lejos;
    });
  };

  const posar = () => {
    const s = smoothstep(pose, 0, 1);
    p.uSentado.value = 1 - s;
    p.gato.rotation.y = rumbo;

    patas.forEach((q) => {
      q.apoyo.punto.copy(q.mundo).sub(pos).applyAxisAngle(Y, -rumbo);
      q.apoyo.punto.y = q.alza;
    });
    const ciclo = fase * Math.PI * 2;
    const galopa = andar === ANDARES.galope ? correr : 0;
    const trota = correr - galopa;
    p.esqueleto.posar({
      pose: s,
      altura:
        -0.045 * s -
        0.03 * correr +
        galopa * 0.05 * Math.sin(ciclo - 0.6) +
        trota * 0.028 * Math.sin(ciclo * 2 - 0.9),
      arco: galopa * Math.cos(ciclo - 5.6),
      cabeceo: galopa * 0.06 * Math.sin(ciclo + 0.3),
      curva,
      carrera: correr * s,
      apoyos,
    });

    p.cabeza.position.copy(p.esqueleto.cuello);
    p.cola.posar(p.esqueleto.matrices[0], s, colaAtras, colaLado);
  };

  return {
    get estado() {
      return estado;
    },
    get rumbo() {
      return rumbo;
    },
    /** 0..1: qué tan rápido va. */
    get correr() {
      return correr;
    },
    /** Aparece ya sentado, sin caminar. */
    sentar() {
      estado = "quieto";
      pose = rumbo = giroPrevio = velocidad = correr = curva = 0;
      pos.set(0, 0, 0);
      plantar();
      posar();
    },
    /** Entra desde `x`, justo fuera del borde derecho. */
    entrar(x: number) {
      estado = "entrando";
      andar = ANDARES.trote;
      pose = 1;
      rumbo = giroPrevio = -Math.PI / 2;
      borde = x;
      pos.set(x, 0, 0);
      velocidad = TROTE;
      correr = colaAtras = 0.8;
      curva = colaLado = 0;
      plantar();
      posar();
    },
    salir() {
      if (estado === "fuera" || estado === "saliendo") return;
      estado = "saliendo";
      andar = ANDARES.galope;
      // Empieza empujando con las patas de atrás
      fase = 0;
    },
    esconder() {
      estado = "fuera";
    },
    ponerBorde(x: number) {
      borde = x;
    },
    avanzar(dt: number) {
      if (estado === "fuera" || estado === "quieto" || !dt) return;
      // En pantallas anchas corre más, para tardar lo mismo.
      const escala = Math.max(1, borde / 3.2);
      let meta = 0;

      if (estado === "entrando") {
        const x = Math.max(0, pos.x);
        velocidad = Math.min(TROTE * escala, 0.7 + Math.sqrt(2 * FRENADO * escala * x));
        // Gira hacia el visitante en los últimos pasos y se sienta sin detenerse.
        meta = lerp(0, -Math.PI / 2, smoothstep(x, 0.12, 0.75));
        avance.set(-1, 0, 0);
        if (x <= velocidad * dt) {
          velocidad = 0;
          pos.x = 0;
        }
        if (x < 0.12 && Math.abs(rumbo) < 0.95) pose = Math.max(0, pose - dt / SENTARSE);
        rumbo = damp(rumbo, meta, 13, dt);
        if (pose === 0 && Math.abs(rumbo) < 0.02) {
          estado = "quieto";
          rumbo = 0;
        }
      } else {
        meta = Math.PI / 2;
        pose = Math.min(1, pose + dt / LEVANTARSE);
        rumbo = damp(rumbo, meta, 13, dt);
        if (pose > 0.35 && rumbo > 0.2)
          velocidad = Math.min(GALOPE * escala, velocidad + IMPULSO * escala * dt);
        avance.set(Math.sin(rumbo), 0, Math.cos(rumbo) * 0.5);
        if (pos.x > borde) estado = "fuera";
      }

      pos.addScaledVector(avance, velocidad * dt);
      const vuelta = (rumbo - giroPrevio) / dt;
      giroPrevio = rumbo;
      curva = damp(curva, clamp(vuelta * 0.16, -1, 1), 12, dt);
      correr = damp(correr, smoothstep(velocidad, 1.5, 7), 14, dt);
      colaAtras = damp(colaAtras, correr * 0.95, 8, dt);
      colaLado = damp(colaLado, clamp(-vuelta * 0.12, -0.8, 0.8), 7, dt);
      pisar(dt);
      posar();
    },
  };
}
