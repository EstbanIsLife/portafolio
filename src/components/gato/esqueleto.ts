import * as THREE from "three";

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * Esqueleto del gato de pie. El gato mira hacia +Z y su izquierda es +X.
 * Huesos: 0 pelvis, 1 pecho, 2 cuello y tres por pata (muslo, caña, pie).
 */
export const HUESOS = 15;

/** Articulaciones del torso: de pie (la forma en que está modelado) y sentado. */
const TORSO = {
  pie: [V(0, 0.72, -0.42), V(0, 0.78, 0), V(0, 0.8, 0.36), V(0, 1.04, 0.6)],
  sentado: [V(0, 0.5, -0.4), V(0, 0.76, -0.17), V(0, 1.08, 0.04), V(0, 1.54, 0.05)],
};

type Pata = {
  lado: number;
  delantera: boolean;
  /** Articulaciones en reposo: cadera, rodilla, tobillo, apoyo. */
  reposo: THREE.Vector3[];
  /** Dónde apoya sentado. */
  sentado: THREE.Vector3;
  /** Hacia dónde dobla la articulación del medio. */
  dobla: number;
};
const pata = (lado: number, delantera: boolean): Pata =>
  delantera
    ? {
        lado,
        delantera,
        reposo: [
          V(lado * 0.16, 0.64, 0.36),
          V(lado * 0.168, 0.36, 0.33),
          V(lado * 0.165, 0.11, 0.4),
          V(lado * 0.165, 0, 0.42),
        ],
        sentado: V(lado * 0.15, 0, 0.26),
        dobla: -1,
      }
    : {
        lado,
        delantera,
        reposo: [
          V(lado * 0.19, 0.6, -0.38),
          V(lado * 0.2, 0.44, -0.29),
          V(lado * 0.19, 0.27, -0.57),
          V(lado * 0.185, 0, -0.44),
        ],
        sentado: V(lado * 0.445, 0, 0.3),
        dobla: 1,
      };
/** Delantera izquierda, delantera derecha, trasera izquierda, trasera derecha. */
export const PATAS = [pata(1, true), pata(-1, true), pata(1, false), pata(-1, false)];

/** Reparte cada vértice entre los huesos que lo mueven. */
export function pesar(g: THREE.BufferGeometry) {
  const pos = g.attributes.position;
  const enPata = g.attributes._pata;
  const hueso = new Float32Array(pos.count * 4);
  const peso = new Float32Array(pos.count * 4);
  const cuello = TORSO.pie[3].clone().sub(TORSO.pie[2]).normalize();
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const pierna = enPata.getX(i);
    const alto = smoothstep(p.clone().sub(TORSO.pie[2]).dot(cuello), -0.06, 0.24);
    const pecho = smoothstep(p.z, -0.3, 0.26);
    const torso = alto > 0 ? [1, 2, alto] : [0, 1, pecho];
    const n = (p.z > 0 ? 0 : 2) + (p.x > 0 ? 0 : 1);
    const [, medio, tobillo] = PATAS[n].reposo;
    const base = 3 + n * 3;
    const cana = 1 - smoothstep(p.y, medio.y - 0.08, medio.y + 0.08);
    const pie = 1 - smoothstep(p.y, tobillo.y - 0.05, tobillo.y + 0.05);
    const tramo = pie > 0 ? [base + 1, base + 2, pie] : [base, base + 1, cana];
    hueso.set([torso[0], torso[1], tramo[0], tramo[1]], i * 4);
    peso.set(
      [
        (1 - pierna) * (1 - torso[2]),
        (1 - pierna) * torso[2],
        pierna * (1 - tramo[2]),
        pierna * tramo[2],
      ],
      i * 4,
    );
  }
  g.setAttribute("aHueso", new THREE.BufferAttribute(hueso, 4));
  g.setAttribute("aPeso", new THREE.BufferAttribute(peso, 4));
}

const X = V(1, 0, 0);
const giro = new THREE.Quaternion();
const d0 = new THREE.Vector3();
const d1 = new THREE.Vector3();
const corre = new THREE.Matrix4();

/** Lleva el tramo en reposo a0→b0 a su sitio actual a→b. */
function tender(
  m: THREE.Matrix4,
  a0: THREE.Vector3,
  b0: THREE.Vector3,
  a: THREE.Vector3,
  b: THREE.Vector3,
) {
  giro.setFromUnitVectors(
    d0.subVectors(b0, a0).normalize(),
    d1.subVectors(b, a).normalize(),
  );
  m.makeRotationFromQuaternion(giro).setPosition(a);
  m.multiply(corre.makeTranslation(-a0.x, -a0.y, -a0.z));
}

/** Tramos de la cola. */
const TRAMOS = 14;

/**
 * La cola es una cadena de huesos. Las dos formas (en alto y enroscada) salen de la
 * malla; entre una y otra se interpola la dirección de cada tramo.
 */
export function crearCola(g: THREE.BufferGeometry) {
  const { position, _sentado, _avance } = g.attributes;
  const hueso = new Float32Array(position.count * 4);
  const peso = new Float32Array(position.count * 4);
  const suma = () => Array.from({ length: TRAMOS + 1 }, () => new THREE.Vector3());
  const alta = suma();
  const enroscada = suma();
  const cuantos = new Array<number>(TRAMOS + 1).fill(0);
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const t = _avance.getX(i) * TRAMOS;
    const k = Math.min(TRAMOS - 1, Math.floor(t));
    hueso.set([k, Math.min(TRAMOS - 1, k + 1), 0, 0], i * 4);
    peso.set([1 - (t - k), t - k, 0, 0], i * 4);
    // Centro de los anillos más cercanos a cada articulación
    const cerca = Math.round(t);
    if (Math.abs(t - cerca) > 0.16) continue;
    alta[cerca].add(p.fromBufferAttribute(position, i));
    enroscada[cerca].add(p.fromBufferAttribute(_sentado, i));
    cuantos[cerca]++;
  }
  cuantos.forEach((n, i) => {
    alta[i].divideScalar(n);
    enroscada[i].divideScalar(n);
  });
  g.setAttribute("aHueso", new THREE.BufferAttribute(hueso, 4));
  g.setAttribute("aPeso", new THREE.BufferAttribute(peso, 4));

  const matrices = Array.from({ length: TRAMOS }, () => new THREE.Matrix4());
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const pie = new THREE.Vector3();
  const quieta = new THREE.Vector3();
  const Y = V(0, 1, 0);

  return {
    matrices,
    /** `s`: 0 sentado, 1 de pie. `atras` la estira al correr; `lado` la arrastra al girar. */
    posar(pelvis: THREE.Matrix4, s: number, atras: number, lado: number) {
      a.lerpVectors(enroscada[0], b.copy(alta[0]).applyMatrix4(pelvis), s);
      for (let i = 0; i < TRAMOS; i++) {
        const punta = (i + 1) / TRAMOS;
        pie.subVectors(alta[i + 1], alta[i]);
        quieta.subVectors(enroscada[i + 1], enroscada[i]);
        const largo = lerp(quieta.length(), pie.length(), s);
        pie
          .transformDirection(pelvis)
          .applyAxisAngle(X, -atras * (0.55 + 0.6 * punta))
          .applyAxisAngle(Y, lado * (0.4 + punta));
        // La punta se desenrosca después que la base.
        const suelta = smoothstep(s, punta * 0.3, 0.7 + punta * 0.3);
        quieta.normalize().lerp(pie, suelta);
        quieta.x += 0.35 * suelta * (1 - suelta);
        b.copy(a).addScaledVector(quieta.normalize(), largo);
        tender(matrices[i], alta[i], alta[i + 1], a, b);
        a.copy(b);
      }
    },
  };
}

export type Postura = {
  /** 0 sentado, 1 de pie */
  pose: number;
  /** Corre hacia abajo todo el cuerpo (agacharse, rebote). */
  altura: number;
  /** -1 estirado … 1 encogido, como en el galope. */
  arco: number;
  /** Cabeceo: el pecho sube y la cadera baja. */
  cabeceo: number;
  /** Curva lateral de la columna al girar. */
  curva: number;
  /** 0..1: al correr baja la cabeza y la adelanta. */
  carrera: number;
  /** Apoyo de cada pata en el espacio del gato, y cuánto va en el aire (0..1). */
  apoyos: { punto: THREE.Vector3; vuelo: number }[];
};

export function crearEsqueleto() {
  const matrices = Array.from({ length: HUESOS }, () => new THREE.Matrix4());
  const torso = TORSO.pie.map((p) => p.clone());
  const cadera = new THREE.Vector3();
  const medio = new THREE.Vector3();
  const tobillo = new THREE.Vector3();
  const pie = new THREE.Vector3();
  const eje = new THREE.Vector3();
  const polo = new THREE.Vector3();

  return {
    matrices,
    /** Punta del cuello: ahí va la cabeza. */
    cuello: torso[3],
    posar(q: Postura) {
      const { pose: s, arco, cabeceo, curva, carrera } = q;
      torso.forEach((p, i) => {
        p.lerpVectors(TORSO.sentado[i], TORSO.pie[i], s);
        p.y += q.altura * (i === 3 ? 0.6 : 1);
      });
      const [P, S, C, N] = torso;
      P.z += arco * 0.1;
      P.y += -arco * 0.03 - cabeceo;
      S.y += arco * 0.07;
      C.z -= arco * 0.07;
      C.y += cabeceo;
      N.z += 0.09 * carrera - arco * 0.05;
      N.y += cabeceo * 0.5 - 0.1 * carrera;
      S.x -= curva * 0.03;
      C.x += curva * 0.05;
      N.x += curva * 0.16;
      for (let i = 0; i < 3; i++) {
        tender(matrices[i], TORSO.pie[i], TORSO.pie[i + 1], torso[i], torso[i + 1]);
      }

      PATAS.forEach((pata, n) => {
        const { punto, vuelo } = q.apoyos[n];
        const [c0, m0, t0, a0] = pata.reposo;
        const base = 3 + n * 3;
        // La cadera cuelga de la pelvis; el hombro, del pecho.
        cadera.copy(c0).applyMatrix4(matrices[pata.delantera ? 1 : 0]);
        const adelanto = punto.z - cadera.z;
        // El omóplato acompaña a la pata: así alcanzan los pasos largos.
        cadera.z += clamp(adelanto * (pata.delantera ? 0.35 : 0.12), -0.14, 0.14);

        // El talón se levanta al quedar atrás y la mano se dobla en el aire.
        const doblez =
          clamp(-adelanto * 1.3, -0.35, 0.8) * s +
          vuelo * (pata.delantera ? 1.15 : 0.5) +
          (pata.delantera ? 0 : -(1 - s) * 0.8);
        tobillo.subVectors(t0, a0).applyAxisAngle(X, doblez).add(punto);

        const la = c0.distanceTo(m0);
        const lb = m0.distanceTo(t0);
        const largo = (la + lb) * 0.995;
        pie.copy(punto);
        eje.subVectors(tobillo, cadera);
        let d = eje.length();
        if (d > largo) {
          // No alcanza: la pata se despega del piso, como al impulsarse.
          const falta = d - largo;
          tobillo.addScaledVector(eje, -falta / d);
          pie.addScaledVector(eje, -falta / d);
          d = largo;
        }
        d = Math.max(d, Math.abs(la - lb) + 0.02);
        eje.subVectors(tobillo, cadera).normalize();
        polo.set(pata.lado * 0.15 * (1 - s), 0, pata.dobla);
        polo.addScaledVector(eje, -polo.dot(eje)).normalize();
        const cos = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1);
        medio
          .copy(cadera)
          .addScaledVector(eje, la * cos)
          .addScaledVector(polo, la * Math.sqrt(1 - cos * cos));

        tender(matrices[base], c0, m0, cadera, medio);
        tender(matrices[base + 1], m0, t0, medio, tobillo);
        tender(matrices[base + 2], t0, a0, tobillo, pie);
      });
    },
  };
}

/** Punto de apoyo natural de una pata según la pose. */
export const apoyoNatural = (n: number, pose: number, salida: THREE.Vector3) => {
  const { sentado, reposo } = PATAS[n];
  return salida.set(
    lerp(sentado.x, reposo[3].x, pose),
    0,
    lerp(sentado.z, reposo[3].z, pose),
  );
};
