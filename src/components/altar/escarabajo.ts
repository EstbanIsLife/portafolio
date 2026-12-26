import * as THREE from "three";

const { lerp } = THREE.MathUtils;

/** Un escarabajo de caparazón brillante: el bug. Mira hacia +Z y mide 1 de largo. */
export function crearEscarabajo() {
  const caparazon = new THREE.MeshPhysicalMaterial({
    color: 0x7a0d08,
    roughness: 0.28,
    metalness: 0.35,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  });
  const negro = new THREE.MeshPhysicalMaterial({
    color: 0x1a1010,
    roughness: 0.35,
    clearcoat: 0.8,
    clearcoatRoughness: 0.25,
  });
  const bicho = new THREE.Group();
  const cuerpo = new THREE.Group();
  cuerpo.position.y = 0.17;
  bicho.add(cuerpo);
  const bola = (m: THREE.Material, x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
    const o = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), m);
    o.position.set(x, y, z);
    o.scale.set(rx, ry, rz);
    cuerpo.add(o);
    return o;
  };
  bola(negro, 0, -0.03, -0.12, 0.25, 0.1, 0.36);
  // Élitros: dos mitades con su surco al medio
  for (const s of [1, -1]) bola(caparazon, s * 0.115, 0.03, -0.14, 0.17, 0.18, 0.37).rotation.y = s * 0.06;
  bola(caparazon, 0, 0.02, 0.24, 0.22, 0.14, 0.13);
  bola(negro, 0, 0, 0.4, 0.13, 0.1, 0.1);

  const tubo = (puntos: number[][], grueso: number) =>
    new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(puntos.map((p) => new THREE.Vector3(...p))),
        10,
        grueso,
        6,
      ),
      negro,
    );
  const antenas = [1, -1].map((s) => {
    const a = tubo([[0, 0, 0], [s * 0.07, 0.09, 0.1], [s * 0.18, 0.08, 0.2]], 0.011);
    a.position.set(s * 0.06, 0.04, 0.47);
    cuerpo.add(a);
    return a;
  });
  const patas = [0.22, 0, -0.24].flatMap((z, i) =>
    [1, -1].map((s) => {
      const giro = [0.6, 0, -0.55][i];
      const pata = new THREE.Group();
      pata.position.set(s * 0.14, 0.13, z);
      pata.rotation.y = -s * giro;
      pata.add(tubo([[0, 0, 0], [s * 0.17, 0.1, 0], [s * 0.3, -0.04, 0], [s * 0.38, -0.125, 0]], 0.019));
      bicho.add(pata);
      // Trípode: se mueven de a tres, alternadas
      return { pata, giro: -s * giro, fase: (i + (s > 0 ? 0 : 1)) % 2, s };
    }),
  );

  return {
    bicho,
    /** `paso`: radianes de marcha; `prisa`: 0 quieto, 1 caminando. */
    mover(paso: number, prisa: number, t: number) {
      patas.forEach(({ pata, giro, fase, s }) => {
        const a = paso + fase * Math.PI;
        pata.rotation.y = giro + s * Math.sin(a) * 0.38 * prisa;
        pata.rotation.z = s * Math.max(0, Math.cos(a)) * 0.3 * prisa;
      });
      antenas.forEach((a, i) => {
        a.rotation.x = Math.sin(t * 5 + i * 1.7) * 0.16;
        a.rotation.y = Math.sin(t * 3.1 + i * 2.4) * 0.2;
      });
      cuerpo.position.y = 0.17 + Math.sin(paso * 2) * 0.008 * prisa;
    },
    aplastar(u: number) {
      bicho.scale.set(lerp(1, 1.35, u), lerp(1, 0.12, u), lerp(1, 1.25, u));
    },
  };
}
